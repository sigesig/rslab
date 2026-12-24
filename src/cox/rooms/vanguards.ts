import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile, sameTile } from "../../core/tile.js";
import { CoxScaling } from "../scaling.js";
import { edgeDistance } from "./tekton.js";

export const VANGUARD_SIZE = 3;
export const VANGUARD_BASE_HP = 180;
export const VANGUARD_KINDS = ["melee", "ranged", "magic"] as const;
export type VanguardKind = (typeof VANGUARD_KINDS)[number];

export const VANGUARD_NPC = {
    melee: "npc.raids_vanguard_melee",
    ranged: "npc.raids_vanguard_ranged",
    magic: "npc.raids_vanguard_magic",
} as const satisfies Record<VanguardKind, string>;

export type VanguardsMode = "dormant" | "fight" | "shuffle" | "dead";

export const VANGUARD_SEQ = {
    spawn: "seq.vanguard_spawn",
    heal: "seq.vanguard_heal",
} as const;
const SWIRL_HIGH = "spotanim.raids_vanguard_swirl_high_health_spotanim";
const SWIRL_LOW = "spotanim.raids_vanguard_swirl_low_health_spotanim";

const WAKE_RANGE = 8;
const BIG_PARTY = 5;
const BIG_PARTY_GAP = 0.333;
const SMALL_PARTY_GAP = 0.4;
const SWIRL_AT = 0.75;
const SWIRL_TICKS = 4;
const MIN_SHUFFLE_TICKS = 4;
const IN_FLIGHT_TICKS = 3;
const MAX_SHUFFLE_TICKS = 16;
const PATH_DAMAGE_TICKS = 2;
const SHUFFLE_EVERY = range(20, 36);
const PATH_DAMAGE = range(3, 6);

export class Vanguard {
    readonly npc: SimNpc;

    constructor(
        readonly kind: VanguardKind,
        spawn: Tile,
        hp: number,
    ) {
        this.npc = new SimNpc(VANGUARD_NPC[kind], spawn, hp);
    }
}

/**
 * The three Vanguards (melee, ranged, magic). They burst from the ground when someone comes within
 * eight tiles and fight from their spots without moving. If their hitpoints drift more than
 * 40% apart (33.3% for five or more raiders) all three heal to full and shuffle to the next spots
 * round the room, clockwise or anticlockwise; they also shuffle without healing every 20-36 ticks.
 * In their shells they can't be attacked, a hit already in flight still lands but can't kill, and
 * anyone in their path takes 3-6 every two ticks. A killing blow while the others are still past
 * the gap leaves the Vanguard on one hitpoint. Port of VanguardsRoom in content/raids/cox.
 */
export class VanguardsFight {
    readonly vanguards: Vanguard[];
    mode: VanguardsMode = "dormant";
    private readonly waypoints: Tile[];
    private rotation = 0;
    private fightTicks = 0;
    private shuffleTicks = -1;

    constructor(
        private readonly fx: Fx,
        scaling: CoxScaling,
        spawns: readonly Tile[],
        private readonly partySize = 1,
        private readonly restoreStats: (v: Vanguard) => void = () => {},
    ) {
        const hp = scaling.hitpoints(VANGUARD_BASE_HP);
        this.vanguards = VANGUARD_KINDS.map((kind, i) => new Vanguard(kind, spawns[i], hp));
        this.waypoints = [...spawns];
    }

    get gapCap(): number {
        return this.partySize >= BIG_PARTY ? BIG_PARTY_GAP : SMALL_PARTY_GAP;
    }

    get alive(): Vanguard[] {
        return this.vanguards.filter((v) => v.npc.alive);
    }

    /** Where a shuffling Vanguard is headed, or null while it fights or sleeps. */
    shuffleGoal(v: Vanguard): Tile | null {
        return this.mode === "shuffle" ? this.waypointOf(v) : null;
    }

    /** Damage [v] takes from a hit of [rolled]. */
    hit(v: Vanguard, rolled: number): number {
        const npc = v.npc;
        if (!npc.alive || this.mode === "dormant") return 0;
        let damage = Math.max(0, rolled);
        if (this.mode === "shuffle") damage = this.shuffleTicks <= IN_FLIGHT_TICKS ? Math.min(damage, npc.hp - 1) : 0;
        else if (damage >= npc.hp && this.alive.length === this.vanguards.length) {
            const lowestOther = Math.min(...this.vanguards.filter((o) => o !== v).map((o) => o.npc.hp / o.npc.maxHp));
            if (lowestOther > this.gapCap) damage = npc.hp - 1;
        }
        damage = Math.min(npc.hp, damage);
        npc.hp -= damage;
        return damage;
    }

