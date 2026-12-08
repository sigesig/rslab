import { MeleeWeapon, Player, Region } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { CROC_SEQS, WATER_CONTAINER_MODEL, gv } from "../../assets";
import { SimNpc } from "../../core/actors";
import { Tile, tile, translate } from "../../core/tile";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { olmLoadout } from "../../cox/sdk/CoxLoadout";
import { toSim, toTrainer } from "../../cox/sdk/coords";
import { Errands } from "../../cox/sdk/Errand";
import { MonsterMob, fixedHit } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob, UseMobSpec, UseModel } from "../../cox/sdk/UseMob";
import {
    CONTAINERS,
    CROC_ATTACK_RATE,
    CROC_SIZE,
    Crocodile,
    CrondisPuzzle,
    ENTRANCE,
    EXIT,
    FINAL_STAGE,
    PALM,
    PALM_SIZE,
    SPEARS_PER_WALL,
    SPEAR_ROWS,
    STATUES,
    WATERFALLS,
} from "../rooms/crondis";
import { containerActions, crondisPack } from "./ToaItems";
import { toaSettings } from "./ToaSettings";

export const crondisLoadout: Loadout = { ...olmLoadout, name: "Path of Crondis / Max" };

const PLAYER_START = tile(48, 32);
const INSIDE = tile(45, 32);
const OUTSIDE = tile(17, 32);
const ENTRANCE_ORI = 1;
const EXIT_ORI = 3;
/** Waterfalls are 7x5 locs; their click square is the middle 5x5. */
const WATERFALL_CLICK = 5;
const PALMS: readonly Gameval[] = ["npc.toa_crondis_tree_1", "npc.toa_crondis_tree_2", "npc.toa_crondis_tree_3", "npc.toa_crondis_tree_4", "npc.toa_crondis_tree_5"];
const DRINK_BELOW = 5000;
const DRINK = 2000;
const MAX_RUN = 10000;

const facing = (ori: number) => (-ori * Math.PI) / 2;
/** Spear and column-trap models lie along their loc's depth, not its width. */
const SPEAR_TURN = Math.PI / 2;

class CrondisController extends MonsterRoomController {
    readonly puzzle: CrondisPuzzle;
    private readonly errands: Errands;
    private readonly orbMobs = new Map<number, UseMob>();
    private readonly crocOf = new Map<SimNpc, Crocodile>();

