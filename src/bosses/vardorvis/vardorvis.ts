import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";

/**
 * Vardorvis, the Stranglewood Ritual Site boss: a 2x2 melee fighter whose strength rises and
 * defence falls as he loses hitpoints, who heals half of every hit he lands, and who mixes in
 * swinging axes, darting spikes, his head's gaze and the strangle. Port of the lab server's
 * content/bosses/vardorvis, checked against the wiki (Vardorvis, Vardorvis/Strategies,
 * Vardorvis' Head). Tiles are region-local (region 4405, plane 0), x east and z north.
 */

export type VardorvisMode = "normal" | "awakened";

export type HeadStyle = "ranged" | "magic";

export interface ModeRules {
    readonly hitpoints: number;
    readonly attack: number;
    readonly magic: number;
    /** Strength at full hitpoints, then at none; scales linearly between (wiki infobox). */
    readonly strength: readonly [number, number];
    readonly defence: readonly [number, number];
    readonly axeMax: number;
    readonly bleed: number;
    readonly spikeMax: number;
    /** Ticks to destroy every spore. */
    readonly strangleTicks: number;
    readonly strangleDamage: number;
    readonly axeInterval: number;
    readonly enragedAxeInterval: number;
    /** Axes also hit whoever stands where they appear, without a bleed. */
    readonly axesHitOnAppearing: boolean;
    /** The head may cast magic too, and fires pairs (magic and ranged) below half hitpoints. */
    readonly magicHeads: boolean;
}

export const MODES: Record<VardorvisMode, ModeRules> = {
    normal: {
        hitpoints: 700,
        attack: 280,
        magic: 215,
        strength: [270, 360],
        defence: [215, 145],
        axeMax: 35,
        bleed: 3,
        spikeMax: 25,
        strangleTicks: 5,
        strangleDamage: 25,
        axeInterval: 13,
        enragedAxeInterval: 8,
        axesHitOnAppearing: false,
        magicHeads: false,
    },
    awakened: {
        hitpoints: 1400,
        attack: 420,
        magic: 215,
        strength: [391, 522],
        defence: [268, 181],
        axeMax: 96,
        bleed: 5,
        spikeMax: 40,
        strangleTicks: 3,
        strangleDamage: 40,
        axeInterval: 8,
        enragedAxeInterval: 8,
        axesHitOnAppearing: true,
        magicHeads: true,
    },
};

export const BOSS_SIZE = 2;
export const ATTACK_RATE = 5;
export const MELEE_REACH = 1;
/** Protect from Melee takes 75% off his swings and half off axes and spikes. */
export const MELEE_PRAYED = 0.25;
const SPECIAL_PRAYED = 0.5;

/** His spawn (south-west tile of his 2x2), which every arena offset is measured from. */
export const SPAWN = tile(40, 25);
const ARENA_WEST = -5;
const ARENA_EAST = 7;
const ARENA_SOUTH = -5;
const ARENA_NORTH = 7;
export const ARENA = {
    minX: SPAWN.x + ARENA_WEST,
    maxX: SPAWN.x + ARENA_EAST,
    minZ: SPAWN.z + ARENA_SOUTH,
    maxZ: SPAWN.z + ARENA_NORTH,
} as const;
export const PLAYER_START = translate(SPAWN, -2, -3);
export const EXIT = translate(SPAWN, -10, 11);

export const inArena = (t: Tile): boolean => t.x >= ARENA.minX && t.x <= ARENA.maxX && t.z >= ARENA.minZ && t.z <= ARENA.maxZ;
export const inInterior = (t: Tile): boolean => t.x > ARENA.minX && t.x < ARENA.maxX && t.z > ARENA.minZ && t.z < ARENA.maxZ;
export const onBarrier = (t: Tile): boolean => inArena(t) && !inInterior(t);
/** The interior's outer ring, beside the tendrils. */
export const nextToBarrier = (t: Tile): boolean =>
    inInterior(t) && (t.x === ARENA.minX + 1 || t.x === ARENA.maxX - 1 || t.z === ARENA.minZ + 1 || t.z === ARENA.maxZ - 1);