    tick(players: readonly SimPlayer[]): boolean {
        if (this.mode === "dead") return true;
        const alive = this.alive;
        if (alive.length === 0) {
            this.mode = "dead";
            return true;
        }
        const living = players.filter((p) => p.alive);
        if (this.mode === "dormant") {
            if (living.some((p) => this.vanguards.some((v) => edgeDistance(v.npc.tile, VANGUARD_SIZE, p.tile) <= WAKE_RANGE))) {
                this.mode = "fight";
                this.fightTicks = this.fx.roll(SHUFFLE_EVERY);
                for (const v of this.vanguards) this.fx.anim(v.npc, VANGUARD_SEQ.spawn);
            }
            return false;
        }
        if (this.mode === "shuffle") {
            this.tickShuffle(alive, living);
            return false;
        }
        if (alive.length < this.vanguards.length) return false;
        const fractions = alive.map((v) => v.npc.hp / v.npc.maxHp);
        const gap = Math.max(...fractions) - Math.min(...fractions);
        if (gap > this.gapCap) this.shuffle(alive, true);
        else if (--this.fightTicks <= 0) this.shuffle(alive, false);
        else if (gap > this.gapCap * SWIRL_AT && this.fightTicks % SWIRL_TICKS === 0) {
            const byFraction = [...alive].sort((a, b) => a.npc.hp / a.npc.maxHp - b.npc.hp / b.npc.maxHp);
            this.fx.spot(SWIRL_HIGH, byFraction[byFraction.length - 1].npc.tile);
            this.fx.spot(SWIRL_LOW, byFraction[0].npc.tile);
        }
        return false;
    }

    private waypointOf(v: Vanguard): Tile {
        const i = this.vanguards.indexOf(v);
        return this.waypoints[(i + this.rotation) % this.waypoints.length];
    }

    private shuffle(alive: Vanguard[], heal: boolean) {
        this.mode = "shuffle";
        this.shuffleTicks = 0;
        const step = this.fx.random.bool() ? 1 : this.waypoints.length - 1;
        this.rotation = (this.rotation + step) % this.waypoints.length;
        for (const v of alive) {
            this.restoreStats(v);
            if (heal) {
                v.npc.hp = v.npc.maxHp;
                this.fx.anim(v.npc, VANGUARD_SEQ.heal);
            }
        }
    }

    private tickShuffle(alive: Vanguard[], players: SimPlayer[]) {
        this.shuffleTicks++;
        if (this.shuffleTicks % PATH_DAMAGE_TICKS === 0) {
            for (const p of players)
                if (alive.some((v) => edgeDistance(v.npc.tile, VANGUARD_SIZE, p.tile) <= 1)) this.fx.hazard(p, this.fx.roll(PATH_DAMAGE), 0, "Vanguard shuffle");
        }
        const arrived = alive.every((v) => sameTile(v.npc.tile, this.waypointOf(v)));
        if (this.shuffleTicks < MIN_SHUFFLE_TICKS || (!arrived && this.shuffleTicks < MAX_SHUFFLE_TICKS)) return;
        for (const v of alive) {
            if (!sameTile(v.npc.tile, this.waypointOf(v))) v.npc.tile = this.waypointOf(v);
            this.fx.anim(v.npc, VANGUARD_SEQ.spawn);
        }
        this.shuffleTicks = -1;
        this.mode = "fight";
        this.fightTicks = this.fx.roll(SHUFFLE_EVERY);
    }

    /** The other two tiles a ranged or magic volley lands on: walkable tiles within one of [target]. */
    scatter(target: Tile, walkable: (t: Tile) => boolean): Tile[] {
        const options: Tile[] = [];
        for (let dx = -1; dx <= 1; dx++)
            for (let dz = -1; dz <= 1; dz++) {
                const t = { x: target.x + dx, z: target.z + dz };
                if (walkable(t)) options.push(t);
            }
        return [0, 1].map(() => (options.length ? this.fx.random.pick(options) : target));
    }
}
