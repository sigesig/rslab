import { Location, Player, RangedWeapon, Region } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { SCARAB_SEQS, gv } from "../../assets";
import { chat } from "../../app/chat";
import { SimNpc } from "../../core/actors";
import { Tile, sameTile, tile, tileKey } from "../../core/tile";
import type { Gameval } from "../../generated/gamevals";
import { olmLoadout } from "../../cox/sdk/CoxLoadout";
import { Side, toSim, toTrainer, locFacing } from "../../cox/sdk/coords";
import { Errands } from "../../cox/sdk/Errand";
import { MonsterMob, fixedMax } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob, UseMobSpec } from "../../cox/sdk/UseMob";
import {
    BUTTON_OFFSET,
    CRAWL_TICKS,
    EXIT_BARRIER,
    GATES,
    HOLES,
    HOP_TICKS,
    LIGHT_GLOW,
    MATCH_GLOW,
    MemoryPlate,
    SUM_GLOW,
    STONE,
    STONE_SIDES,
    ScabarasPuzzle,
    plate,
} from "../rooms/scabaras";
import { SCARAB_SHOT } from "../rooms/kephri";
import { toaSettings } from "./ToaSettings";

export const scabarasLoadout: Loadout = { ...olmLoadout, name: "Path of Scabaras / Max" };

const ENTRANCE_BARRIERS = [tile(12, 26), tile(12, 38)];
const START = tile(5, 32);
const SCARAB_MAX = 6;
const SCARAB_REACH = 6;
const SCARAB_FLIGHT = 2;
/** Pose of a loc asset with one animation: 1 + its place in the list. */
const LOC_POSE = 1;
/** LocAngle as the server spawns them: plates west (0), symbol and number tiles and glows north (1), gates south (3). */
const NORTH = 1;
const SOUTH = 3;
/** Map orientations of the locs the sim draws in place of the map's (a map loc can't be clicked). */
const ENTRANCE_ORI = 3;
const HOLE_ORI = [3, 1];
/** The side of its wall each crawl hole is used from. */
const HOLE_SIDE: readonly Side[] = ["south", "north"];

const facing = locFacing;
/** Glow overlay locs by the server's fx index. */
const GLOWS: Record<number, Gameval> = {
    1: "loc.toa_scabaras_fx01",
    3: "loc.toa_scabaras_fx03",
    4: "loc.toa_scabaras_fx04",
    5: "loc.toa_scabaras_fx05",
    6: "loc.toa_scabaras_fx06",
    7: "loc.toa_scabaras_fx07",
    8: "loc.toa_scabaras_fx08",
    9: "loc.toa_scabaras_fx09",
    10: "loc.toa_scabaras_fx10",
    11: "loc.toa_scabaras_fx11",
    12: "loc.toa_scabaras_fx12",
};
const MEMORY_MODELS: Record<MemoryPlate, Gameval> = {
    up: "loc.toa_scabaras_simonsays_tile_up",
    flash: "loc.toa_scabaras_simonsays_tile_down",
    down: "loc.toa_scabaras_simonsays_tile_down",
    player: "loc.toa_scabaras_simonsays_tile_down_player",
};
const SUM_TILES: readonly Gameval[] = [
    "loc.toa_scabaras_totaltiles_tile1",
    "loc.toa_scabaras_totaltiles_tile2",
    "loc.toa_scabaras_totaltiles_tile3",
    "loc.toa_scabaras_totaltiles_tile4",
    "loc.toa_scabaras_totaltiles_tile5",
    "loc.toa_scabaras_totaltiles_tile6",
    "loc.toa_scabaras_totaltiles_tile7",
    "loc.toa_scabaras_totaltiles_tile8",
    "loc.toa_scabaras_totaltiles_tile9",
];
const MATCH_HIDDEN: readonly Gameval[] = [
    "loc.toa_scabaras_memorygame_button1",
    "loc.toa_scabaras_memorygame_button2",
    "loc.toa_scabaras_memorygame_button3",
    "loc.toa_scabaras_memorygame_button4",
    "loc.toa_scabaras_memorygame_button5",
    "loc.toa_scabaras_memorygame_button6",
    "loc.toa_scabaras_memorygame_button7",
    "loc.toa_scabaras_memorygame_button8",
    "loc.toa_scabaras_memorygame_button9",
];
const MATCH_SHOWN: readonly Gameval[] = [
    "loc.toa_scabaras_memorygame_tile1",
    "loc.toa_scabaras_memorygame_tile2",
    "loc.toa_scabaras_memorygame_tile3",
    "loc.toa_scabaras_memorygame_tile4",
    "loc.toa_scabaras_memorygame_tile5",
    "loc.toa_scabaras_memorygame_tile6",
    "loc.toa_scabaras_memorygame_tile7",
    "loc.toa_scabaras_memorygame_tile8",
    "loc.toa_scabaras_memorygame_tile9",
];