/** The tendrils that close the arena once the fight starts, rising from the nearest exit corner outwards. */
export interface BarrierPiece {
    readonly tile: Tile;
    /** 0, 1 or 2: short, medium or tall tendril. */
    readonly variant: number;
    /** Client cycles (30 a tick) before it rises. */
    readonly delay: number;
}

export const BARRIER_RISE_CYCLES_PER_TILE = 2;

export function barrierPieces(): BarrierPiece[] {
    const w = ARENA_EAST - ARENA_WEST;
    const h = ARENA_NORTH - ARENA_SOUTH;
    const perimeter = 2 * (w + h);
    const pieces: BarrierPiece[] = [];
    for (let dx = ARENA_WEST; dx <= ARENA_EAST; dx++)
        for (let dz = ARENA_SOUTH; dz <= ARENA_NORTH; dz++) {
            const edge = dx === ARENA_WEST || dx === ARENA_EAST || dz === ARENA_SOUTH || dz === ARENA_NORTH;
            if (!edge) continue;
            const s = dx + dz;
            const variant = ((s % 2) + 2) % 2 === 0 ? 0 : ((s % 4) + 4) % 4 === 1 ? 1 : 2;
            const clockwise =
                dx === ARENA_EAST ? dz - ARENA_SOUTH : dz === ARENA_NORTH ? h + (ARENA_EAST - dx) : dx === ARENA_WEST ? h + w + (ARENA_NORTH - dz) : h + w + h + (dx - ARENA_WEST);
            pieces.push({ tile: translate(SPAWN, dx, dz), variant, delay: BARRIER_RISE_CYCLES_PER_TILE * Math.min(clockwise, perimeter - clockwise) });
        }
    return pieces;
}

/** Where a set of axes comes from: the 8 tendrils round the centre, 5 tiles out. */
export interface Anchor {
    readonly dx: number;
    readonly dz: number;
}

const AXE_RING = 5;
const AXE_INSET = 2;
export const AXE_SIZE = 3;
/** Tiles an axe flies on each of its four ticks. */
export const AXE_STEPS = [2, 2, 2, 1] as const;
export const ANCHORS: readonly Anchor[] = [-AXE_RING, 0, AXE_RING].flatMap((dx) =>
    [-AXE_RING, 0, AXE_RING].filter((dz) => dx !== 0 || dz !== 0).map((dz) => ({ dx, dz })),
);
export const heading = (a: Anchor) => ({ hx: -Math.sign(a.dx), hz: -Math.sign(a.dz) });

/*
 * Measured in Scim.GG's two awakened recordings and packet logs (github.com/scimgg/scimgg,
 * docs/encounters/vardorvis-facts-spec.md, MIT): the first wave 9 ticks after the first hit (22 and 29
 * after he spawned), spikes 3 ticks after the dash, heads 14-28 ticks apart, the wave 8 ticks after an entangle.
 */
const AXE_FIRST_DELAY = 9;
/** Awakened: the wave after a Strangle comes 8 ticks after the entangle starts. */
const AWAKENED_STRANGLE_AXE_GAP = 8;
const AXE_WINDUP_ANIM = 2;
const AXE_WINDUP = 4;
const AXE_STEP_BASE = 2;
const AXE_EXTRA_CHANCE = 4;
const BLEED_HITS = 5;
const BLEED_INTERVAL = 3;

/** How many axes a set throws at [hitpoints] (wiki; awakened adds one). */
export function axeCount(hitpoints: number, mode: VardorvisMode, extra: boolean): number {
    if (mode === "awakened") return hitpoints > 1380 ? 2 : hitpoints >= 462 ? (extra ? 4 : 3) : 4;
    return hitpoints > 690 ? 1 : hitpoints >= 231 ? (extra ? 3 : 2) : 3;
}

export interface Axe {
    readonly anchor: Anchor;
    /** The tick its tendril lets go and the axe starts to fly. */
    readonly releaseAt: number;
    /** South-west tile of the 3x3 axe while it flies; null while the tendril still holds it. */
    at: Tile | null;
    readonly npc: SimNpc;
    readonly tendril: SimNpc;
    leg: number;
    struck: boolean;
}