    constructor(region: RoomRegion, player: Player, seed: number, settings = toaSettings()) {
        super(region, player, seed, "Path of Crondis");
        this.errands = new Errands(region, player);
        const floor = (t: Tile) => !(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        const puzzle = (this.puzzle = new CrondisPuzzle(this.fx, settings.scaling, this.bridge.sim, floor, crondisPack(player), {
            bite: (croc, damage) => this.bite(croc, damage),
            agility: (amount) => (player.currentStats.agility = Math.max(0, player.currentStats.agility - amount)),
            drink: () => {
                if (player.currentStats.run >= DRINK_BELOW) return;
                player.currentStats.run = Math.min(MAX_RUN, player.currentStats.run + DRINK);
                chat.push("While you're there, you take a drink of refreshing water!");
            },
        }));
        containerActions.check = () => chat.push(`Your water container is at ${crondisPack(player).water()}% capacity.`);
        containerActions.empty = () => {
            puzzle.emptyContainer();
            this.bridge.apply(this.fx.drain());
        };

        for (const at of ENTRANCE)
            this.addLoc("Barrier", at, 1, "loc.toa_path_barrier", ENTRANCE_ORI, () => (puzzle.started ? null : "Pass"), () => this.pass(at, INSIDE, () => puzzle.start()));
        for (const at of EXIT) this.addLoc("Barrier", at, 1, "loc.toa_path_barrier", EXIT_ORI, () => (puzzle.complete ? "Pass" : null), () => this.pass(at, OUTSIDE));
        for (const at of CONTAINERS)
            this.addLoc(
                "Water container",
                at,
                1,
                `model:${WATER_CONTAINER_MODEL}`,
                0,
                () => (puzzle.complete ? null : "Take"),
                () =>
                    this.act(at, 1, () => {
                        this.player.playAnimation(gv("seq.human_pickupfloor"));
                        puzzle.takeContainer();
                    }),
                { passable: true },
            );
        WATERFALLS.forEach((at, i) => {
            const north = at.z > 32;
            const click = translate(at, 1, 0);
            this.addLoc(
                "Waterfall",
                click,
                WATERFALL_CLICK,
                () => (puzzle.waterfallDry(i) ? "loc.toa_crondis_water_source_empty" : "loc.toa_crondis_water_source"),
                north ? 2 : 0,
                () => "Fill",
                () =>
                    this.act(click, WATERFALL_CLICK, () => {
                        if (puzzle.fill(i)) this.player.playAnimation(gv("seq.human_pickupfloor"));
                    }),
                { passable: true },
            );
        });
        for (const at of STATUES) {
            const north = at.z > 32;
            this.addLoc("Statue", at, 1, "loc.toa_crondis_column_trap", north ? 2 : 0, undefined, undefined, { shift: { x: 0, y: -0.5 }, rotation: facing(north ? 2 : 0) + SPEAR_TURN });
            this.addLoc("Statue", translate(at, 0, 1), 1, null, 0);
        }
        for (const { at, angle } of puzzle.side.walls) this.addLoc("Wall", at, 1, "loc.toa_wall02_crocodiles04", angle, undefined, undefined, { passable: true });
        for (let row = 0; row < SPEAR_ROWS.length; row++)
            for (const east of [false, true])
                for (let y = 0; y < SPEARS_PER_WALL; y++) {
                    const ori = east ? 0 : 2;
                    this.addLoc("Spear", CrondisPuzzle.spearTile(row, east, y), 1, "loc.toa_crondis_row_trap_fire", ori, undefined, undefined, {
                        passable: true,
                        rotation: facing(ori) + SPEAR_TURN,
                        shift: { x: 1, y: 0 },
                        pose: () => (puzzle.spearPose(row, east, y) === "active" ? 1 : 0),
                    });
                    this.addLoc("Statue", CrondisPuzzle.mouthTile(row, east, y), 1, "loc.toa_crondis_row_trap", ori, undefined, undefined, {
                        passable: true,
                        shift: { x: 0.5, y: 0 },
                        pose: () => (puzzle.mouthPose(row, east, y) === "active" ? 1 : 0),
                    });
                }
        this.addLoc(
            "Palm of Resourcefulness",
            PALM,
            PALM_SIZE,
            () => PALMS[puzzle.palmStage],
            0,
            () => (puzzle.palmStage < FINAL_STAGE ? "Water" : null),
            () =>
                this.act(PALM, PALM_SIZE, () => {
                    if (puzzle.waterPalm()) this.player.playAnimation(gv("seq.human_pickupfloor"));
                }),
            { bar: () => (puzzle.started ? { now: puzzle.water, max: puzzle.goal } : null) },
        );
    }

    protected get cleared() {
        return this.puzzle.complete && toSim(this.player.location).x <= OUTSIDE.x;
    }

    private addLoc(
        name: string,
        at: Tile,
        size: number,
        model: UseModel | null | (() => UseModel | null),
        ori: number,
        option: () => string | null = () => null,
        use: () => void = () => {},
        extra: Partial<UseMobSpec> = {},
    ): UseMob {
        const mob = new UseMob(this.region, toTrainer(at), {
            name,
            size,
            option,
            use,
            model: typeof model === "function" ? model : () => model,
            rotation: facing(ori),
            noOutline: true,
            ...extra,
        });
        this.region.addMob(mob);
        return mob;
    }

    private pass(at: Tile, to: Tile, then?: () => void) {
        this.errands.start({
            at: toTrainer(at),
            size: 1,
            act: () => {
                this.player.setLocation(toTrainer(to));
                then?.();
                this.bridge.apply(this.fx.drain());
                return 0;
            },
        });
    }

    private act(at: Tile, size: number, act: () => void) {
        this.errands.start({
            at: toTrainer(at),
            size,
            act: () => {
                this.bridge.sim.tile = toSim(this.player.location);
                act();
                this.bridge.apply(this.fx.drain());
                return 0;
            },
        });
    }

    private bite(npc: SimNpc, damage: number): boolean {
        const mob = this.mobs.get(npc);
        if (!mob) return false;
        const weapon = fixedHit(new MeleeWeapon(), damage);
        this.bridge.npcHit(mob, weapon, "crush", "melee", 1, 1);
        return weapon.lastHitHit;
    }

    /** Crocodiles go where the puzzle walks them; the engine never paths or swings for them. */
    protected override awake(): boolean {
        return false;
    }

    protected step() {
        this.errands.tick();
        this.bridge.sim.tile = toSim(this.player.location);
        this.puzzle.tick();
        this.syncCrocodiles();
        for (const e of this.bridge.apply(this.fx.drain())) {
            if (e.kind === "loc-add" && e.loc.type === "loc.toa_crondis_orb") {
                const orb = new UseMob(this.region, toTrainer(e.loc.tile), {
                    name: "Acid Orb",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => "loc.toa_crondis_orb",
                    noOutline: true,
                    passable: true,
                });
                this.orbMobs.set(e.loc.id, orb);
                this.region.addMob(orb);
            } else if (e.kind === "loc-del") {
                const orb = this.orbMobs.get(e.loc.id);
                if (orb) this.region.removeMob(orb);
                this.orbMobs.delete(e.loc.id);
            }
        }
    }

    private syncCrocodiles() {
        const live = new Set(this.puzzle.crocodiles.map((c) => c.npc));
        for (const [npc, mob] of [...this.mobs]) {
            if (live.has(npc)) continue;
            this.mobs.delete(npc);
            this.crocOf.delete(npc);
            if (mob.dying < 0 && mob.currentStats.hitpoint > 0) this.region.removeMob(mob);
        }
        for (const croc of this.puzzle.crocodiles) {
            if (this.mobs.has(croc.npc) || !croc.npc.alive) continue;
            this.crocOf.set(croc.npc, croc);
            this.add(this.crocMob(croc));
        }
    }

    private crocMob(croc: Crocodile): MonsterMob {
        return new MonsterMob(this.region, toTrainer(croc.npc.tile), croc.npc, {
            name: "Crocodile",
            npc: "npc.toa_crondis_crocodile",
            seqs: CROC_SEQS,
            size: CROC_SIZE,
            stats: { attack: 150, strength: 60, defence: 100, range: 1, magic: 30 },
            bonuses: {
                attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
                defence: { stab: 150, slash: 350, crush: 350, magic: 5, range: 150 },
                other: { meleeStrength: 100, rangedStrength: 0, magicDamage: 1, prayer: 0 },
            },
            attackSpeed: CROC_ATTACK_RATE,
            reach: 1,
            idle: "seq.croc_ready",
            walk: "seq.croc_walk",
            death: "seq.croc_death",
            regenTicks: 1000,
            stationary: true,
            attack: () => false,
            hit: (rolled) => {
                this.puzzle.provoke(croc.npc);
                const dealt = Math.min(croc.npc.hp, rolled);
                croc.npc.hp -= dealt;
                return dealt;
            },
        });
    }
}

/** The Path of Crondis (region 15698, plane 0). */
export class CrondisRegion extends RoomRegion {
    controller: CrondisController | null = null;

    constructor(
        loadouts: Loadout[] = [crondisLoadout],
        private readonly settings = toaSettings(),
    ) {
        super(loadouts, "crondis", "Tombs of Amascut: Path of Crondis");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        this.controller = new CrondisController(this, player, this.seed, this.settings);
        this.addEntity(this.controller);
        this.controller.fx.message("Pass the barrier, take a water container and carry water from the waterfalls to the palm.", "ff981f");
    }
}
