import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile, tile, tileKey } from "../../core/tile.js";
import { ToaScaling } from "../scaling.js";

/**
 * The Path of Het puzzle: a caster statue fires a beam every 9 ticks; mirrors (three loose ones to
 * carry, place, turn and push, plus fixed ones) and breakable barriers decide whether it reaches the
 * shielded statue, which weakens Het's seal for 15 ticks of mining. Orbs of Darkness cross the room
 * in waves. Port of het/puzzle/*.kt; tiles are region-local (region 14674, plane 0).
 */

export type Dir = "W" | "N" | "E" | "S";
const DIRS: Record<Dir, { dx: number; dz: number }> = { W: { dx: -1, dz: 0 }, N: { dx: 0, dz: 1 }, E: { dx: 1, dz: 0 }, S: { dx: 0, dz: -1 } };
const dirOf = (dx: number, dz: number): Dir => (Object.keys(DIRS) as Dir[]).find((d) => DIRS[d].dx === dx && DIRS[d].dz === dz)!;
const opposite = (d: Dir): Dir => ({ W: "E", E: "W", N: "S", S: "N" } as const)[d];

/** A mirror turned [rotation] (a diagonal loc's angle) sends a beam going [dir] on this way. */
export function reflect(dir: Dir, rotation: number): Dir {
    const { dx, dz } = DIRS[dir];
    return rotation % 2 === 0 ? dirOf(-dz, -dx) : dirOf(dz, dx);
}

export type Cell = { kind: "open" } | { kind: "wall" } | { kind: "target" } | { kind: "mirror"; rotation: number };

export type BeamGfx = "horizontal" | "vertical" | "ne" | "se" | "sw" | "nw";
export const BEAM_SPOTS: Record<BeamGfx, string> = {
    horizontal: "spotanim.fx_beam_attack03",
    vertical: "spotanim.fx_beam_attack01",
    ne: "spotanim.fx_beam_attack08",
    se: "spotanim.fx_beam_attack05",
    sw: "spotanim.fx_beam_attack06",
    nw: "spotanim.fx_beam_attack07",
};

export interface BeamPath {
    tiles: { at: Tile; gfx: BeamGfx }[];
    end: Tile;
    reachedTarget: boolean;
}

const MAX_BEAM = 200;

/** Follows the beam from [start] going [dir] until it hits a wall or the shielded statue. */
export function traceBeam(cell: (t: Tile) => Cell, start: Tile, dir: Dir): BeamPath {
    const tiles: { at: Tile; gfx: BeamGfx }[] = [];
    let at = start;
    let going = dir;
    for (let i = 0; i < MAX_BEAM; i++) {
        const c = cell(at);
        if (c.kind === "wall") return { tiles, end: at, reachedTarget: false };
        if (c.kind === "target") return { tiles, end: at, reachedTarget: true };
        if (c.kind === "open") tiles.push({ at, gfx: DIRS[going].dz !== 0 ? "vertical" : "horizontal" });
        else {
            const out = reflect(going, c.rotation);
            const arms = [opposite(going), out];
            const north = arms.includes("N");
            const east = arms.includes("E");
            tiles.push({ at, gfx: north && east ? "ne" : north ? "nw" : east ? "se" : "sw" });
            going = out;
        }
        at = { x: at.x + DIRS[going].dx, z: at.z + DIRS[going].dz };
    }
    return { tiles, end: at, reachedTarget: false };
}

// Region-local spots (HetCoords, world - (3648, 5248)).
const W = (x: number, z: number) => tile(x - 3648, z - 5248);
export const SEAL = W(3679, 5279);
export const BEAM_START = W(3675, 5280);
export const BOUNDS_MIN = W(3670, 5267);
export const BOUNDS_MAX = W(3690, 5293);
export const CASTER_MIN = W(3676, 5279);
export const TARGET_MIN = W(3682, 5279);
const CASTER_MAX = W(3678, 5281);
const TARGET_MAX = W(3684, 5281);
const SEAL_MAX = W(3681, 5281);
const ORB_LINE_MIN = W(3671, 5271);
const ORB_LINE_MAX = W(3689, 5289);
export const PLAYER_START = W(3690, 5280);
export const MIRROR_SPAWNS: readonly { at: Tile; rotation: number }[] = [
    { at: W(3689, 5285), rotation: 2 },
    { at: W(3675, 5289), rotation: 3 },
    { at: W(3675, 5271), rotation: 1 },
];
/** Pickaxe statues round the room (map loc toa_het_statue_parent). */
export const PICKAXE_STATUES: readonly { at: Tile; ori: number }[] = [
    { at: tile(14, 27), ori: 2 },
    { at: tile(14, 35), ori: 0 },
    { at: tile(31, 19), ori: 2 },
    { at: tile(31, 43), ori: 0 },
    { at: tile(47, 36), ori: 0 },
];

