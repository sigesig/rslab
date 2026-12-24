import { Protection, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { Range, range } from "../../core/rng.js";
import { Tile, chebyshev, sameTile, tile, translate } from "../../core/tile.js";
import { Dart, planCatchUp, planDart, besidePlayer, under } from "./spikes.js";

/**
 * Vardorvis, the Stranglewood Ritual Site boss: a 2x2 melee fighter whose strength rises and
 * defence falls as he loses hitpoints, who heals half of every hit he lands, and who mixes in
 * swinging axes, darting spikes, his head's gaze and the strangle. Port of the lab server's
 * content/bosses/vardorvis, checked against the wiki (Vardorvis, Vardorvis/Strategies,
 * Vardorvis' Head), with timings measured in Scim.GG's recordings and packet logs of both modes
 * (github.com/scimgg/scimgg, docs/encounters/vardorvis-facts-spec.md and vardorvis-policy.md, MIT).
 * Tiles are region-local (region 4405, plane 0), x east and z north.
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
    readonly axe: Range;
    readonly bleed: number;
    readonly spikeMax: number;
    /** Ticks to destroy every spore. */
    readonly strangleTicks: number;
    readonly strangleDamage: Range;
    readonly axeInterval: number;
    readonly enragedAxeInterval: number;
    /** Axes also hit whoever stands where they appear, without a bleed. */
    readonly axesHitOnAppearing: boolean;
    /** The head may cast magic too, and fires pairs (magic and ranged) below half hitpoints. */
    readonly magicHeads: boolean;
    /** What a head the player didn't pray against also hits. */
    readonly headDamage: Range | null;
    /** The share of a swing Protect from Melee lets through. */
    readonly meleePrayed: number;
    /** Heads and Strangles start below this many hitpoints. */
    readonly gazeBelow: number;
    /** Below this his next attack is his last ordinary one. */
    readonly enrageBelow: number;
    /** Attacks between two dashes. */
    readonly attacksPerDash: number;
}

export const MODES: Record<VardorvisMode, ModeRules> = {
    normal: {
        hitpoints: 700,
        attack: 280,
        magic: 215,
        strength: [270, 360],
        defence: [215, 145],
        axe: range(0, 35),
        bleed: 3,
        spikeMax: 25,
        strangleTicks: 5,
        strangleDamage: range(25, 25),
        axeInterval: 13,
        enragedAxeInterval: 8,
        axesHitOnAppearing: false,
        magicHeads: false,
        headDamage: null,
        meleePrayed: 0.25,
        gazeBelow: 570,
        enrageBelow: 231,
        attacksPerDash: 6,
    },
    awakened: {
        hitpoints: 1400,
        attack: 420,
        magic: 215,
        strength: [391, 522],
        defence: [268, 181],
        axe: range(28, 96),
        bleed: 5,
        spikeMax: 40,
        strangleTicks: 3,
        strangleDamage: range(31, 40),
        axeInterval: 8,
        enragedAxeInterval: 8,
        axesHitOnAppearing: true,
        magicHeads: true,
        headDamage: range(4, 6),
        meleePrayed: 0.1,
        gazeBelow: 1134,
        enrageBelow: 280,
        attacksPerDash: 5,
    },
};

export const BOSS_SIZE = 2;
export const ATTACK_RATE = 5;
export const MELEE_REACH = 1;
/** Protect from Melee halves an axe's hit; it does nothing against spikes. */
const AXE_PRAYED = 0.5;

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
export const AXE_SIZE = 3;
/** Tiles an axe is from its tendril at the end of each tick, the first being where it slides from. */
export const AXE_PATH = [1, 2, 4, 6, 8, 9] as const;
export const ANCHORS: readonly Anchor[] = [-AXE_RING, 0, AXE_RING].flatMap((dx) =>
    [-AXE_RING, 0, AXE_RING].filter((dz) => dx !== 0 || dz !== 0).map((dz) => ({ dx, dz })),
);
export const heading = (a: Anchor) => ({ hx: -Math.sign(a.dx), hz: -Math.sign(a.dz) });

