import { Player, Region } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { gv } from "../../assets";
import { chat } from "../../app/chat";
import { Tile, tileKey } from "../../core/tile";
import type { Gameval } from "../../generated/gamevals";
import { raidLoadout } from "../../cox/sdk/CoxLoadout";
import { toSim, toTrainer, locFacing } from "../../cox/sdk/coords";
import { Errands } from "../../cox/sdk/Errand";
import { stepMob } from "../../cox/sdk/MonsterMob";
import { MonsterRoomController } from "../../cox/sdk/MonsterRoom";
import { RoomRegion } from "../../cox/sdk/RoomRegion";
import { UseMob } from "../../cox/sdk/UseMob";
import { SimNpc } from "../../core/actors";
import {
    BARRIER_LOCS,
    CASTER_MIN,
    HetPuzzle,
    PLAYER_START,
    SEAL,
    SWING_TICKS,
    TARGET_MIN,
    breakTicks,
} from "../rooms/het";
import { mirrorHands, mirrorPlacing, pickaxeTier } from "./ToaItems";
import { toaSettings } from "./ToaSettings";

/** A solo maxed raider; the trainer player has no Mining stat. */
const MINING = 99;
const START_DELAY = 3;
const GLOW_PERIOD = 3;
const STATUE_SIZE = 3;
/** Pose of an npc asset with one animation: 2 + its place in the list. */
const ORB_POSE = 2;

export const hetLoadout: Loadout = { ...raidLoadout, name: "Path of Het / Max" };

const facing = locFacing;

class HetController extends MonsterRoomController {
    readonly puzzle: HetPuzzle;
    private readonly errands: Errands;
    /** The piece each barrier, rubble or mirror on the board is drawn by. */
    private readonly board = new Map<object, { at: string; mob: UseMob }>();
    private shown = -1;
    private readonly orbMobs = new Map<SimNpc, UseMob>();

    constructor(region: RoomRegion, player: Player, seed: number, settings = toaSettings()) {
        super(region, player, seed, "Path of Het");
        this.errands = new Errands(region, player);
        const blocked = (t: Tile) => !!(region.mapFlags(t.x, 63 - t.z) & Region.MAP_FULL);
        const puzzle = (this.puzzle = new HetPuzzle(this.fx, settings.scaling, blocked, this.bridge.sim, mirrorHands(player)));
        mirrorPlacing.place = (who) => {
            this.bridge.sim.tile = toSim(who.location);
            if (puzzle.place(this.bridge.sim.tile)) who.playAnimation(gv("seq.human_pickupfloor"));
            this.bridge.apply(this.fx.drain());
        };
        region.addMob(
            new UseMob(region, toTrainer(SEAL), {
                name: "Seal",
                size: STATUE_SIZE,
                option: () => (puzzle.started && !puzzle.complete ? "Destroy" : null),
                use: () => this.goMine(),
                model: () => (puzzle.complete ? "loc.toa_het_goal_dead" : puzzle.weakened ? "npc.toa_het_goal_vulnerable" : "npc.toa_het_goal"),
                bar: () => (puzzle.complete ? null : { now: puzzle.seal.hp, max: puzzle.seal.maxHp }),
            }),
        );
        this.addStatue("Statue of Het", CASTER_MIN, "loc.toa_het_source", 0);
        this.addStatue("Shielded statue", TARGET_MIN, "loc.toa_het_target", 2);
    }

    protected get cleared() {
        return this.puzzle.complete;
    }

    private addStatue(name: string, at: Tile, model: Gameval, angle: number) {
        this.region.addMob(
            new UseMob(this.region, toTrainer(at), {
                name,
                size: STATUE_SIZE,
                option: () => null,
                use: () => {},
                model: () => model,
                rotation: facing(angle),
                noOutline: true,
            }),
        );
    }

    protected step() {
        this.errands.tick();
        this.bridge.sim.tile = toSim(this.player.location);
        if (this.ticks === START_DELAY) this.puzzle.start();
        this.puzzle.tick();
        if (this.puzzle.started && !this.puzzle.complete && this.ticks % GLOW_PERIOD === 0)
            this.fx.spot(this.puzzle.weakened ? "spotanim.fx_obelisk01_glow02" : "spotanim.fx_obelisk01_glow01", { x: SEAL.x + 1, z: SEAL.z + 1 });
        if (this.puzzle.version !== this.shown) this.syncBoard();
        this.syncOrbs();
        this.bridge.apply(this.fx.drain());
    }