const within = (t: Tile, min: Tile, max: Tile) => t.x >= min.x && t.x <= max.x && t.z >= min.z && t.z <= max.z;
export const insideStatue = (t: Tile) => within(t, CASTER_MIN, CASTER_MAX) || within(t, TARGET_MIN, TARGET_MAX) || within(t, SEAL, SEAL_MAX);
export const inPuzzle = (t: Tile) => within(t, BOUNDS_MIN, BOUNDS_MAX);

export type BarrierType = "internal" | "end" | "breakableInternal" | "breakableEnd";
export const BARRIER_LOCS: Record<BarrierType, { loc: string; rising: string; breakable: boolean }> = {
    internal: { loc: "loc.toa_het_barrier_internal", rising: "loc.toa_het_barrier_internal_rising", breakable: false },
    end: { loc: "loc.toa_het_barrier_end", rising: "loc.toa_het_barrier_end_rising", breakable: false },
    breakableInternal: {
        loc: "loc.toa_het_barrier_destructable_internal",
        rising: "loc.toa_het_barrier_destructable_internal_rising",
        breakable: true,
    },
    breakableEnd: { loc: "loc.toa_het_barrier_destructable_end", rising: "loc.toa_het_barrier_destructable_end_rising", breakable: true },
};

type Piece = [x: number, z: number, angle: number];
export interface HetLayout {
    internal: Piece[];
    end: Piece[];
    breakableInternal: Piece[];
    breakableEnd: Piece[];
    fixedMirrors: Piece[];
}