/** Darting spikes: one dart above 500 hitpoints, two above 130, else three (scaled to awakened's hitpoints). */
export function dartCount(hitpoints: number, max: number): number {
    if (hitpoints > (500 * max) / 700) return 1;
    if (hitpoints > (130 * max) / 700) return 2;
    return 3;
}

export interface Mark {
    readonly dx: number;
    readonly dz: number;
    /** Client cycles before the crack shows. */
    readonly delay: number;
}

const FLANKS: readonly [number, number][] = [-1, 1].flatMap((dx) => [-2, -1, 1, 2].map((dz) => [dx, dz] as [number, number]));
const EXTENDED: readonly [number, number][] = [
    [-1, 0],
    [1, 0],
    [-2, -1],
    [-2, 1],
    [2, -1],
    [2, 1],
];
const MARK_CYCLES = [3, 6, 9, 12];
const CENTRE_CYCLES = 6;

/** The cracks each dart leaves round the player: half an X, the other half, then two more round them. */
export function planDarts(darts: number, shuffle: <T>(items: readonly T[]) => T[]): Mark[][] {
    const flanks = shuffle(FLANKS);
    const sets: [number, number][][] = [[[0, 0], ...flanks.slice(0, 4)], flanks.slice(4, 8)];
    if (darts >= 3) sets.push(shuffle(EXTENDED).slice(0, 2));
    return sets.slice(0, Math.max(1, darts)).map((set) =>
        set.map(([dx, dz], i) => ({ dx, dz, delay: dx === 0 && dz === 0 ? CENTRE_CYCLES : MARK_CYCLES[i % MARK_CYCLES.length] })),
    );
}

/** South-west corners (from the player) he lands on round them, tried in a random order. */
const DART_OFFSETS: readonly [number, number][] = [
    [-1, 1],
    [0, 1],
    [-1, -2],
    [0, -2],
    [1, -1],
    [1, 0],
    [-2, -1],
    [-2, 0],
];
const DART_STEP_BASE = 2;
const SPIKE_STRIKE = 3;
const DASH_COOLDOWN = 15;
const DASH_COOLDOWN_ENRAGED = 10;

export interface Crack {
    readonly tile: Tile;
    readonly strikesAt: number;
}

const HEAD_GAZE_HP = 570;
/** Single heads come 14-28 ticks apart; pairs (awakened below half) at least 10; enraged, nearly every swing carries a pair. */
const HEAD_MIN_GAP = 14;
const HEAD_SPREAD = 15;
const PAIR_MIN_GAP = 10;
const PAIR_SPREAD = 7;
const HEAD_MIN_GAP_ENRAGED = 5;
const HEAD_SPREAD_ENRAGED = 1;
const HEAD_RANGE = 12;
const HEAD_LAUNCH = 1;
const HEAD_FLIGHT = 3;
const HEAD_AREA = 3;
export const HEAD_LIFETIME = 6;
const HEAD_DRAIN = 10;
const HEAD_LOCKOUT = 3;
/** He swings again two ticks after a gaze lands (wiki). */
const AFTER_GAZE = 2;

export interface Head {
    readonly npc: SimNpc;
    readonly style: HeadStyle;
    readonly landsAt: number;
    readonly goneAt: number;
}

const STRANGLE_GAP = 25;
const STRANGLE_TELEGRAPH = 2;
const STRANGLE_AXE_GAP = 13;
const FIRST_SPORES = 4;
const MAX_SPORES = 6;

export interface Strangle {
    readonly spores: boolean[];
    /** Ticks left to destroy them all. */
    ticksLeft: number;
}

export const ENRAGE_FRACTION = 0.33;
const BARRIER_DROP_DELAY = 5;

export type AttackPlan = "melee" | "dash";

export const MESSAGES = {
    gaze: "Vardorvis' head gazes upon you...",
    lockout: "You've been injured and can't use protection prayers!",
    entangle: "Vardorvis entangles you in some tendrils!",
    escape: "You manage to escape from the tendrils.",
    tighten: "The tendrils tighten around you, damaging you in the process!",
} as const;