/** The tendril throws its axe 3 ticks after it rises. */
const AXE_WINDUP = 3;
const AXE_WINDUP_ANIM = 1;
const AXE_EXTRA_CHANCE = 4;
/** Awakened: a fourth axe grows likelier from 1140 hitpoints down to 462, never certain. */
const FOURTH_AXE = { from: 1140, to: 462, most: 6 / 7 } as const;
/** A bleed hits this many ticks after the axe did, and once more 2 ticks after each tick the player ran. */
const BLEED_TICKS = [6, 11, 16] as const;
const BLEED_RUN_DELAY = 2;

/** How many axes a set throws at [hitpoints] for a [roll] of 0 to 1 (normal: wiki; awakened: recorded sets). */
export function axeCount(hitpoints: number, mode: VardorvisMode, roll: number): number {
    if (mode === "awakened") {
        if (hitpoints > 1380) return 2;
        return roll < Math.min(FOURTH_AXE.most, (FOURTH_AXE.from - hitpoints) / (FOURTH_AXE.from - FOURTH_AXE.to)) ? 4 : 3;
    }
    const extra = roll < 1 / AXE_EXTRA_CHANCE;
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
    struck: boolean;
}

/** South-west tile of the axe from [anchor] at [leg] of its path. */
export const axeTile = (anchor: Anchor, leg: number): Tile => {
    const { hx, hz } = heading(anchor);
    return translate(SPAWN, anchor.dx + hx * AXE_PATH[leg], anchor.dz + hz * AXE_PATH[leg]);
};
const axeCovers = (sw: Tile, t: Tile) => t.x >= sw.x && t.x < sw.x + AXE_SIZE && t.z >= sw.z && t.z < sw.z + AXE_SIZE;

/** Darting spikes: normal goes by hitpoints (wiki), awakened has two darts below two thirds and three only enraged (recorded). */
export function dartCount(hitpoints: number, mode: VardorvisMode, enraged: boolean): number {
    if (mode === "awakened") return enraged ? 3 : hitpoints < 933 ? 2 : 1;
    if (hitpoints > 500) return 1;
    return hitpoints > 130 ? 2 : 3;
}

const CENTRE_CYCLES = 6;
const SPIKE_STRIKE = 3;

export interface Crack {
    readonly tile: Tile;
    readonly strikesAt: number;
    /** Client cycles its graphics wait. */
    readonly delay: number;
}

/** Ticks between volleys: a single head's, then a pair's. */
const HEAD_GAP = 14;
const PAIR_GAP = 10;
/** Chance that a set of axes comes with a volley, late in the fight, and that an enraged swing does. */
const HEAD_CHANCE = 3 / 4;
const LATE_HEAD_CHANCE = 1 / 6;
const LATE_HEAD_FRACTION = 0.33;
const ENRAGED_HEAD_CHANCE = 8 / 9;
const MAGIC_HEAD_CHANCE = 2 / 13;
const HEAD_FLIGHT = 3;
/** Heads rise in the 5x5 round the arena's middle, at least 2 tiles from the player. */
const HEAD_AREA = 2;
const MIDDLE = translate(SPAWN, 1, 1);
const HEAD_DRAIN = 10;
const HEAD_LOCKOUT = 3;

export interface Head {
    readonly npc: SimNpc;
    readonly style: HeadStyle;
    readonly landsAt: number;
    readonly goneAt: number;
}

/** Chance that a set of axes gives way to a Strangle. */
const STRANGLE_CHANCE = 1 / 8;
const STRANGLE_TELEGRAPH = 2;
/** He swings again 3 ticks after the swing that entangles, without showing it. */
const HIDDEN_SWING = 3;
const FIRST_SPORES = 4;
const MAX_SPORES = 6;

export interface Strangle {
    readonly spores: boolean[];
    /** Ticks left to destroy them all. */
    ticksLeft: number;
}

const BARRIER_DROP_DELAY = 5;

/** "hidden" is the swing he makes while the tendrils hold the player: it hits, but shows no animation. */
export type AttackPlan = "melee" | "entangle" | "hidden" | "dash";