/** The four drafts (HetPuzzleTables.kt), world coordinates. */
export const LAYOUTS: readonly HetLayout[] = [
    {
        internal: [
            [3687, 5280, 3], [3687, 5281, 1], [3687, 5282, 3], [3681, 5285, 3], [3681, 5286, 3], [3683, 5285, 1], [3683, 5286, 3], [3674, 5282, 3],
            [3674, 5283, 1], [3674, 5284, 1], [3677, 5285, 0], [3678, 5285, 0], [3679, 5285, 2], [3679, 5278, 2], [3680, 5278, 2], [3681, 5278, 2],
            [3682, 5278, 0], [3683, 5278, 0], [3684, 5278, 2], [3685, 5278, 0], [3686, 5278, 0], [3682, 5273, 1], [3682, 5274, 1],
        ],
        end: [
            [3680, 5285, 0], [3687, 5283, 3], [3681, 5284, 1], [3681, 5287, 3], [3683, 5284, 1], [3683, 5287, 3], [3674, 5281, 1], [3674, 5285, 3],
            [3676, 5285, 2], [3678, 5278, 2], [3687, 5278, 0], [3687, 5279, 1], [3682, 5272, 1], [3682, 5275, 3],
        ],
        breakableInternal: [[3681, 5282, 0], [3682, 5282, 0], [3683, 5282, 2], [3684, 5282, 2], [3686, 5286, 0], [3687, 5286, 2]],
        breakableEnd: [[3680, 5282, 2], [3685, 5282, 0], [3685, 5286, 2], [3688, 5286, 0]],
        fixedMirrors: [[3675, 5288, 1], [3674, 5277, 0], [3677, 5276, 0]],
    },
    {
        internal: [
            [3682, 5283, 1], [3682, 5284, 1], [3682, 5285, 3], [3675, 5282, 0], [3676, 5282, 0], [3677, 5282, 0], [3677, 5285, 0], [3678, 5285, 2],
            [3679, 5285, 2], [3678, 5275, 1], [3678, 5276, 1], [3678, 5277, 3], [3681, 5275, 0], [3682, 5275, 2], [3683, 5275, 2], [3683, 5278, 0],
            [3684, 5278, 2], [3685, 5278, 0],
        ],
        end: [
            [3680, 5285, 0], [3682, 5282, 1], [3682, 5286, 3], [3674, 5282, 2], [3678, 5282, 0], [3676, 5285, 2], [3678, 5274, 1], [3678, 5278, 3],
            [3680, 5275, 2], [3684, 5275, 0], [3682, 5278, 2], [3686, 5278, 0],
        ],
        breakableInternal: [[3686, 5284, 2], [3687, 5284, 2], [3688, 5284, 2], [3672, 5277, 0], [3673, 5277, 2], [3674, 5277, 2]],
        breakableEnd: [[3685, 5284, 2], [3689, 5284, 0], [3675, 5277, 0], [3671, 5277, 2]],
        fixedMirrors: [[3685, 5285, 2], [3673, 5286, 1], [3674, 5273, 0], [3684, 5273, 3]],
    },
    {
        internal: [
            [3687, 5280, 1], [3687, 5281, 3], [3687, 5282, 1], [3681, 5285, 1], [3681, 5286, 1], [3683, 5285, 1], [3683, 5286, 1], [3674, 5282, 3],
            [3674, 5283, 3], [3674, 5284, 1], [3679, 5278, 2], [3680, 5278, 0], [3681, 5278, 0], [3682, 5278, 2], [3683, 5278, 2], [3684, 5278, 2],
            [3685, 5278, 0], [3686, 5278, 2],
        ],
        end: [
            [3687, 5283, 3], [3681, 5284, 1], [3681, 5287, 3], [3683, 5284, 1], [3683, 5287, 3], [3674, 5281, 1], [3674, 5285, 3], [3678, 5278, 2],
            [3687, 5278, 0], [3687, 5279, 1],
        ],
        breakableInternal: [
            [3681, 5282, 0], [3682, 5282, 2], [3683, 5282, 0], [3684, 5282, 0], [3686, 5286, 0], [3687, 5286, 0], [3677, 5285, 0], [3678, 5285, 2],
            [3679, 5285, 2], [3682, 5273, 1], [3682, 5274, 3],
        ],
        breakableEnd: [[3680, 5285, 0], [3680, 5282, 2], [3685, 5282, 0], [3685, 5286, 2], [3688, 5286, 0], [3676, 5285, 2], [3682, 5272, 1], [3682, 5275, 3]],
        fixedMirrors: [[3672, 5280, 1], [3675, 5283, 1], [3675, 5276, 3], [3689, 5277, 3]],
    },
    {
        internal: [
            [3682, 5283, 3], [3682, 5284, 1], [3682, 5285, 1], [3675, 5282, 0], [3676, 5282, 0], [3677, 5282, 0], [3677, 5285, 0], [3678, 5285, 2],
            [3679, 5285, 0], [3678, 5275, 1], [3678, 5276, 1], [3678, 5277, 1], [3681, 5275, 2], [3682, 5275, 0], [3683, 5275, 0], [3683, 5278, 2],
            [3684, 5278, 0], [3685, 5278, 0],
        ],
        end: [
            [3680, 5285, 0], [3682, 5282, 1], [3682, 5286, 3], [3674, 5282, 2], [3678, 5282, 0], [3676, 5285, 2], [3678, 5274, 1], [3678, 5278, 3],
            [3680, 5275, 2], [3684, 5275, 0], [3682, 5278, 2], [3686, 5278, 0],
        ],
        breakableInternal: [[3686, 5284, 0], [3687, 5284, 0], [3688, 5284, 2], [3672, 5277, 0], [3673, 5277, 2], [3674, 5277, 0]],
        breakableEnd: [[3685, 5284, 2], [3689, 5284, 0], [3675, 5277, 0], [3671, 5277, 2]],
        fixedMirrors: [[3687, 5283, 0], [3685, 5286, 2], [3687, 5281, 2], [3674, 5276, 0]],
    },
];

/** Het's seal hitpoints by team size (wiki: 119 solo; no raid-level scaling). */
export const SEAL_HP = [119, 225, 321, 417, 512, 608, 704, 800];

/** Seal damage a swing: 8/15/17 by Mining level, +2 for dragon or better, -3 below rune, +0..2 (Mod Ash). */
export function sealDamageMin(miningLevel: number, tier: PickaxeTier): number {
    let min = miningLevel >= 99 ? 17 : miningLevel >= 85 ? 15 : 8;
    if (tier === "dragon") min += 2;
    if (tier === "low") min -= 3;
    return min;
}
export type PickaxeTier = "low" | "rune" | "dragon";
/** Ticks to break a worn barrier. */
export const breakTicks = (tier: PickaxeTier) => (tier === "dragon" ? 2 : tier === "rune" ? 3 : 4);
export const SWING_TICKS = 2;