export class VardorvisFight {
    readonly rules: ModeRules;
    readonly boss: SimNpc;
    started = false;
    enraged = false;
    private enrageDue = false;
    ticks = 0;
    barrierUp = false;
    barrierDown = false;
    readonly axes: Axe[] = [];
    readonly heads: Head[] = [];
    cracks: Crack[] = [];
    strangle: Strangle | null = null;
    /** Set when a strangle grabs the player (they stop attacking) and when it ends (they may move); the renderer clears them. */
    entangled = false;
    freed = false;
    private strangles = 0;
    private nextAxes = Number.MAX_SAFE_INTEGER;
    private strangleReadyAt = Number.MAX_SAFE_INTEGER;
    private nextGaze = 0;
    private dashReadyAt = 0;
    /** Ticks until the boss may swing again (the engine runs the 5-tick clock; darts and gazes add to it). */
    extraDelay = 0;
    dashing = false;
    private bleed: { amount: number; ticks: number; clock: number } | null = null;
    private lastPlayerTile: Tile;

    constructor(
        private readonly fx: Fx,
        readonly mode: VardorvisMode,
        /** Whether a tile is floor he can land on (no pillar, no barrier). */
        private readonly open: (t: Tile) => boolean,
        private readonly player: SimPlayer,
    ) {
        this.rules = MODES[mode];
        this.boss = new SimNpc("npc.vardorvis", SPAWN, this.rules.hitpoints);
        this.lastPlayerTile = player.tile;
    }

    get dead(): boolean {
        return !this.boss.alive;
    }

    private get hpFraction(): number {
        return Math.max(0, Math.min(1, this.boss.hp / this.boss.maxHp));
    }

    /** Strength rises and defence falls linearly as he loses hitpoints (wiki infobox). */
    get strength(): number {
        const [full, empty] = this.rules.strength;
        return Math.floor(empty + (full - empty) * this.hpFraction);
    }

    get defence(): number {
        const [full, empty] = this.rules.defence;
        return Math.floor(empty + (full - empty) * this.hpFraction);
    }

    private get gazeThreshold(): number {
        return Math.floor((HEAD_GAZE_HP * this.boss.maxHp) / 700);
    }

    /** A player hit landing on him; the first one starts the fight. Returns the damage dealt. */
    hitBoss(damage: number): number {
        if (this.dead) return 0;
        const dealt = Math.min(this.boss.hp, Math.max(0, damage));
        this.boss.hp -= dealt;
        if (!this.started) this.start();
        if (this.boss.hp < this.boss.maxHp * ENRAGE_FRACTION && !this.enraged) this.enrageDue = true;
        if (this.dead) this.die();
        return dealt;
    }

    private start() {
        this.started = true;
        this.barrierUp = true;
        this.nextAxes = this.ticks + AXE_FIRST_DELAY;
        this.strangleReadyAt = this.nextAxes + 1;
    }

    private die() {
        this.strangle = null;
        this.fx.later(BARRIER_DROP_DELAY, () => {
            this.barrierUp = false;
            this.barrierDown = true;
        });
    }

    /** One game tick, after due hits have landed. */
    tick(): void {
        this.ticks++;
        if (this.extraDelay > 0) this.extraDelay--;
        this.tickBleed();
        this.lastPlayerTile = this.player.tile;
        this.tickStrangle();
        this.heads.splice(0, this.heads.length, ...this.heads.filter((h) => h.goneAt > this.ticks));
        this.cracks = this.cracks.filter((c) => c.strikesAt >= this.ticks);
        if (!this.started || this.dead) return;
        if (this.ticks >= this.nextAxes) this.axesOrStrangle();
    }

    /** What his next swing is, when the engine says he may swing (he stands beside the player). */
    nextAttack(): AttackPlan | null {
        if (!this.started || this.dead || this.dashing || this.extraDelay > 0) return null;
        const enrage = this.enrageDue;
        const dashWeight = this.enraged ? 2 : 1;
        const meleeWeight = this.enraged ? 5 : 6;
        const dashReady = this.ticks >= this.dashReadyAt;
        const roll = this.fx.random.nextInt(meleeWeight + (dashReady ? dashWeight : 0));
        const plan: AttackPlan = roll >= meleeWeight ? "dash" : "melee";
        if (enrage) {
            this.enraged = true;
            this.enrageDue = false;
        }
        if (plan === "dash") this.dash();
        return plan;
    }