    private syncBoard() {
        this.shown = this.puzzle.version;
        const live = new Set<object>();
        /** A piece still on its tile keeps its mob: a new one only shows a tick later, so the whole board would blink. */
        const add = (piece: object, at: Tile, make: () => UseMob) => {
            live.add(piece);
            const shown = this.board.get(piece);
            if (shown?.at === tileKey(at)) return;
            if (shown) this.region.removeMob(shown.mob);
            const mob = make();
            this.board.set(piece, { at: tileKey(at), mob });
            this.region.addMob(mob);
        };
        for (const { at, barrier } of this.puzzle.barriers.values()) {
            const locs = BARRIER_LOCS[barrier.type];
            add(barrier, at, () =>
                new UseMob(this.region, toTrainer(at), {
                    name: "Barrier",
                    size: 1,
                    option: () => (locs.breakable && !barrier.rising ? "Break" : null),
                    use: () => this.goBreak(at),
                    model: () => (barrier.rising ? locs.rising : locs.loc) as Gameval,
                    rotation: facing(barrier.rotation),
                    noOutline: true,
                }),
            );
        }
        for (const rubble of this.puzzle.broken) {
            const { at, rotation } = rubble;
            add(rubble, at, () =>
                new UseMob(this.region, toTrainer(at), {
                    name: "Rubble",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    model: () => "loc.toa_het_barrier_destroyed",
                    rotation: facing(rotation),
                    noOutline: true,
                    passable: true,
                }),
            );
        }
        for (const { at, mirror } of this.puzzle.mirrors.values()) {
            add(mirror, at, () =>
                new UseMob(this.region, toTrainer(at), {
                    name: "Mirror",
                    size: 1,
                    option: () => null,
                    use: () => {},
                    options: () =>
                        mirror.loose && !mirror.dirty
                            ? [
                                  { option: "Pick-up", use: () => this.goTo(at, () => this.puzzle.pickUp(at) && this.player.playAnimation(gv("seq.human_pickupfloor"))) },
                                  { option: "Rotate-clockwise", use: () => this.goTo(at, () => this.puzzle.rotate(at, 1)) },
                                  { option: "Rotate-anticlockwise", use: () => this.goTo(at, () => this.puzzle.rotate(at, -1)) },
                                  { option: "Push", use: () => this.goTo(at, () => this.puzzle.push(at, toSim(this.player.location))) },
                              ]
                            : [],
                    model: () => (mirror.dirty ? "loc.toa_het_mirror_dirty" : mirror.loose ? "loc.toa_het_mirror" : "loc.toa_het_mirror_fixed"),
                    get rotation() {
                        return locFacing(mirror.rotation, true);
                    },
                    noOutline: true,
                }),
            );
        }
        for (const [piece, { mob }] of this.board) {
            if (live.has(piece)) continue;
            this.region.removeMob(mob);
            this.board.delete(piece);
        }
    }

    private syncOrbs() {
        const live = new Set(this.puzzle.orbs.map((o) => o.npc));
        for (const [npc, mob] of this.orbMobs) {
            if (live.has(npc)) continue;
            this.region.removeMob(mob);
            this.orbMobs.delete(npc);
        }
        for (const npc of live) {
            const at = toTrainer(npc.tile);
            const mob = this.orbMobs.get(npc);
            if (mob) {
                if (mob.location.x !== at.x || mob.location.y !== at.y) stepMob(mob, at);
                continue;
            }
            const added = new UseMob(this.region, at, {
                name: "Orb of Darkness",
                size: 1,
                option: () => null,
                use: () => {},
                model: () => "npc.toa_het_orb",
                pose: () => ORB_POSE,
                noOutline: true,
                passable: true,
            });
            this.orbMobs.set(npc, added);
            this.region.addMob(added);
        }
    }

    /** Walks beside the board piece at [at] and runs [act] once. */
    private goTo(at: Tile, act: () => unknown) {
        this.errands.start({
            at: toTrainer(at),
            size: 1,
            act: () => {
                this.bridge.sim.tile = toSim(this.player.location);
                act();
                this.bridge.apply(this.fx.drain());
                return 0;
            },
        });
    }

    private goBreak(at: Tile) {
        let swung = false;
        this.errands.start({
            at: toTrainer(at),
            size: 1,
            act: () => {
                if (!pickaxeTier(this.player)) {
                    chat.push("You need a pickaxe to do that.");
                    return 0;
                }
                if (!swung) {
                    swung = true;
                    this.player.playAnimation(gv("seq.human_mining_het_dragon_pickaxe"));
                    return breakTicks("dragon");
                }
                this.puzzle.breakBarrier(at);
                return 0;
            },
        });
    }

    /** Swings at the seal every three ticks for as long as it stays weak. */
    private goMine() {
        this.errands.start({
            at: toTrainer(SEAL),
            size: STATUE_SIZE,
            act: () => {
                const tier = pickaxeTier(this.player);
                if (!tier) {
                    chat.push("You need a pickaxe to do that.");
                    return 0;
                }
                if (!this.puzzle.weakened) {
                    chat.push("The seal is protected.");
                    return 0;
                }
                this.player.playAnimation(gv("seq.human_mining_het_dragon_pickaxe"));
                this.puzzle.mine(MINING, tier);
                this.bridge.apply(this.fx.drain());
                return this.puzzle.weakened && !this.puzzle.complete ? SWING_TICKS : 0;
            },
        });
    }
}

/** The Path of Het puzzle room (region 14674, plane 0). */
export class HetRegion extends RoomRegion {
    controller: HetController | null = null;

    constructor(
        loadouts: Loadout[] = [hetLoadout],
        private readonly settings = toaSettings(),
    ) {
        super(loadouts, "het", "Tombs of Amascut: Path of Het");
    }

    protected get start() {
        return PLAYER_START;
    }

    protected setup(player: Player) {
        this.controller = new HetController(this, player, this.seed, this.settings);
        this.addEntity(this.controller);
        this.controller.fx.message(
            "Bounce the beam off the mirrors into the shielded statue, then mine the seal while it is weak.",
            "ff981f",
        );
    }
}

