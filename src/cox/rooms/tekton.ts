import { CombatStyle, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile, chebyshev } from "../../core/tile.js";
import { CoxScaling } from "../scaling.js";
import { TEKTON_SPARK } from "../projectiles.js";

export const TEKTON_SIZE = 4;
export const TEKTON_BASE_HP = 300;
/** Share of a blow that still lands through Protect from Melee. */
export const TEKTON_THROUGH_PRAYER = 0.5;

export type TektonMode = "asleep" | "approach" | "stance" | "return" | "anvil" | "dead";
export type MeleeStyle = "stab" | "slash" | "crush";

/** Lands one of Tekton's swings on [player]; the engine rolls accuracy, prayer and damage. */
export type TektonStrike = (player: SimPlayer, style: MeleeStyle, enraged: boolean) => void;

interface Rect {
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
}

const SWINGS: readonly { style: MeleeStyle; seq: string; enragedSeq: string }[] = [
    { style: "stab", seq: "seq.tekton_attack_stab", enragedSeq: "seq.tekton_attack_stab_enraged" },
    { style: "slash", seq: "seq.tekton_slash", enragedSeq: "seq.tekton_slash_enraged" },
    { style: "crush", seq: "seq.tekton_hammer_crush", enragedSeq: "seq.tekton_hammer_crush_enraged" },
];

export const TEKTON_LEAVE_ANVIL = "seq.tekton_avil_transition_to_idle";
export const TEKTON_LEAVE_ANVIL_ENRAGED = "seq.tekton_avil_transition_to_idle_enraged";
export const TEKTON_TO_ANVIL = "seq.tekton_idle_transition_to_anvil";
const SPARK = "spotanim.wild_falloff_meteor_flying";
const SPARK_IMPACT = "spotanim.wild_falloff_meteor_blast";

const WAKE_RANGE = 8;
const LEASH = 14;
const ATTACK_TICKS = 3;
/** The hammer comes down about a tick into the swing (impact sound at client frame 27-42 of 60-90). */
const SWING_LANDS = 1;
const ATTACKS = range(10, 14);
const EMPTY_SWINGS = 1;
const HOME_REACH = 0;
const RETURN_TIMEOUT = 20;
const ANVIL_TICKS = 17;
const REPAIR_TICKS = 3;
const REPAIR_FRACTION = 0.0133;
const SPARK_TICKS = 3;
const SPARKS_PER_PLAYER = 2;
const SPARK_FLIGHT = 3;
const SPARK_REACH = 8;
/** Lava floor tiles of the Tekton chamber (region 13138 plane 1, loc raids_floor_lava_plane1). */
const LAVA: readonly Tile[] = ([[6,54], [7,41], [8,38], [8,43], [8,49], [8,50], [8,56], [11,59], [12,58], [12,59], [13,59], [14,59], [15,59], [20,37], [21,37], [21,38], [21,58], [22,37], [22,58], [23,58], [24,38], [25,38], [25,39], [25,44], [26,38], [26,44], [26,45], [26,46], [26,52], [27,37], [27,38], [27,51], [27,52], [27,53], [28,52]] as const).map(([x, z]) => ({ x, z }));
const SPARK_RADIUS = 1;
const SPARK_DAMAGE = range(10, 20);
const STOMP = range(5, 15);
const ENRAGED_ATTACKS = 5;
const MAGIC_DIVISOR = 5;

function footprint(origin: Tile, size: number): Rect {
    return { minX: origin.x, maxX: origin.x + size - 1, minZ: origin.z, maxZ: origin.z + size - 1 };
}

function inside(r: Rect, t: Tile): boolean {
    return t.x >= r.minX && t.x <= r.maxX && t.z >= r.minZ && t.z <= r.maxZ;
}

export function covers(origin: Tile, size: number, t: Tile): boolean {
    return inside(footprint(origin, size), t);
}

/** Chebyshev distance from [t] to the nearest tile of a [size] npc at [origin]. */
export function edgeDistance(origin: Tile, size: number, t: Tile): number {
    const r = footprint(origin, size);
    const closest = { x: Math.min(r.maxX, Math.max(r.minX, t.x)), z: Math.min(r.maxZ, Math.max(r.minZ, t.z)) };
    return chebyshev(t, closest);
}

/** Melee range: a tile sharing an edge with the footprint, not a diagonal corner. */
export function inMelee(origin: Tile, size: number, t: Tile): boolean {
    const r = footprint(origin, size);
    const alongX = t.x >= r.minX && t.x <= r.maxX;
    const alongZ = t.z >= r.minZ && t.z <= r.maxZ;
    return (alongX && (t.z === r.minZ - 1 || t.z === r.maxZ + 1)) || (alongZ && (t.x === r.minX - 1 || t.x === r.maxX + 1));
}