    /** His melee swing rolled [damage]; heals him when it lands and may call his head. */
    meleeLanded(damage: number, delay: number): void {
        this.healLater(damage, delay);
        this.maybeGaze();
    }

    private healLater(damage: number, delay: number) {
        if (damage <= 0) return;
        this.fx.later(delay, () => {
            if (!this.dead) this.boss.heal(Math.floor(damage / 2));
        });
    }

    private hurt(damage: number, delay: number, source: string, healDelay = delay) {
        this.fx.hazard(this.player, damage, delay, source);
        this.healLater(damage, healDelay);
    }

    private axesOrStrangle() {
        const strangleReady = this.ticks >= this.strangleReadyAt && this.boss.hp < this.gazeThreshold && this.strangle === null;
        if (strangleReady && this.fx.random.nextInt(3) === 0) {
            this.strangleReadyAt = this.ticks + STRANGLE_GAP;
            this.nextAxes =
                this.mode === "awakened" ? this.ticks + AWAKENED_STRANGLE_AXE_GAP : this.ticks + STRANGLE_TELEGRAPH + this.rules.strangleTicks + 1 + STRANGLE_AXE_GAP;
            this.beginStrangle();
            return;
        }
        this.nextAxes = this.ticks + (this.enraged ? this.rules.enragedAxeInterval : this.rules.axeInterval);
        this.throwAxes();
    }

    private throwAxes() {
        const extra = this.fx.random.nextInt(AXE_EXTRA_CHANCE) === 0;
        const count = Math.min(ANCHORS.length, axeCount(this.boss.hp, this.mode, extra));
        const anchors = this.fx.random.shuffle(ANCHORS).slice(0, count);
        for (const anchor of anchors) {
            const tendril = new SimNpc("npc.vardorvis_big_tentacle", translate(SPAWN, anchor.dx, anchor.dz), 1);
            const npc = new SimNpc("npc.vardorvis_axe", translate(SPAWN, anchor.dx, anchor.dz), 1);
            const axe: Axe = { anchor, releaseAt: this.ticks + AXE_WINDUP, at: null, npc, tendril, leg: -1, struck: false };
            this.axes.push(axe);
            this.fx.anim(tendril, "seq.npc_vardorvis_axe_01_spawn_01");
            this.fx.later(AXE_WINDUP_ANIM, () => this.fx.anim(tendril, "seq.npc_vardorvis_axe_01_attack_start"));
            this.fx.later(AXE_WINDUP, () => this.release(axe));
        }
    }

    private release(axe: Axe) {
        if (this.dead) {
            this.dropAxe(axe);
            return;
        }
        const { hx, hz } = heading(axe.anchor);
        axe.at = translate(SPAWN, axe.anchor.dx + hx * AXE_INSET, axe.anchor.dz + hz * AXE_INSET);
        axe.npc.tile = axe.at;
        this.fx.anim(axe.npc, "seq.proj_vardorvis_axe_01");
        if (this.rules.axesHitOnAppearing) this.strikeAxe(axe, axe.at, axe.at, false);
        AXE_STEPS.forEach((advance, i) => {
            this.fx.later(AXE_STEP_BASE + i, () => {
                if (this.dead || axe.at === null) return;
                const from = axe.at;
                const to = clampToArena(translate(from, hx * advance, hz * advance));
                axe.at = to;
                axe.npc.tile = to;
                axe.leg = i;
                this.strikeAxe(axe, from, to, true);
                if (i === AXE_STEPS.length - 1) this.fx.later(1, () => this.dropAxe(axe));
            });
        });
    }

    private dropAxe(axe: Axe) {
        const at = this.axes.indexOf(axe);
        if (at >= 0) this.axes.splice(at, 1);
    }