export const MESSAGES = {
    gaze: "Vardorvis' head gazes upon you...",
    lockout: "You've been injured and can't use protection prayers!",
    entangle: "Vardorvis entangles you in some tendrils!",
    escape: "You manage to escape from the tendrils.",
    bleed: "You have started bleeding!",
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
    /** The tick until which a Strangle keeps him where he is. */
    private holdUntil = 0;
    /** A set of axes gave way to a Strangle: his next swing entangles, unless the next set comes first. */
    private strangleDue = false;
    private afterStrangle = false;
    private hiddenSwing = false;
    private nextAxes = Number.MAX_SAFE_INTEGER;
    private lastVolley = Number.MIN_SAFE_INTEGER;
    private volleyDue = false;
    private volleys = 0;
    private sinceDash = 0;
    /** Ticks until the boss may swing again, beyond the engine's 5-tick clock. */
    extraDelay = 0;
    /** Darts still to come, where the attack began, and whether he spent a tick chasing before the next one. */
    private darts: { left: number; index: number; origin: Tile; held: boolean; cracked: Tile[] } | null = null;
    private dashedAt = -1;
    private bleed: { amount: number; hitAt: number; due: number[] } | null = null;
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

    /** He doesn't walk while he darts or holds the player in the tendrils. */
    get rooted(): boolean {
        return this.dashedAt === this.ticks || (this.darts !== null && !this.darts.held) || this.ticks < this.holdUntil;
    }

    get dashing(): boolean {
        return this.darts !== null;
    }

    /** A player hit landing on him; the first one starts the fight. Returns the damage dealt. */
    hitBoss(damage: number): number {
        if (this.dead) return 0;
        const dealt = Math.min(this.boss.hp, Math.max(0, damage));
        this.boss.hp -= dealt;
        if (!this.started) this.start();
        if (this.boss.hp < this.rules.enrageBelow && !this.enraged) this.enrageDue = true;
        if (this.dead) this.die();
        return dealt;
    }

    private start() {
        this.started = true;
        this.barrierUp = true;
        // His first swing comes a tick after the hit, the first axes one wave after that swing.
        this.nextAxes = this.ticks + 1 + this.rules.axeInterval;
        this.fx.sound("synth.dt2_vardorvis_spike_wall_spawn_01");
    }

    private die() {
        this.strangle = null;
        this.darts = null;
        this.bleed = null;
        this.axes.length = 0;
        this.fx.later(BARRIER_DROP_DELAY, () => {
            this.fx.sound("synth.dt2_vardorvis_spike_wall_despawn_01");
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
        this.tickCracks();
        if (!this.started || this.dead) return;
        this.tickAxes();
        if (this.darts) this.nextDart();
        if (this.ticks >= this.nextAxes) this.axesOrStrangle();
    }

    /** What his next swing is, when the engine says he may swing (he stands beside the player). */
    nextAttack(): AttackPlan | null {
        if (!this.started || this.dead || this.darts || this.extraDelay > 0) return null;
        const lastOrdinary = this.enrageDue;
        const plan = this.pickAttack();
        if (lastOrdinary) {
            this.enraged = true;
            this.enrageDue = false;
        }
        return plan;
    }

    private pickAttack(): AttackPlan {
        if (this.hiddenSwing) {
            this.hiddenSwing = false;
            this.sinceDash++;
            return "hidden";
        }
        if (this.strangleDue) {
            this.strangleDue = false;
            this.sinceDash++;
            this.beginStrangle();
            return "entangle";
        }
        if (this.sinceDash >= this.rules.attacksPerDash && this.ticks >= this.holdUntil) {
            this.sinceDash = 0;
            this.dash();
            return "dash";
        }
        this.sinceDash++;
        this.maybeGaze();
        return "melee";
    }

    /** His swing rolled [damage]; half of it heals him when it lands, [delay] ticks from now. */
    meleeLanded(damage: number, delay: number): void {
        this.healLater(damage, delay);
    }

    private healLater(damage: number, delay: number) {
        if (damage <= 0) return;
        this.fx.later(delay, () => {
            if (!this.dead) this.boss.heal(Math.floor(damage / 2));
        });
    }

    private hurt(damage: number, source: string, need?: Protection) {
        this.fx.hazard(this.player, damage, 0, source, need);
    }

    private axesOrStrangle() {
        const late = this.boss.hp < this.rules.gazeBelow;
        const followsStrangle = this.afterStrangle;
        this.afterStrangle = false;
        this.strangleDue = false;
        this.nextAxes = this.ticks + (this.enraged ? this.rules.enragedAxeInterval : this.rules.axeInterval);
        const spiking = this.darts !== null || this.cracks.some((c) => c.strikesAt > this.ticks);
        if (late && !followsStrangle && !spiking && this.strangle === null && this.fx.random.next() < STRANGLE_CHANCE) {
            this.strangleDue = true;
            this.afterStrangle = true;
            return;
        }
        const chance = this.mode === "awakened" && this.boss.hp < this.boss.maxHp * LATE_HEAD_FRACTION ? LATE_HEAD_CHANCE : HEAD_CHANCE;
        this.volleyDue = late && !this.enraged && (followsStrangle || this.fx.random.next() < chance);
        this.throwAxes();
    }

    private throwAxes() {
        const count = Math.min(ANCHORS.length, axeCount(this.boss.hp, this.mode, this.fx.random.next()));
        const anchors = this.fx.random.shuffle(ANCHORS).slice(0, count);
        this.fx.sound("synth.dt2_vardorvis_tentacle_spawn_01");
        for (const anchor of anchors) {
            const at = translate(SPAWN, anchor.dx, anchor.dz);
            const tendril = new SimNpc("npc.vardorvis_big_tentacle", at, 1);
            const axe: Axe = { anchor, releaseAt: this.ticks + AXE_WINDUP, at: null, npc: new SimNpc("npc.vardorvis_axe", axeTile(anchor, 0), 1), tendril, struck: false };
            this.axes.push(axe);
            this.fx.anim(tendril, "seq.npc_vardorvis_axe_01_spawn_01");
            this.fx.later(AXE_WINDUP_ANIM, () => this.fx.anim(tendril, "seq.npc_vardorvis_axe_01_attack_start"));
        }
        // Awakened: whoever stands where one comes out is hit as it rises, once a set.
        if (!this.rules.axesHitOnAppearing || !this.player.alive) return;
        if (anchors.some((anchor) => axeCovers(axeTile(anchor, 0), this.player.tile))) this.axeHit(false);
    }

    /**
     * Flies the axes. A tick hurts whoever ended the last one where the axe stood then, unless the axe was only just
     * leaving that tile: stepping onto a tile an axe moves off is the skip.
     */
    private tickAxes() {
        for (const axe of [...this.axes]) {
            const leg = this.ticks - axe.releaseAt;
            if (leg < 0) continue;
            if (leg === 0) this.fx.anim(axe.npc, "seq.proj_vardorvis_axe_01");
            const now = axeTile(axe.anchor, leg);
            const p = this.player.tile;
            if (!axe.struck && this.player.alive && axeCovers(now, p) && (leg <= 1 || !axeCovers(axeTile(axe.anchor, leg - 1), p))) {
                axe.struck = true;
                this.axeHit(true);
            }
            if (leg === AXE_PATH.length - 1) this.axes.splice(this.axes.indexOf(axe), 1);
            else axe.npc.tile = axe.at = axeTile(axe.anchor, leg + 1);
        }
    }

    /** Neither the axe nor the bleed heals him. */
    private axeHit(bleed: boolean) {
        const rolled = this.fx.roll(this.rules.axe);
        this.hurt(this.player.protects("melee") ? Math.floor(rolled * AXE_PRAYED) : rolled, "Swinging axes");
        this.fx.sound("synth.dt2_vardorvis_axe_player_impact_03");
        if (!bleed) return;
        this.fx.sound("synth.bleed_start");
        this.fx.message(MESSAGES.bleed, "ff3045");
        this.bleed = { amount: this.rules.bleed, hitAt: this.ticks, due: BLEED_TICKS.map((t) => this.ticks + t) };
    }

    /** Bleed: three hits, and another 2 ticks after each tick the player ran. */
    private tickBleed() {
        const b = this.bleed;
        if (!b) return;
        const last = b.hitAt + BLEED_TICKS[BLEED_TICKS.length - 1];
        const ranOn = this.ticks - 1;
        if (chebyshev(this.player.tile, this.lastPlayerTile) >= 2 && ranOn >= b.hitAt) {
            const at = ranOn + BLEED_RUN_DELAY;
            if (at <= last && !b.due.includes(at)) b.due.push(at);
        }
        if (b.due.includes(this.ticks)) this.hurt(b.amount, "Bleed");
        if (this.ticks >= last || !this.player.alive) this.bleed = null;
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

    /** The first dart takes the place of a swing; the rest follow a tick apart, and he swings the tick after the last. */
    private dash() {
        const left = dartCount(this.boss.hp, this.mode, this.enraged);
        this.darts = { left, index: 0, origin: this.boss.tile, held: false, cracked: [] };
        this.nextDart();
    }

    private nextDart() {
        const d = this.darts;
        if (!d) return;
        const from = this.boss.tile;
        const player = this.player.tile;
        // A player who ran out of his reach between darts gets a tick of chase first.
        if (d.index > 0 && !d.held && !besidePlayer(from, player) && !under(from, player)) {
            d.held = true;
            return;
        }
        const floor = { open: this.open, inside: inInterior };
        const random = () => this.fx.random.next();
        const caughtUp = d.held ? planCatchUp(d.origin, from, player, floor, d.cracked, random) : null;
        this.dart(caughtUp ?? planDart(d.index, from, player, floor, d.cracked, random), d.cracked);
        d.held = false;
        d.index++;
        if (--d.left <= 0) {
            this.darts = null;
            this.extraDelay = 1;
        }
    }

    private dart({ to, marks, crosses }: Dart, cracked: Tile[]) {
        this.dashedAt = this.ticks;
        this.boss.tile = to;
        this.fx.anim(this.boss, "seq.npc_vardorvis_01_dash_01");
        if (crosses) this.fx.sound("synth.dt2_vardorvis_spike_spawn_02", this.player.tile);
        for (const mark of marks) {
            cracked.push(mark.tile);
            this.crack(mark.tile, mark.delay);
        }
    }

    private crack(at: Tile, delay: number) {
        this.fx.spot("spotanim.vfx_vardorvis_spike_warning_01", at, 0, delay);
        this.cracks.push({ tile: at, strikesAt: this.ticks + SPIKE_STRIKE, delay });
    }

    private tickCracks() {
        const striking = this.cracks.filter((c) => c.strikesAt === this.ticks);
        this.cracks = this.cracks.filter((c) => c.strikesAt >= this.ticks);
        if (this.dead || striking.length === 0) return;
        for (const c of striking) this.fx.spot("spotanim.vfx_vardorvis_spike_combined", c.tile, 0, c.delay);
        this.fx.sound("synth.dt2_vardorvis_spike_despawn_02", striking[0].tile);
        this.fx.sound("synth.dt2_vardorvis_spike_impact_01");
        if (!this.player.alive || !striking.some((c) => sameTile(c.tile, this.player.tile))) return;
        const damage = this.fx.random.nextInt(this.rules.spikeMax + 1);
        this.hurt(damage, "Spikes");
        this.healLater(damage, 1);
    }

    /**
     * He can't reach the player (wiki: he then launches a single crack under them): one spike on their
     * tile, striking like a dart's. Ticks he has been unable to swing are counted by the renderer.
     */
    throwSpike(): void {
        if (!this.started || this.dead || this.darts || !this.player.alive || !inInterior(this.player.tile)) return;
        this.fx.anim(this.boss, "seq.npc_vardorvis_01_melee_01");
        this.crack(this.player.tile, CENTRE_CYCLES);
        this.extraDelay = Math.max(this.extraDelay, ATTACK_RATE);
    }

    /** A head rises with his swing: on the first one below the threshold, then on those the axes bring, and nearly every one enraged. */
    private maybeGaze() {
        if (this.boss.hp >= this.rules.gazeBelow || !this.player.alive) return;
        const pair = this.rules.magicHeads && this.boss.hp < this.boss.maxHp / 2;
        if (this.enraged) {
            if (this.fx.random.next() >= ENRAGED_HEAD_CHANCE) return;
        } else if (this.volleys > 0 && (!this.volleyDue || this.ticks - this.lastVolley < (pair ? PAIR_GAP : HEAD_GAP))) return;
        this.volleys++;
        this.volleyDue = false;
        this.lastVolley = this.ticks;
        this.fx.message(MESSAGES.gaze, "ff289d");
        const magic = this.rules.magicHeads && this.fx.random.next() < (pair ? 0.5 : MAGIC_HEAD_CHANCE);
        this.gaze(magic ? "magic" : "ranged", 0);
        if (pair) this.fx.later(1, () => this.gaze(magic ? "ranged" : "magic", 1));
    }

    private gaze(style: HeadStyle, index: number) {
        if (this.dead || !this.player.alive) return;
        const head = new SimNpc("npc.vardorvis_head_tentacle", this.headTile(), 1);
        this.heads.push({ npc: head, style, landsAt: this.ticks + HEAD_FLIGHT, goneAt: this.ticks + HEAD_FLIGHT + index });
        this.fx.sound(style === "magic" ? "synth.abyssal_death" : "synth.tob_sotetseg_attack_ranged");
        this.fx.anim(head, "seq.npc_vardorvis_01_head_01_scream_01");
        this.fx.spot(style === "magic" ? "spotanim.vfx_vardorvis_01_head_01_scream_magic_01" : "spotanim.vfx_vardorvis_01_head_01_scream_ranged_01", head.tile, 0);
        this.fx.projectile(
            head.tile,
            this.player,
            style === "magic" ? "spotanim.vfx_vardorvis_head_projectile_magic_01" : "spotanim.vfx_vardorvis_head_projectile_ranged_01",
            HEAD_FLIGHT,
            { start: 124, end: 96, delay: 15, travel: 75, angle: 8 },
        );
        const prayer: Protection = style === "magic" ? "magic" : "missiles";
        this.fx.later(HEAD_FLIGHT, () => {
            if (this.dead || !this.player.alive) return;
            this.fx.spot(style === "magic" ? "spotanim.vfx_vardorvis_head_projectile_impact_magic_01" : "spotanim.vfx_vardorvis_head_projectile_impact_ranged_01", this.player, 124);
            this.fx.sound("synth.tob_sotetseg_ricochet_player_hit");
            if (this.player.protects(prayer)) return;
            if (this.rules.headDamage) this.hurt(this.fx.roll(this.rules.headDamage), "Head gaze", prayer);
            this.fx.message(MESSAGES.lockout, "ff3045");
            this.player.drain("prayer", HEAD_DRAIN);
            this.player.prayerLockTicks = HEAD_LOCKOUT;
        });
    }

    private headTile(): Tile {
        const area: Tile[] = [];
        for (let dx = -HEAD_AREA; dx <= HEAD_AREA; dx++) for (let dz = -HEAD_AREA; dz <= HEAD_AREA; dz++) area.push(translate(MIDDLE, dx, dz));
        const away = (t: Tile) => chebyshev(t, this.player.tile);
        const free = area.filter((t) => away(t) >= 2 && !under(this.boss.tile, t));
        return free.length ? this.fx.random.pick(free) : area.sort((a, b) => away(b) - away(a))[0];
    }

    private beginStrangle() {
        this.fx.anim(this.boss, "seq.npc_vardorvis_01_entangle_start");
        this.fx.sound("synth.kalthite_queen_hit");
        this.hiddenSwing = true;
        this.extraDelay = HIDDEN_SWING;
        this.holdUntil = this.ticks + STRANGLE_TELEGRAPH + this.rules.strangleTicks + 1;
        this.nextAxes = this.ticks + this.rules.axeInterval;
        this.fx.later(STRANGLE_TELEGRAPH, () => {
            if (this.dead || !this.player.alive) return;
            this.fx.anim(this.boss, "seq.npc_vardorvis_01_entangle_loop");
            const count = Math.min(MAX_SPORES, FIRST_SPORES + this.strangles);
            this.strangles++;
            this.strangle = { spores: Array(count).fill(true), ticksLeft: this.rules.strangleTicks + 1 };
            this.entangled = true;
            this.player.frozenTicks = this.rules.strangleTicks + 1;
            this.fx.message(MESSAGES.entangle, "ff3045");
            this.fx.sound("synth.dt2_vardorvis_entangled_01");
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
        this.holdUntil = Math.min(this.holdUntil, this.ticks + 1);
        this.fx.anim(this.boss, "seq.npc_vardorvis_01_entangle_end");
        this.fx.spot("spotanim.vfx_player_vardorvis_spores_despawn", this.player);
        if (s.spores.some((alive) => alive)) {
            this.fx.message(MESSAGES.tighten, "ff3045");
            this.fx.sound("synth.dt2_vardorvis_entangled_damage_impact_02");
            this.hurt(this.fx.roll(this.rules.strangleDamage), "Strangle");
            return;
        }
        this.fx.message(MESSAGES.escape, "229628");
        this.fx.sound("synth.snap");
    }
}