/**
 * The one-tile strip along one side of a [size] npc at [origin]: the side facing [target], turned
 * clockwise [turns] times. Same rule as Tekton.side in content/raids/cox.
 */
export function side(origin: Tile, size: number, target: Tile, turns: number): Rect {
    const half = Math.floor(size / 2);
    const dx = target.x - (origin.x + half);
    const dz = target.z - (origin.z + half);
    let dir: [number, number] = Math.abs(dz) >= Math.abs(dx) ? [0, dz >= 0 ? 1 : -1] : [dx >= 0 ? 1 : -1, 0];
    for (let i = 0; i < turns; i++) dir = [dir[1], -dir[0]];
    const span = (step: number, start: number): [number, number] =>
        step === 1 ? [start + size, start + size] : step === -1 ? [start - 1, start - 1] : [start, start + size - 1];
    const [minX, maxX] = span(dir[0], origin.x);
    const [minZ, maxZ] = span(dir[1], origin.z);
    return { minX, maxX, minZ, maxZ };
}

/** Tiles Tekton's swing covers when he faces [target]: the side in front of him and the side to his right. */
export function swingStrips(origin: Tile, size: number, target: Tile): Rect[] {
    return [side(origin, size, target, 0), side(origin, size, target, 1)];
}

/**
 * Tekton hammers at his anvil until someone comes within eight tiles, then walks up to them and
 * plants himself: every three ticks he swings at the side he faces and the side to its right, and the
 * blow lands a tick later on whoever still stands there, so stepping round to his left dodges it. After
 * 10-14 swings, or a swing with nobody in melee range (wiki), he walks back, stomping anyone under him.
 * At the anvil he repairs about 1.33% of his hitpoints every three ticks while two sparks fly at
 * each raider, and leaves enraged (higher max hit and defence bonuses) for five swings.
 * Protect from Melee blocks only half of a blow (wiki: 50% prayer penetration). Ranged deals
 * nothing and magic a fifth. Port of TektonRoom in content/raids/cox, wiki-checked.
 */
export class TektonFight {
    readonly npc: SimNpc;
    mode: TektonMode = "asleep";
    target: SimPlayer | null = null;
    /** Where Tekton faced on his last swing, for renderers. */
    facing: Tile | null = null;
    private ticks = 0;
    private attacksLeft = 0;
    private emptySwings = 0;
    private enragedAttacks = 0;

    constructor(
        private readonly fx: Fx,
        scaling: CoxScaling,
        readonly home: Tile,
        private readonly strike: TektonStrike,
    ) {
        this.npc = new SimNpc("npc.raids_tekton_fighting_standard", home, scaling.hitpoints(TEKTON_BASE_HP));
    }

    get enraged(): boolean {
        return this.enragedAttacks > 0;
    }

    /** Where the engine should walk Tekton this tick, or null to hold still. */
    get moveGoal(): Tile | null {
        if (this.mode === "approach") return this.target?.tile ?? null;
        if (this.mode === "return") return this.home;
        return null;
    }

    /** Applies Tekton's resistances and returns the damage he takes. */
    hit(rolled: number, style: CombatStyle, by?: SimPlayer): number {
        if (this.mode === "dead") return 0;
        let damage = style === "ranged" ? 0 : style === "magic" ? Math.floor(rolled / MAGIC_DIVISOR) : rolled;
        damage = Math.min(this.npc.hp, Math.max(0, damage));
        this.npc.hp -= damage;
        if (this.mode === "asleep" && by) this.wake(by);
        return damage;
    }