    private strikeAxe(axe: Axe, from: Tile, to: Tile, bleed: boolean) {
        if (axe.struck || !this.player.alive) return;
        const p = this.player.tile;
        const minX = Math.min(from.x, to.x);
        const minZ = Math.min(from.z, to.z);
        const maxX = Math.max(from.x, to.x) + AXE_SIZE - 1;
        const maxZ = Math.max(from.z, to.z) + AXE_SIZE - 1;
        if (p.x < minX || p.x > maxX || p.z < minZ || p.z > maxZ) return;
        axe.struck = true;
        let damage = this.fx.random.nextInt(this.rules.axeMax + 1);
        if (this.player.protects("melee")) damage = Math.floor(damage * SPECIAL_PRAYED);
        this.hurt(damage, 1, "Swinging axes");
        if (bleed) this.bleed = { amount: this.rules.bleed, ticks: BLEED_HITS * BLEED_INTERVAL, clock: 0 };
    }

    /** Bleed: a hit every 3 ticks, or every tick the player runs (wiki). */
    private tickBleed() {
        const b = this.bleed;
        if (!b) return;
        const ran = chebyshev(this.player.tile, this.lastPlayerTile) >= 2;
        b.clock++;
        b.ticks--;
        if (ran || b.clock % BLEED_INTERVAL === 0) this.hurt(b.amount, 0, "Bleed");
        if (b.ticks <= 0 || !this.player.alive) this.bleed = null;
    }

    get bleeding(): boolean {
        return this.bleed !== null;
    }

    /** A haemostatic dressing: stops the bleed; says whether there was one (wiki: then it heals 5). */
    stopBleed(): boolean {
        const was = this.bleed !== null;
        this.bleed = null;
        return was;
    }

    private dash() {
        this.dashing = true;
        this.dashReadyAt = this.ticks + (this.enraged ? DASH_COOLDOWN_ENRAGED : DASH_COOLDOWN);
        const darts = dartCount(this.boss.hp, this.boss.maxHp);
        const plan = planDarts(darts, (items) => this.fx.random.shuffle(items));
        this.extraDelay = ATTACK_RATE + darts;
        for (let i = 0; i < plan.length; i++) {
            this.fx.later(DART_STEP_BASE + i, () => {
                if (!this.dead) this.dart(plan[i]);
                if (i === plan.length - 1) this.dashing = false;
            });
        }
    }

    private dart(marks: Mark[]) {
        const from = this.boss.tile;
        const dest = this.dartTile();
        this.boss.tile = dest;
        this.fx.anim(this.boss, "seq.npc_vardorvis_01_dash_01");
        const inPlace = sameTile(dest, from);
        const planned = inPlace ? marks.filter((m) => (m.dx !== 0 || m.dz !== 0) && inInterior(translate(this.player.tile, m.dx, m.dz))).slice(0, 1) : marks;
        const seen = new Set<string>();
        const tiles: { tile: Tile; delay: number }[] = [];
        for (const m of planned) {
            const t = translate(this.player.tile, m.dx, m.dz);
            if (!inInterior(t) || seen.has(tileKey(t))) continue;
            seen.add(tileKey(t));
            tiles.push({ tile: t, delay: m.delay });
        }
        const strikesAt = this.ticks + SPIKE_STRIKE;
        for (const t of tiles) {
            this.fx.spot("spotanim.vfx_vardorvis_spike_warning_01", t.tile, 0, t.delay);
            this.cracks.push({ tile: t.tile, strikesAt });
        }
        this.fx.later(SPIKE_STRIKE, () => {
            if (this.dead) return;
            for (const t of tiles) this.fx.spot("spotanim.vfx_vardorvis_spike_combined", t.tile, 0, t.delay);
            if (!this.player.alive || !tiles.some((t) => sameTile(t.tile, this.player.tile))) return;
            let damage = this.fx.random.nextInt(this.rules.spikeMax + 1);
            if (this.player.protects("melee")) damage = Math.floor(damage * SPECIAL_PRAYED);
            this.hurt(damage, 0, "Spikes", 1);
        });
    }