export class Mirror {
    constructor(
        public rotation: number,
        readonly loose: boolean,
        public dirty = false,
    ) {}
}

export interface Barrier {
    readonly type: BarrierType;
    readonly rotation: number;
    rising: boolean;
}

/** Mirrors the player carries: the room asks before moving one in or out, so none is made or lost. */
export interface MirrorHands {
    count(): number;
    /** Adds one if there is room; false when there isn't. */
    add(): boolean;
    /** Takes one if carried; false when none. */
    take(): boolean;
    /** Drops every carried mirror (the room drafts a new layout). */
    clear(): void;
}

export interface HetOrb {
    readonly npc: SimNpc;
    readonly dir: Dir;
}

const RISE_TICKS = 2;
const BEAM_HEIGHT = 255;
const FIRST_SHOT_DELAY = 10;
const BEAM_PERIOD = 9;
const WEAKEN_TICKS = 15;
const BEAM_DAMAGE = 8;
const BEAM_SPREAD = 2;
const ORB_FIRST_WAVE = 11;
const ORB_WAVE_PERIOD = 7;
const ORBS_PER_WAVE = 2;
const ORB_DAMAGE = 15;
const ORB_SPREAD = 4;
const ORB_SPAWN_SCAN = 6;
const ORB_SPAWN_ATTEMPTS = 12;
const WAVE_ORDER: readonly Dir[] = ["E", "S", "W", "N"];

export class HetPuzzle {
    readonly seal: SimNpc;
    readonly barriers = new Map<string, { at: Tile; barrier: Barrier }>();
    readonly mirrors = new Map<string, { at: Tile; mirror: Mirror }>();
    readonly broken: { at: Tile; rotation: number }[] = [];
    readonly orbs: HetOrb[] = [];
    weakened = false;
    started = false;
    complete = false;
    /** Bumped on every change to the board, for the renderer. */
    version = 0;
    lastBeam: BeamPath | null = null;
    ticks = 0;
    private startTick = 0;
    private weakenEnd = 0;
    private weakenAt = -1;
    private nextShot = 0;
    private layoutIndex = -1;
    private waveIndex = 0;
    private nextNpc = 0;

    constructor(
        private readonly fx: Fx,
        private readonly scaling: ToaScaling,
        private readonly blocked: (t: Tile) => boolean,
        private readonly player: SimPlayer,
        private readonly hands: MirrorHands,
        teamSize = 1,
    ) {
        this.seal = new SimNpc("npc.toa_het_goal", SEAL, SEAL_HP[Math.min(SEAL_HP.length, Math.max(1, teamSize)) - 1]);
    }

    start() {
        if (this.started) return;
        this.started = true;
        this.startTick = this.ticks;
        this.nextShot = this.ticks + FIRST_SHOT_DELAY;
        this.fx.message("Challenge started: Path of Het");
        this.draft();
    }

    get layout(): number {
        return this.layoutIndex;
    }

    cell = (t: Tile): Cell => {
        const m = this.mirrors.get(tileKey(t))?.mirror;
        if (!inPuzzle(t)) return { kind: "wall" };
        if (m) return m.dirty ? { kind: "wall" } : { kind: "mirror", rotation: m.rotation };
        if (this.barriers.has(tileKey(t))) return { kind: "wall" };
        if (within(t, TARGET_MIN, TARGET_MAX)) return { kind: "target" };
        if (within(t, CASTER_MIN, CASTER_MAX) || within(t, SEAL, SEAL_MAX)) return { kind: "wall" };
        return this.blocked(t) ? { kind: "wall" } : { kind: "open" };
    };

    canHold(t: Tile): boolean {
        const key = tileKey(t);
        return !this.mirrors.has(key) && !this.barriers.has(key) && !insideStatue(t) && inPuzzle(t) && !this.blocked(t);
    }

    /** Whether nothing the room placed stands on [t] (for walking). */
    occupied(t: Tile): boolean {
        const key = tileKey(t);
        return this.mirrors.has(key) || this.barriers.has(key);
    }