    /** Advances one tick. Returns true once Tekton is dead. */
    tick(players: readonly SimPlayer[]): boolean {
        if (this.mode === "dead") return true;
        if (!this.npc.alive) {
            this.mode = "dead";
            this.fx.anim(this.npc, "seq.tekton_death");
            return true;
        }
        const alive = players.filter((p) => p.alive);
        this.ticks++;
        switch (this.mode) {
            case "asleep": {
                const near = this.nearest(alive, WAKE_RANGE);
                if (near) this.wake(near);
                break;
            }
            case "approach": {
                if (!this.target?.alive || this.distance(this.target) > LEASH) {
                    this.target = this.nearest(alive, LEASH);
                    if (!this.target) {
                        this.walkBack();
                        break;
                    }
                }
                if (inMelee(this.npc.tile, TEKTON_SIZE, this.target.tile)) {
                    this.mode = "stance";
                    this.ticks = 0;
                }
                break;
            }
            case "stance":
                if (this.ticks % ATTACK_TICKS === 0) this.swing(alive);
                if (this.mode === "stance" && (this.attacksLeft <= 0 || this.emptySwings >= EMPTY_SWINGS || !this.nearest(alive, LEASH)))
                    this.walkBack();
                break;
            case "return":
                for (const p of alive) if (covers(this.npc.tile, TEKTON_SIZE, p.tile)) this.fx.hazard(p, this.fx.roll(STOMP), 0, "Trampled");
                if (chebyshev(this.npc.tile, this.home) <= HOME_REACH || this.ticks > RETURN_TIMEOUT) {
                    this.mode = "anvil";
                    this.ticks = 0;
                    this.enragedAttacks = 0;
                    this.fx.anim(this.npc, TEKTON_TO_ANVIL);
                }
                break;
            case "anvil":
                if (this.ticks % REPAIR_TICKS === 0) this.npc.heal(Math.round(this.npc.maxHp * REPAIR_FRACTION));
                if (this.ticks % SPARK_TICKS === 0) this.sparks(alive);
                if (this.ticks >= ANVIL_TICKS) {
                    const near = this.nearest(alive, LEASH);
                    if (near) {
                        this.enragedAttacks = ENRAGED_ATTACKS;
                        this.fx.anim(this.npc, TEKTON_LEAVE_ANVIL_ENRAGED);
                        this.startFight(near);
                    } else this.ticks = 0;
                }
                break;
        }
        return false;
    }

    private wake(target: SimPlayer) {
        this.fx.anim(this.npc, TEKTON_LEAVE_ANVIL);
        this.startFight(target);
    }

    private startFight(target: SimPlayer) {
        this.mode = "approach";
        this.target = target;
        this.ticks = 0;
        this.emptySwings = 0;
        this.attacksLeft = this.fx.roll(ATTACKS);
    }

    private walkBack() {
        this.mode = "return";
        this.ticks = 0;
        this.target = null;
    }

    private swing(players: readonly SimPlayer[]) {
        this.attacksLeft--;
        const inRange = players.filter((p) => inMelee(this.npc.tile, TEKTON_SIZE, p.tile));
        if (inRange.length === 0) {
            this.emptySwings++;
            return;
        }
        this.emptySwings = 0;
        const target = this.target && inRange.includes(this.target) ? this.target : this.fx.random.pick(inRange);
        this.target = target;
        this.facing = target.tile;
        const swing = this.fx.random.pick(SWINGS);
        const enraged = this.enraged;
        this.fx.anim(this.npc, enraged ? swing.enragedSeq : swing.seq);
        const strips = swingStrips(this.npc.tile, TEKTON_SIZE, target.tile);
        this.fx.later(SWING_LANDS, () => {
            if (this.mode === "dead" || !this.npc.alive) return;
            for (const p of players) if (p.alive && strips.some((r) => inside(r, p.tile))) this.strike(p, swing.style, enraged);
        });
        if (this.enragedAttacks > 0) this.enragedAttacks--;
    }

    private sparks(players: readonly SimPlayer[]) {
        for (const player of players) {
            for (let i = 0; i < SPARKS_PER_PLAYER; i++) {
                const t = { x: player.tile.x + this.fx.roll(range(-1, 1)), z: player.tile.z + this.fx.roll(range(-1, 1)) };
                this.fx.projectile(this.lavaNear(t), t, SPARK, SPARK_FLIGHT, TEKTON_SPARK);
                this.fx.later(SPARK_FLIGHT, () => {
                    this.fx.spot(SPARK_IMPACT, t);
                    for (const victim of players)
                        if (victim.alive && chebyshev(victim.tile, t) <= SPARK_RADIUS) this.fx.hazard(victim, this.fx.roll(SPARK_DAMAGE), 0, "Lava sparks");
                });
            }
        }
    }

    /** Sparks fly out of the chamber's lava (wiki), from a pool near where they land. */
    private lavaNear(t: Tile): Tile {
        const near = LAVA.filter((l) => chebyshev(l, t) <= SPARK_REACH);
        if (near.length > 0) return this.fx.random.pick(near);
        return LAVA.reduce((best, l) => (chebyshev(l, t) < chebyshev(best, t) ? l : best));
    }

    private distance(p: SimPlayer): number {
        return edgeDistance(this.npc.tile, TEKTON_SIZE, p.tile);
    }

    private nearest(players: readonly SimPlayer[], within: number): SimPlayer | null {
        let best: SimPlayer | null = null;
        for (const p of players) if (this.distance(p) <= within && (!best || this.distance(p) < this.distance(best))) best = p;
        return best;
    }
}