    /**
     * He can't reach the player (wiki: he then launches a single crack under them): one spike on their
     * tile, striking like a dart's. Ticks he has been unable to swing are counted by the renderer.
     */
    throwSpike(): void {
        if (!this.started || this.dead || this.dashing || !this.player.alive) return;
        const at = this.player.tile;
        if (!inInterior(at)) return;
        const strikesAt = this.ticks + SPIKE_STRIKE;
        this.fx.anim(this.boss, "seq.npc_vardorvis_01_melee_01");
        this.fx.spot("spotanim.vfx_vardorvis_spike_warning_01", at, 0, CENTRE_CYCLES);
        this.cracks.push({ tile: at, strikesAt });
        this.extraDelay = Math.max(this.extraDelay, 1);
        this.fx.later(SPIKE_STRIKE, () => {
            if (this.dead) return;
            this.fx.spot("spotanim.vfx_vardorvis_spike_combined", at, 0, CENTRE_CYCLES);
            if (!this.player.alive || !sameTile(at, this.player.tile)) return;
            let damage = this.fx.random.nextInt(this.rules.spikeMax + 1);
            if (this.player.protects("melee")) damage = Math.floor(damage * SPECIAL_PRAYED);
            this.hurt(damage, 0, "Spikes", 1);
        });
    }

    /** A free 2x2 spot hugging the player, or where he stands when they hug the tendrils (wiki) or none fits. */
    private dartTile(): Tile {
        const p = this.player.tile;
        if (nextToBarrier(p)) return this.boss.tile;
        const minX = ARENA.minX + 1;
        const maxX = ARENA.maxX - BOSS_SIZE;
        const minZ = ARENA.minZ + 1;
        const maxZ = ARENA.maxZ - BOSS_SIZE;
        const here = this.boss.tile;
        for (const [ox, oz] of this.fx.random.shuffle(DART_OFFSETS)) {
            const t = translate(p, ox, oz);
            if (t.x < minX || t.x > maxX || t.z < minZ || t.z > maxZ || sameTile(t, here)) continue;
            if (this.footprintClear(t, here)) return t;
        }
        return here;
    }

    private footprintClear(sw: Tile, here: Tile): boolean {
        for (let fx = 0; fx < BOSS_SIZE; fx++)
            for (let fz = 0; fz < BOSS_SIZE; fz++) {
                const t = translate(sw, fx, fz);
                const underNow = t.x >= here.x && t.x < here.x + BOSS_SIZE && t.z >= here.z && t.z < here.z + BOSS_SIZE;
                if (!underNow && !this.open(t)) return false;
                if (sameTile(t, this.player.tile)) return false;
            }
        return true;
    }

    private maybeGaze() {
        if (this.boss.hp >= this.gazeThreshold || this.ticks < this.nextGaze) return;
        if (!this.player.alive || chebyshev(this.player.tile, this.boss.tile) > HEAD_RANGE) return;
        const pair = this.rules.magicHeads && this.boss.hp < this.boss.maxHp / 2;
        const [gap, spread] = this.enraged ? [HEAD_MIN_GAP_ENRAGED, HEAD_SPREAD_ENRAGED] : pair ? [PAIR_MIN_GAP, PAIR_SPREAD] : [HEAD_MIN_GAP, HEAD_SPREAD];
        this.nextGaze = this.ticks + gap + this.fx.random.nextInt(spread);
        const first: HeadStyle = this.rules.magicHeads && this.fx.random.bool() ? "magic" : "ranged";
        const styles: HeadStyle[] = pair ? [first, first === "magic" ? "ranged" : "magic"] : [first];
        styles.forEach((style, i) => this.fx.later(HEAD_LAUNCH + i, () => this.gaze(style)));
        this.extraDelay = Math.max(this.extraDelay, HEAD_LAUNCH + styles.length - 1 + HEAD_FLIGHT + AFTER_GAZE);
    }