    pickUp(t: Tile): boolean {
        const entry = this.mirrors.get(tileKey(t));
        if (!entry || !entry.mirror.loose || entry.mirror.dirty) return false;
        if (!this.hands.add()) {
            this.fx.message("You don't have enough inventory space.");
            return false;
        }
        this.mirrors.delete(tileKey(t));
        this.version++;
        return true;
    }

    place(t: Tile): boolean {
        if (!this.started || this.complete || !this.canHold(t)) {
            this.fx.message("You can't place a mirror here.");
            return false;
        }
        if (!this.hands.take()) return false;
        this.mirrors.set(tileKey(t), { at: t, mirror: new Mirror(0, true) });
        this.fx.spot("spotanim.shadow_burst_impact", t);
        this.version++;
        return true;
    }

    rotate(t: Tile, delta: number) {
        const entry = this.mirrors.get(tileKey(t));
        if (!entry || !entry.mirror.loose) return;
        entry.mirror.rotation = (((entry.mirror.rotation + delta) % 4) + 4) % 4;
        this.version++;
    }

    /** Pushes the mirror at [t] one tile away from [from]. */
    push(t: Tile, from: Tile): boolean {
        const entry = this.mirrors.get(tileKey(t));
        const dx = t.x - from.x;
        const dz = t.z - from.z;
        if (!entry || !entry.mirror.loose || entry.mirror.dirty || (dx === 0 && dz === 0)) return false;
        const step = Math.abs(dx) >= Math.abs(dz) ? { dx: Math.sign(dx), dz: 0 } : { dx: 0, dz: Math.sign(dz) };
        const dest = { x: t.x + step.dx, z: t.z + step.dz };
        if (!this.canHold(dest) || (dest.x === this.player.tile.x && dest.z === this.player.tile.z)) {
            this.fx.message("The mirror won't move that way.");
            return false;
        }
        this.mirrors.delete(tileKey(t));
        this.mirrors.set(tileKey(dest), { at: dest, mirror: entry.mirror });
        this.version++;
        return true;
    }

    isBreakable(t: Tile): boolean {
        const b = this.barriers.get(tileKey(t))?.barrier;
        return !!b && BARRIER_LOCS[b.type].breakable;
    }

    breakBarrier(t: Tile): boolean {
        if (!this.isBreakable(t)) return false;
        const { rotation } = this.barriers.get(tileKey(t))!.barrier;
        this.barriers.delete(tileKey(t));
        this.broken.push({ at: t, rotation });
        this.version++;
        return true;
    }

    /** One pickaxe swing at the seal; returns the damage (0 while it is protected). */
    mine(miningLevel: number, tier: PickaxeTier): number {
        if (!this.started || this.complete) return 0;
        if (!this.weakened) {
            this.fx.message("The seal is protected.");
            return 0;
        }
        const damage = Math.min(this.seal.hp, sealDamageMin(miningLevel, tier) + this.fx.roll(range(0, 2)));
        this.seal.hp -= damage;
        if (this.seal.hp <= 0) this.finish();
        return damage;
    }

    tick() {
        this.ticks++;
        if (!this.started || this.complete) return;
        if (this.ticks === this.weakenAt) this.weaken();
        if (this.weakened && this.ticks >= this.weakenEnd) this.protect();
        if (!this.weakened && this.ticks >= this.nextShot) {
            this.nextShot = this.ticks + BEAM_PERIOD;
            this.fireBeam();
        }
        this.tickOrbs(this.ticks - this.startTick);
    }

    draft(index?: number) {
        let next = index ?? this.fx.random.nextInt(LAYOUTS.length);
        if (index === undefined && next === this.layoutIndex) next = (next + 1) % LAYOUTS.length;
        this.layoutIndex = next;
        this.hands.clear();
        this.barriers.clear();
        this.mirrors.clear();
        this.broken.length = 0;
        const layout = LAYOUTS[next];
        for (const type of Object.keys(BARRIER_LOCS) as BarrierType[])
            for (const [x, z, angle] of layout[type]) {
                const at = W(x, z);
                this.barriers.set(tileKey(at), { at, barrier: { type, rotation: angle, rising: true } });
            }
        this.fx.later(RISE_TICKS, () => {
            for (const { barrier } of this.barriers.values()) barrier.rising = false;
            this.version++;
        });
        for (const [x, z, angle] of layout.fixedMirrors) this.mirrors.set(tileKey(W(x, z)), { at: W(x, z), mirror: new Mirror(angle, false) });
        for (const spawn of MIRROR_SPAWNS) this.mirrors.set(tileKey(spawn.at), { at: spawn.at, mirror: new Mirror(spawn.rotation, true) });
        this.version++;
    }