const NO_OP = { option: () => null, use: () => {} };

class ScabarasController extends MonsterRoomController {
    readonly puzzle: ScabarasPuzzle;
    private readonly errands: Errands;
    private readonly shots = fixedMax(new RangedWeapon(), SCARAB_MAX);
    private last: Tile | null = null;
    private hopping: { from: Tile; walk: Location } | null = null;
    private busyUntil = 0;
    private readonly gates = new Map<string, UseMob>();
    private readonly obeliskMobs: MonsterMob[] = [];

    constructor(
        region: RoomRegion,
        player: Player,
        seed: number,
        private readonly settings = toaSettings(),
    ) {
        super(region, player, seed, "Path of Scabaras");
        this.errands = new Errands(region, player);
        const blocked = (t: Tile) => !!(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        const puzzle = (this.puzzle = new ScabarasPuzzle(this.fx, settings.scaling, this.bridge.sim, blocked));
        this.addPlates();
        this.addObelisks();
        this.addMatch();
        for (const at of ENTRANCE_BARRIERS) {
            this.place(at, {
                name: "Barrier",
                size: 1,
                option: () => "Pass",
                use: () => this.go(at, () => this.pass(at)),
                model: () => "loc.toa_path_barrier",
                rotation: facing(ENTRANCE_ORI),
                noOutline: true,
            });
        }
        GATES.forEach((at, slot) => this.addGate(at, () => puzzle.gateOpen(slot)));
        for (const at of EXIT_BARRIER) this.addGate(at, () => puzzle.complete);
        HOLES.forEach((hole, i) =>
            this.place(hole.at, {
                name: "Passage",
                size: 1,
                option: () => "Crawl-through",
                use: () => this.go(hole.at, () => this.crawl(hole.exit), HOLE_SIDE[i]),
                model: () => "loc.toa_scabaras_spawn_hole",
                rotation: facing(HOLE_ORI[i]),
                noOutline: true,
                passable: true,
            }),
        );
        this.place(STONE, {
            name: "Platform",
            size: 1,
            option: () => "Jump-to",
            use: () => this.jump(),
            model: () => "loc.toa_scabaras_stepping_stone",
            rotation: facing(0),
            noOutline: true,
        });
    }

    protected get cleared() {
        return this.puzzle.complete;
    }

    protected awake(mob: MonsterMob) {
        return !this.obeliskMobs.includes(mob);
    }

    private place(at: Tile, spec: UseMobSpec): UseMob {
        const mob = new UseMob(this.region, toTrainer(at), spec);
        this.region.addMob(mob);
        return mob;
    }

    private glow(at: Tile, index: () => number | null, options?: UseMobSpec["options"]) {
        this.place(at, {
            name: "Pressure plate",
            size: 1,
            ...NO_OP,
            model: () => {
                const i = index();
                return i === null ? null : GLOWS[i];
            },
            pose: () => LOC_POSE,
            rotation: facing(NORTH),
            noOutline: true,
            passable: true,
            options,
        });
    }

    private addGate(at: Tile, open: () => boolean) {
        const mob = this.place(at, {
            name: "Barrier",
            size: 1,
            ...NO_OP,
            model: () => "loc.toa_scabaras_barrier",
            pose: () => LOC_POSE,
            rotation: facing(SOUTH),
            noOutline: true,
        });
        this.gates.set(tileKey(at), mob);
        const check = () => {
            if (!open() || !this.gates.has(tileKey(at))) return;
            this.region.removeMob(mob);
            this.gates.delete(tileKey(at));
        };
        this.openChecks.push(check);
    }

    private readonly openChecks: (() => void)[] = [];

    private addPlates() {
        const p = this.puzzle;
        const memory = p.slot("memory");
        for (const at of p.memoryPlates)
            this.place(at, { name: "Tile", size: 1, ...NO_OP, model: () => MEMORY_MODELS[p.memoryPlate(at) ?? "up"], noOutline: true, passable: true });
        const button = plate(memory, BUTTON_OFFSET);
        this.place(button, {
            name: "Ancient button",
            size: 1,
            option: () => "Push",
            use: () =>
                this.go(button, () => {
                    if (p.pressButton()) this.player.playAnimation(gv("seq.human_pickuptable"));
                }),
            model: () => "loc.toa_scabaras_simonsays_button",
            noOutline: true,
        });
        const tablet = plate(p.slot("sum"), BUTTON_OFFSET);
        this.place(tablet, {
            name: "Ancient tablet",
            size: 1,
            option: () => "Inspect",
            use: () => this.go(tablet, () => p.readTablet()),
            model: () => "loc.toa_scabaras_totaltiles_tablet",
            noOutline: true,
        });
        for (const { at, value } of p.sumPlates.values()) {
            this.place(at, { name: "Tile", size: 1, ...NO_OP, model: () => SUM_TILES[value - 1], rotation: facing(NORTH), noOutline: true, passable: true });
            this.glow(at, () => (p.sumGlowing.has(tileKey(at)) ? SUM_GLOW[value] : null));
        }
        p.ring.forEach((at, i) => {
            const options = () => [
                { option: "Walk here", use: () => this.player.moveTo(toTrainer(at).x, toTrainer(at).y) },
                { option: "Flip", use: () => this.go(at, () => this.flip(at)) },
            ];
            this.place(at, { name: "Pressure plate", size: 1, ...NO_OP, model: () => "loc.toa_scabaras_lightsout_tile_off", noOutline: true, passable: true, options });
            this.glow(at, () => (p.lit[i] ? LIGHT_GLOW : null), options);
        });
    }

    private flip(at: Tile) {
        if (!this.puzzle.flip(at)) return;
        this.player.playAnimation(gv("seq.toa_flip_tile"));
        this.busyUntil = this.ticks + 4;
        this.fx.later(4, () => this.player.playAnimation(gv("seq.human_pickupfloor")));
    }

    private addObelisks() {
        const p = this.puzzle;
        p.obelisks.forEach((obelisk, i) => {
            const mob = new MonsterMob(this.region, toTrainer(obelisk.npc.tile), obelisk.npc, {
                name: "Obelisk",
                npc: "npc.toa_scabaras_guesser_obelisk",
                seqs: [],
                size: 1,
                stats: { attack: 1, strength: 1, defence: 1, range: 1, magic: 1 },
                bonuses: {
                    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
                    defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
                    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
                },
                attackSpeed: 4,
                reach: 1,
                idle: "seq.npc_scarab_idle",
                walk: "seq.npc_scarab_idle",
                death: "seq.npc_scarab_idle",
                regenTicks: 1000,
                stationary: true,
                noHealthBar: true,
                targetable: () => p.canUse(p.slot("pillar")) && !p.completed[p.slot("pillar")],
                model: () => (obelisk.lit ? "npc.toa_scabaras_guesser_obelisk_hit" : "npc.toa_scabaras_guesser_obelisk"),
                attack: () => false,
                hit: () => {
                    p.hitObelisk(i);
                    return 0;
                },
            });
            this.obeliskMobs.push(mob);
            this.add(mob);
        });
        this.place(p.prelit, { name: "Obelisk", size: 1, ...NO_OP, model: () => "npc.toa_scabaras_guesser_obelisk_hit", noOutline: true });
    }

    private addMatch() {
        const p = this.puzzle;
        for (const grid of [0, 1])
            for (let index = 0; index < 9; index++) {
                const at = p.matchTile(grid, index);
                const symbol = () => p.symbols[grid][index];
                const options = () =>
                    p.shown(grid, index) ? [] : [{ option: "Activate", use: () => this.go(at, () => p.touch(grid, index)) }];
                this.place(at, {
                    name: "Tile",
                    size: 1,
                    ...NO_OP,
                    options,
                    model: () => (p.shown(grid, index) ? MATCH_SHOWN : MATCH_HIDDEN)[symbol() - 1],
                    rotation: facing(NORTH),
                    noOutline: true,
                    passable: true,
                });
                this.glow(at, () => (p.matched[symbol()] ? MATCH_GLOW[symbol()] : null));
            }
    }

    /** Walks beside [at] and runs [act] once. */
    private go(at: Tile, act: () => void, from?: Side) {
        if (this.ticks < this.busyUntil) return;
        this.errands.start({
            at: toTrainer(at),
            from,
            size: 1,
            act: () => {
                this.bridge.sim.tile = toSim(this.player.location);
                act();
                this.bridge.apply(this.fx.drain());
                return 0;
            },
        });
    }

    /** Puts the player on [to] and keeps them there: the walk that brought them here is over. */
    private teleport(to: Tile) {
        const at = toTrainer(to);
        this.player.setLocation(at);
        this.player.destinationLocation = { ...at };
    }

    private pass(at: Tile) {
        const here = toSim(this.player.location);
        const to = tile(here.x < at.x ? at.x + 1 : at.x - 1, at.z);
        this.teleport(to);
        this.puzzle.start();
    }

    private crawl(exit: Tile) {
        if (!this.puzzle.started) return;
        this.busyUntil = this.ticks + CRAWL_TICKS;
        this.player.playAnimation(gv("seq.human_longcrawl"));
        this.fx.later(CRAWL_TICKS, () => this.teleport(exit));
    }

    private jump() {
        if (!this.puzzle.started || this.ticks < this.busyUntil) return;
        const here = toSim(this.player.location);
        const near = here.z < STONE.z ? STONE_SIDES.south : STONE_SIDES.north;
        if (sameTile(here, near)) return this.hop(near);
        this.errands.cancel();
        const to = toTrainer(near);
        this.player.moveTo(to.x, to.y);
        this.hopping = { from: near, walk: { ...(this.player.destinationLocation ?? to) } };
    }

    /** The jump waits for the walk to the ledge; clicking elsewhere drops it. */
    private hopWhenThere() {
        const pending = this.hopping;
        if (!pending) return;
        const dest = this.player.destinationLocation;
        if (!dest || dest.x !== pending.walk.x || dest.y !== pending.walk.y) this.hopping = null;
        else if (sameTile(toSim(this.player.location), pending.from)) this.hop(pending.from);
    }

    private hop(near: Tile) {
        this.hopping = null;
        const far = sameTile(near, STONE_SIDES.south) ? STONE_SIDES.north : STONE_SIDES.south;
        this.busyUntil = this.ticks + HOP_TICKS * 2;
        this.player.playAnimation(gv("seq.human_spot_jump"));
        this.teleport(STONE);
        this.fx.later(HOP_TICKS, () => {
            this.player.playAnimation(gv("seq.human_spot_jump"));
            this.teleport(far);
        });
    }

    protected step() {
        this.errands.tick();
        this.hopWhenThere();
        const here = toSim(this.player.location);
        this.bridge.sim.tile = here;
        if (!this.last || !sameTile(this.last, here)) this.puzzle.stepped(here);
        this.last = here;
        this.puzzle.tick();
        for (const check of this.openChecks) check();
        this.syncScarabs();
        this.bridge.apply(this.fx.drain());
    }

    private syncScarabs() {
        for (const npc of this.puzzle.scarabs.flat()) {
            if (this.mobs.has(npc) || !npc.alive) continue;
            const s = this.settings.scaling;
            const mob = new MonsterMob(this.region, toTrainer(npc.tile), npc, {
                name: "Scarab",
                npc: "npc.toa_scabaras_scarab",
                seqs: SCARAB_SEQS,
                size: 1,
                stats: { attack: 20, strength: 32, defence: 28, range: s.attackLevel(50), magic: 1 },
                bonuses: {
                    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 150 },
                    defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
                    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 },
                },
                attackSpeed: 4,
                reach: SCARAB_REACH,
                idle: "seq.npc_scarab_idle",
                walk: "seq.npc_scarab_walk",
                death: "seq.npc_scarab_death",
                regenTicks: 1000,
                attack: (m) => this.shoot(m),
            });
            this.add(mob);
            mob.play("seq.npc_scarab_spawn");
        }
    }

    private shoot(mob: MonsterMob): boolean {
        mob.play("seq.npc_scarab_ranged_attack");
        this.fx.projectile(mob.npc, this.bridge.sim, "spotanim.toa_scarab_ranged_projectile01", SCARAB_FLIGHT, SCARAB_SHOT);
        this.bridge.npcHit(mob, fixedMax(this.shots, this.settings.scaling.maxHit(SCARAB_MAX)), "range", "missiles", 0, SCARAB_FLIGHT);
        this.bridge.apply(this.fx.drain());
        return true;
    }
}

/** The Path of Scabaras puzzle rooms (region 14162, plane 0). */
export class ScabarasRegion extends RoomRegion {
    controller: ScabarasController | null = null;

    constructor(
        loadouts: Loadout[] = [scabarasLoadout],
        private readonly settings = toaSettings(),
    ) {
        super(loadouts, "scabaras", "Tombs of Amascut: Path of Scabaras");
    }

    protected get start() {
        return START;
    }

    protected setup(player: Player) {
        this.controller = new ScabarasController(this, player, this.seed, this.settings);
        this.addEntity(this.controller);
        const layout = this.controller.puzzle.layout;
        chat.push(`North rooms: ${layout[0]}, then ${layout[1]}. South rooms: ${layout[2]}, then ${layout[3]}.`, "ff981f");
        chat.push("Pass a barrier to start. Each first room's puzzle opens the other branch's second room.", "ff981f");
    }
}