    private gaze(style: HeadStyle) {
        if (this.dead || !this.player.alive) return;
        const head = new SimNpc("npc.vardorvis_head_tentacle", this.headTile(), 1);
        this.heads.push({ npc: head, style, landsAt: this.ticks + HEAD_FLIGHT, goneAt: this.ticks + HEAD_LIFETIME });
        this.fx.message(MESSAGES.gaze, "ff289d");
        this.fx.anim(head, "seq.npc_vardorvis_01_head_01_scream_01");
        this.fx.spot(style === "magic" ? "spotanim.vfx_vardorvis_01_head_01_scream_magic_01" : "spotanim.vfx_vardorvis_01_head_01_scream_ranged_01", head.tile, 0);
        this.fx.projectile(
            head.tile,
            this.player,
            style === "magic" ? "spotanim.vfx_vardorvis_head_projectile_magic_01" : "spotanim.vfx_vardorvis_head_projectile_ranged_01",
            HEAD_FLIGHT,
            { start: 124, end: 96, delay: 15, travel: 75, angle: 8 },
        );
        this.fx.later(HEAD_FLIGHT, () => {
            if (this.dead || !this.player.alive) return;
            this.fx.spot(style === "magic" ? "spotanim.vfx_vardorvis_head_projectile_impact_magic_01" : "spotanim.vfx_vardorvis_head_projectile_impact_ranged_01", this.player, 124);
            if (this.player.protects(style === "magic" ? "magic" : "missiles")) return;
            this.fx.message(MESSAGES.lockout, "ff0000");
            this.player.drain("prayer", HEAD_DRAIN);
            this.player.prayerLockTicks = HEAD_LOCKOUT;
        });
    }

    /** A spot within 3 of the arena centre, clear of his body. */
    private headTile(): Tile {
        const b = this.boss.tile;
        const tooClose = (t: Tile) => t.x >= b.x - 1 && t.x <= b.x + BOSS_SIZE && t.z >= b.z - 1 && t.z <= b.z + BOSS_SIZE;
        const candidates: Tile[] = [];
        for (let dx = -HEAD_AREA; dx <= HEAD_AREA; dx++)
            for (let dz = -HEAD_AREA; dz <= HEAD_AREA; dz++) {
                const t = translate(SPAWN, dx, dz);
                if (!tooClose(t)) candidates.push(t);
            }
        return candidates.length ? this.fx.random.pick(candidates) : translate(SPAWN, HEAD_AREA, HEAD_AREA);
    }

    private beginStrangle() {
        this.fx.anim(this.boss, "seq.npc_vardorvis_01_entangle_start");
        this.fx.later(STRANGLE_TELEGRAPH, () => {
            if (this.dead || !this.player.alive) return;
            this.fx.anim(this.boss, "seq.npc_vardorvis_01_entangle_loop");
            const count = Math.min(MAX_SPORES, FIRST_SPORES + this.strangles);
            this.strangles++;
            this.strangle = { spores: Array(count).fill(true), ticksLeft: this.rules.strangleTicks + 1 };
            this.entangled = true;
            this.player.frozenTicks = this.rules.strangleTicks + 1;
            this.fx.message(MESSAGES.entangle, "ff3045");
            this.fx.spot("spotanim.vfx_player_vardorvis_spores_spawn", this.player);
        });
    }

    /** The player clicks spore [index] on the strangle overlay. */
    destroySpore(index: number): void {
        const s = this.strangle;
        if (!s || !s.spores[index]) return;
        s.spores[index] = false;
        if (s.spores.every((alive) => !alive)) this.endStrangle();
    }

    private tickStrangle() {
        if (this.strangle && --this.strangle.ticksLeft <= 0) this.endStrangle();
    }

    private endStrangle() {
        const s = this.strangle;
        if (!s) return;
        this.strangle = null;
        this.freed = true;
        this.fx.anim(this.boss, "seq.npc_vardorvis_01_entangle_end");
        this.fx.spot("spotanim.vfx_player_vardorvis_spores_despawn", this.player);
        if (s.spores.some((alive) => alive)) {
            this.fx.message(MESSAGES.tighten, "ff3045");
            this.hurt(this.rules.strangleDamage, 1, "Strangle");
        } else this.fx.message(MESSAGES.escape, "229628");
    }
}

function clampToArena(t: Tile): Tile {
    return { x: Math.max(ARENA.minX, Math.min(ARENA.maxX, t.x)), z: Math.max(ARENA.minZ, Math.min(ARENA.maxZ, t.z)) };
}