    beam(): BeamPath {
        return traceBeam(this.cell, BEAM_START, "W");
    }

    private fireBeam() {
        const path = this.beam();
        this.lastBeam = path;
        for (const { at, gfx } of path.tiles) this.fx.spot(BEAM_SPOTS[gfx], at, BEAM_HEIGHT);
        this.fx.spot("spotanim.fx_beam_impact01", path.end, BEAM_HEIGHT);
        if (path.tiles.some(({ at }) => at.x === this.player.tile.x && at.z === this.player.tile.z))
            this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(BEAM_DAMAGE, BEAM_SPREAD)), 0, "Beam of light");
        if (path.reachedTarget) this.weakenAt = this.ticks + 1;
    }

    private weaken() {
        if (this.weakened || this.complete) return;
        this.weakened = true;
        this.weakenEnd = this.ticks + WEAKEN_TICKS;
        this.barriers.clear();
        this.mirrors.clear();
        this.broken.length = 0;
        this.hands.clear();
        this.version++;
        this.fx.message("The statue has been struck! The seal weakens!", "185820");
        this.fx.message("The room begins to shake violently!");
    }

    private protect() {
        this.weakened = false;
        this.nextShot = this.ticks + FIRST_SHOT_DELAY;
        this.draft();
    }

    private finish() {
        this.complete = true;
        this.weakened = false;
        this.orbs.length = 0;
        this.hands.clear();
        this.version++;
        this.fx.message("Challenge complete: Path of Het.", "00ff00");
    }

    orbBlocked(t: Tile): boolean {
        const key = tileKey(t);
        return this.mirrors.has(key) || this.barriers.has(key) || insideStatue(t) || !inPuzzle(t) || this.blocked(t);
    }

    private tickOrbs(elapsed: number) {
        for (let i = this.orbs.length - 1; i >= 0; i--) {
            const orb = this.orbs[i];
            const next = { x: orb.npc.tile.x + DIRS[orb.dir].dx, z: orb.npc.tile.z + DIRS[orb.dir].dz };
            if (this.orbBlocked(next)) {
                this.pop(i);
                continue;
            }
            orb.npc.tile = next;
            if (next.x === this.player.tile.x && next.z === this.player.tile.z) {
                this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(ORB_DAMAGE, ORB_SPREAD)), 0, "Dark orb");
                this.pop(i);
            }
        }
        if (elapsed >= ORB_FIRST_WAVE && (elapsed - ORB_FIRST_WAVE) % ORB_WAVE_PERIOD === 0) {
            const dir = WAVE_ORDER[this.waveIndex++ % WAVE_ORDER.length];
            for (let n = 0; n < ORBS_PER_WAVE; n++) this.spawnOrb(dir);
        }
    }

    private pop(index: number) {
        const [orb] = this.orbs.splice(index, 1);
        this.fx.spot("spotanim.shadow_rush_impact", orb.npc.tile);
    }

    private spawnOrb(dir: Dir) {
        for (let attempt = 0; attempt < ORB_SPAWN_ATTEMPTS; attempt++) {
            const vertical = dir === "N" || dir === "S";
            const line = vertical ? this.fx.roll(range(ORB_LINE_MIN.x, ORB_LINE_MAX.x)) : this.fx.roll(range(ORB_LINE_MIN.z, ORB_LINE_MAX.z));
            for (let offset = 0; offset <= ORB_SPAWN_SCAN; offset++) {
                const at =
                    dir === "E"
                        ? tile(BOUNDS_MIN.x + offset, line)
                        : dir === "W"
                          ? tile(BOUNDS_MAX.x - offset, line)
                          : dir === "N"
                            ? tile(line, BOUNDS_MIN.z + offset)
                            : tile(line, BOUNDS_MAX.z - offset);
                if (this.orbBlocked(at)) continue;
                this.orbs.push({ npc: new SimNpc(`orb:${this.nextNpc++}`, at, 1), dir });
                this.fx.spot("spotanim.shadow_rush_impact", at);
                return;
            }
        }
    }
}
