import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx, SimLoc } from "../../core/fx.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";
import { COLLAPSE, SIPHONS, SLAMS } from "../../generated/wardens.js";
import { ToaScaling } from "../scaling.js";
import type { God } from "./wardens.js";

/**
 * The Wardens, phase three (region 15696, plane 1): the restored warden slams the floor to its
 * right, its left, then both sides; at 80/60/40/20% it stops to throw energy siphons the player must
 * reverse with melee before it detonates them; phantoms of two earlier bosses join after the second
 * and third sets; at 5% it heals 20%, lightning strikes the floor and the phantom behind it eats the
 * floor row by row. Port of WardensSecondEncounter.kt and WardenSlams/Siphons/Phantoms/Enrage.kt; the enrage
 * and Tumeken's phantoms follow Scim.GG's recordings (MIT: docs/encounters/wardens-facts-spec.md).
 */

export const P3_HP = 880;
export const WARDEN_TILE = tile(30, 32);
export const WARDEN_SIZE = 5;
export const AMASCUT_TILE = tile(28, 7);
export const PLAYER_START = tile(32, 42);
export const CRYSTAL_TILE = tile(32, 34);
export const FLOOR_MIN = tile(22, 37);
export const FLOOR_MAX = tile(42, 45);
const SLAM_ORIGIN = tile(32, 37);
const SIPHON_SOURCE = tile(32, 36);
const BEAM_SOURCE = tile(32, 35);
const VOID = tile(32, 10);

export const PHANTOM_TILES = { right: tile(39, 33), left: tile(21, 33) };
const ZEBAK_APEX = tile(37, 39);
const ZEBAK_SPLIT = tile(34, 36);
const ZEBAK_SOURCE = tile(39, 36);
const AKKHA_SOURCE = tile(41, 35);
const KEPHRI_SOURCE = tile(23, 35);
const KEPHRI_APEX = tile(24, 36);

export type Slam = "east" | "west" | "both";
const SLAM_ORDER: readonly Slam[] = ["east", "west", "both"];
export const SLAM_SEQS: Record<Slam, readonly [string, string]> = {
    east: ["seq.npc_wardens_attackleft01", "seq.npc_wardens_attackleft02"],
    west: ["seq.npc_wardens_attackright01", "seq.npc_wardens_attackright02"],
    both: ["seq.npc_wardens_attackcenter01", "seq.npc_wardens_attackcenter02"],
};
const SLAM_SPOTS = [
    "spotanim.spotanim_wardens01_undertile01_explode01",
    "spotanim.spotanim_wardens01_undertile01_explode02",
    "spotanim.spotanim_wardens01_undertile01_explode03",
    "spotanim.spotanim_wardens01_undertile01_explode04",
];
export const FIRST_SLAM = 6;
const SLAM_RATE = 7;
const OVERCLOCKED_RATE = 6;
const OVERCLOCKED_2_RATE = 4;
const INSANITY_RATE = 3;
const FAST_SLAM_RATE = 4;
const LEAD_PER_TICK = 10;
const STEP_DELAY = 6;
const CENTRE_REDUCTION = 6;
export const CYCLES_PER_TICK = 30;
const SLAM_DAMAGE = 18;
const SLAM_SPREAD = 2;
const BURST_BASE_DELAY = 30;

export const SIPHON_THRESHOLDS = [0.8, 0.6, 0.4, 0.2];
export const ENRAGE_FRACTION = 0.05;
const INCOMING_DELAY = 2;
export const SIPHON_SPAWN = 6;
const BEAM_FIRST = 8;
const BEAM_STEP = 2;
const PHANTOM_DELAY = 3;
const WINDOW_BASE = 3;
const WINDOW_STEP = 3;
const INSANITY_WINDOW_STEP = 2;
export const FAIL_DAMAGE = 11;
const INSANITY_FAIL_FACTOR = 3;
const RESOLVE_DELAY = 1;
const RESUME_DELAY = 9;
const REFLECT_DELAY = 1;
const REFLECT_BASE = 50;
const REFLECT_SLOPE_NUM = 90;
const REFLECT_SLOPE_DEN = 1760;
const PUSH_DISTANCE = 2;

export type PhantomKind = "zebak" | "akkha" | "baba" | "kephri";
export const PHANTOM_NPC: Record<PhantomKind, string> = {
    zebak: "npc.toa_wardens_zebak",
    akkha: "npc.toa_wardens_akkha",
    baba: "npc.toa_wardens_baba",
    kephri: "npc.toa_wardens_kephri",
};
const PHANTOM_FIRST = 8;
const PHANTOM_RATE = 8;
const PHANTOM_ENRAGED = 5;
/** Under Insanity, before and after the enrage. */
const PHANTOM_FAST: Record<PhantomKind, readonly [number, number]> = { zebak: [7, 4], akkha: [7, 4], baba: [6, 3], kephri: [6, 3] };
/** Percent chance that Zebak's phantom changes style after one, two, ... six or more attacks with it. */
const ZEBAK_SWITCH = [20, 23, 26, 29, 34, 41];
const ZEBAK_SPLIT_DELAY = 4;
const ZEBAK_HIT_DELAY = 4;
const ZEBAK_MAX = 16;
const BABA_FALL_TICKS = 6;
const BABA_FAST_FALL_TICKS = 4;
const BABA_ROLL = { min: 13, max: 17 };
const ZEBAK_FRAGMENTS = ["spotanim.zebak_ranged_fragment01", "spotanim.zebak_ranged_fragment02", "spotanim.zebak_ranged_fragment03", "spotanim.zebak_ranged_fragment04"];
const AKKHA_SHOTS_PER_STYLE = 3;
const AKKHA_FIRE_DELAY = 2;
const AKKHA_MAX = 20;
const AKKHA_MIN_FLIGHT = 30;
const AKKHA_RANGED_STEP = 6;
const AKKHA_MAGIC_STEP = 10;
const KEPHRI_DROP_DELAY = 3;
const KEPHRI_BLAST_DELAY = 3;
const KEPHRI_DAMAGE = 20;
const KEPHRI_SPREAD = 2;
const KEPHRI_EXPLOSIONS = ["spotanim.vfx_scarab_explosion01", "spotanim.vfx_scarab_explosion02", "spotanim.vfx_scarab_explosion03", "spotanim.vfx_scarab_explosion04"];

const HEAL_PERCENT = 20;
const ENRAGE_LOOP_START = 2;
const ENRAGE_LOOP_STEP = 2;
const ENRAGE_GLOW_STEP = 3;
const AMASCUT_PULL_START = 11;
const ROW_WARNING = 2;
const AMASCUT_TRANSFORM = 9;
const LIGHTNING_START = 5;
const LIGHTNING_CYCLE = 6;
const LIGHTNING_BATCHES = 3;
const LIGHTNING_DELAY = 3;
const LIGHTNING_ROLL = { min: 7, max: 11 };
/** A bolt that lands this soon after one hit the player passes through them. */
const LIGHTNING_GRACE = 2;
/** After this many zones struck, or passed over, in a row the next goes the other way. */
const ZONE_STREAK = 3;
const COLLAPSE_START = 6;
const COLLAPSE_RATE = 18;
const INSANITY_COLLAPSE_RATE = 12;
export const BATCHES_PER_ROW = 4;
const PUSH_RADIUS = 2;
const SOUND_RANGE = 15;
const ROW_SOUND_RANGE = 9;
const ROW_LAST_WIND = 10;
const ROW_SWOOSHES = [
    "synth.toa_wardens_enraged_tile_swoosh_01",
    "synth.toa_wardens_enraged_tile_swoosh_02",
    "synth.toa_wardens_enraged_tile_swoosh_03",
    "synth.toa_wardens_enraged_tile_swoosh_04",
];
export const CRYSTAL_DELAY = 13;

/** West and east end of each floor row, by z. */
export const FLOOR_ROWS: Record<number, readonly [number, number]> = {
    37: [28, 36],
    38: [27, 37],
    39: [26, 38],
    40: [25, 39],
    41: [24, 40],
    42: [23, 41],
    43: [22, 42],
    44: [22, 42],
    45: [22, 42],
};
const MIDDLE_X = 32;

/** The 3x3 zones the lightning goes through, by south-west tile, in the game's order. */
export const LIGHTNING_ZONES: readonly Tile[] = (
    [
        [43, 22, 40],
        [41, 22, 40],
        [39, 24, 38],
        [37, 26, 36],
        [36, 28, 34],
    ] as const
).flatMap(([z, from, to]) => Array.from({ length: (to - from) / 2 + 1 }, (_, i) => tile(from + 2 * i, z)));
/** Corners on the floor's sloping edges that the zone they are in leaves out. */
const ZONE_GAPS = new Set([tile(22, 43), tile(42, 43), tile(24, 41), tile(40, 41), tile(26, 39), tile(38, 39)].map(tileKey));
const SLOPE_ROWS = [41, 39, 37];

const onFloor = (t: Tile) => {
    const row = FLOOR_ROWS[t.z];
    return !!row && t.x >= row[0] && t.x <= row[1];
};

/** The floor tiles of one lightning zone. */
export function zoneTiles(zone: Tile): Tile[] {
    const slopes = SLOPE_ROWS.includes(zone.z);
    const out: Tile[] = [];
    for (let dx = 0; dx < 3; dx++)
        for (let dz = 0; dz < 3; dz++) {
            const t = translate(zone, dx, dz);
            if (onFloor(t) && !(slopes && dz === 2 && ZONE_GAPS.has(tileKey(t)))) out.push(t);
        }
    return out;
}

/**
 * Which zones one shadow tick strikes: each with a chance of cycle / (cycle + 1), where the cycle is how many rows
 * have had their turn to fall, but never more than three struck or passed over in a row.
 */
export function struckZones(cycle: number, random: () => number): Tile[] {
    const chance = cycle / (cycle + 1);
    const out: Tile[] = [];
    let hits = 0;
    let misses = 0;
    for (const zone of LIGHTNING_ZONES) {
        const struck = hits >= ZONE_STREAK ? false : misses >= ZONE_STREAK ? true : random() < chance;
        hits = struck ? hits + 1 : 0;
        misses = struck ? 0 : misses + 1;
        if (struck) out.push(zone);
    }
    return out;
}

/** Order in which one row's tiles go over four ticks: the middle first, then outward, never two neighbours at once. */
export function rowFallTicks(z: number, random: () => number): Map<number, number> {
    const [west, east] = FLOOR_ROWS[z];
    const out = new Map<number, number>([[MIDDLE_X, 0]]);
    for (const step of [-1, 1]) {
        let last = Math.floor(random() * BATCHES_PER_ROW);
        for (let x = MIDDLE_X + step; x >= west && x <= east; x += step) {
            out.set(x, last);
            const others = [0, 1, 2, 3].filter((t) => t !== last && t !== last - 1);
            const roll = random();
            if (last === 0) last = others[Math.floor(roll * others.length)];
            else last = roll < 2 / 3 ? last - 1 : others[Math.floor((roll - 2 / 3) * 3 * others.length)];
        }
    }
    return out;
}

export const FINAL_TEXT = {
    busy: "You can't attack the warden right now.",
    pushedCore: "You are pushed off the core.",
    pushedOff: "You are pushed off.",
};

export interface Siphon {
    readonly npc: SimNpc;
    hits: number;
    reversed: boolean;
}

export interface Phantom {
    readonly kind: PhantomKind;
    readonly npc: SimNpc;
    cooldown: number;
    ranged: boolean;
    shots: number;
}

export interface FinalHooks {
    /** A Zebak phantom fragment lands now: accuracy-rolled up to [max]; the right prayer blocks it. */
    zebakMissile(style: "ranged" | "magic", max: number): void;
    /** The player is shoved off a tile: plays the knock-back pose. */
    knock(): void;
    /** Damage the warden took from outside the player's hits (reversed siphons), for a hitsplat. */
    splat(damage: number): void;
}

interface Timed {
    at: number;
    run: () => void;
}

/** Slam graphic and damage timing: lead scales with the slam interval, capped inside it. */
export function slamDelay(t: Tile, speed: number, centre: boolean): number {
    let delay = speed * LEAD_PER_TICK + STEP_DELAY * chebyshev(t, SLAM_ORIGIN);
    if (centre) delay -= CENTRE_REDUCTION;
    return Math.min(delay, speed * CYCLES_PER_TICK - 1);
}

export function slamRate(invocation: (key: string) => boolean): number {
    if (invocation("insanity")) return INSANITY_RATE;
    if (invocation("overclocked_2")) return OVERCLOCKED_2_RATE;
    if (invocation("overclocked")) return OVERCLOCKED_RATE;
    return SLAM_RATE;
}

export class WardensFinalFight {
    ticks = 0;
    dead = false;
    readonly warden: SimNpc;
    readonly amascut: SimNpc;
    form: string;
    amascutForm = "npc.toa_amascut_p3";
    readonly siphons: Siphon[] = [];
    readonly phantoms: Phantom[] = [];
    /** Broken floor tiles from the enrage collapse; they block walking. */
    readonly broken: { tile: Tile; loc: string; rotation: number }[] = [];
    readonly brokenKeys = new Set<string>();
    crystal: SimLoc | null = null;
    siphonsLaunched = 0;
    siphonsActive = false;
    siphonDue = false;
    enraged = false;
    private cursor = 0;
    private nextSlam = FIRST_SLAM;
    private slamsHeld = false;
    private pending = false;
    private succeeded = false;
    private unreversed = 0;
    private token = 0;
    private batches = 0;
    private occupied = new Set<string>();
    private phantomsEnraged = false;
    private enragedAt = 0;
    private lastBolt = -Infinity;
    private timed: Timed[] = [];

    constructor(
        private readonly fx: Fx,
        readonly scaling: ToaScaling,
        private readonly invocation: (key: string) => boolean,
        private readonly player: SimPlayer,
        readonly god: God,
        private readonly hooks: FinalHooks,
    ) {
        this.form = `npc.toa_warden_${god}_phase3`;
        this.warden = new SimNpc(this.form, WARDEN_TILE, scaling.hitpoints(P3_HP, false));
        this.amascut = new SimNpc("npc.toa_amascut_p3", AMASCUT_TILE, 1);
    }

    get rate(): number {
        return slamRate(this.invocation);
    }

    get fastSlams(): boolean {
        return this.rate <= FAST_SLAM_RATE;
    }

    get insanity(): boolean {
        return this.invocation("insanity");
    }

    get canAttack(): boolean {
        return !this.dead && !this.siphonsActive;
    }

    get next(): Slam {
        return SLAM_ORDER[this.cursor];
    }

    /** The highest floor row left: the collapse eats one row per four batches from the back. */
    get floorMaxZ(): number {
        return FLOOR_MAX.z - Math.floor(this.batches / BATCHES_PER_ROW);
    }

    isOpenFloor(t: Tile): boolean {
        return onFloor(t) && !this.brokenKeys.has(tileKey(t));
    }

    tick() {
        this.ticks++;
        this.runTimed();
        if (this.dead) return;
        if (this.warden.hp > 0) this.tickPhantoms();
        this.checkEnrage();
        if (!this.siphonDue && !this.siphonsActive) {
            const threshold = this.siphonThreshold();
            if (threshold !== null && this.warden.hp <= threshold) this.siphonDue = true;
        }
        if (this.enraged || this.siphonsActive || this.slamsHeld || this.ticks < this.nextSlam) return;
        this.nextSlam = this.ticks + this.rate;
        if (this.siphonDue) this.launchSiphons();
        else this.slam(this.next);
    }

    private after(delay: number, run: () => void) {
        this.timed.push({ at: this.ticks + delay, run });
    }

    private runTimed() {
        // What runs now may set off more for this same tick.
        for (;;) {
            const due = this.timed.filter((t) => t.at <= this.ticks);
            if (due.length === 0) return;
            this.timed = this.timed.filter((t) => t.at > this.ticks);
            for (const t of due) t.run();
        }
    }

    private hazard(base: number, spread: number): number {
        return this.fx.roll(this.scaling.hazard(base, spread));
    }

    /** A roll the raid level then scales, as Lightning and Ba-Ba's rocks do it. */
    private scaledRoll(range: { min: number; max: number }): number {
        return Math.floor(this.fx.roll(range) * this.scaling.hazardFactor);
    }

    private siphonThreshold(): number | null {
        const fraction = SIPHON_THRESHOLDS[this.siphonsLaunched];
        return fraction === undefined ? null : Math.floor(this.warden.maxHp * fraction);
    }

    private enrageThreshold(): number {
        return Math.floor(this.warden.maxHp * ENRAGE_FRACTION);
    }

    /** The player's hit on the warden: nothing while it siphons; it can't drop past its next threshold. */
    hitWarden(rolled: number): number {
        if (!this.canAttack) return 0;
        let dealt = Math.min(rolled, this.warden.hp);
        if (!this.enraged) {
            const floor = Math.max(this.siphonThreshold() ?? this.enrageThreshold(), 1);
            dealt = Math.min(dealt, Math.max(this.warden.hp - floor, 0));
        }
        this.warden.hp -= dealt;
        this.checkEnrage();
        if (this.warden.hp <= 0) this.die();
        return dealt;
    }

    // ---- slams

    slam(slam: Slam) {
        this.cursor = (SLAM_ORDER.indexOf(slam) + 1) % SLAM_ORDER.length;
        this.fx.anim(this.warden, SLAM_SEQS[slam][this.fastSlams ? 1 : 0]);
        const { tiles, variants } = SLAMS[slam];
        const byTick = new Map<number, Tile[]>();
        tiles.forEach((t, i) => {
            const delay = slamDelay(t, this.rate, slam === "both");
            this.fx.spot(SLAM_SPOTS[variants[i]], t, 0, delay);
            const tick = Math.ceil(delay / CYCLES_PER_TICK);
            byTick.set(tick, [...(byTick.get(tick) ?? []), t]);
        });
        for (const [tick, set] of byTick) this.after(tick, () => this.strikeTiles(set, SLAM_DAMAGE, SLAM_SPREAD, "Slam"));
    }

    private strikeTiles(tiles: readonly Tile[], base: number, spread: number, source: string) {
        if (tiles.some((t) => sameTile(t, this.player.tile))) this.fx.hazard(this.player, this.hazard(base, spread), 0, source);
    }

    /** The detonation when siphons aren't all reversed: a wave over the whole floor from the middle. */
    private floorBurst(damage: number) {
        const byTick = new Map<number, Tile[]>();
        for (let x = FLOOR_MIN.x; x <= FLOOR_MAX.x; x++) {
            for (let z = FLOOR_MIN.z; z <= FLOOR_MAX.z; z++) {
                const t = tile(x, z);
                const delay = BURST_BASE_DELAY + STEP_DELAY * chebyshev(t, SLAM_ORIGIN);
                this.fx.spot(this.fx.random.pick(SLAM_SPOTS), t, 0, delay);
                const tick = Math.ceil(delay / CYCLES_PER_TICK);
                byTick.set(tick, [...(byTick.get(tick) ?? []), t]);
            }
        }
        for (const [tick, set] of byTick) this.after(tick, () => this.strikeTiles(set, damage, 0, "Siphon blast"));
    }

    // ---- siphons

    private launchSiphons() {
        this.siphonDue = false;
        const gen = ++this.token;
        this.siphonsActive = true;
        this.pending = true;
        this.succeeded = false;
        const tiles = SIPHONS.solo[this.siphonsLaunched];
        this.siphonsLaunched++;
        const set = this.siphonsLaunched;
        this.unreversed = tiles.length;
        this.fx.anim(this.warden, "seq.npc_wardens_charge01");
        this.form = `npc.toa_warden_${this.god}_phase3_charging`;
        const live = (run: () => void) => () => {
            if (gen === this.token && this.pending) run();
        };
        this.after(
            INCOMING_DELAY,
            live(() => {
                for (const t of tiles) {
                    this.fx.spot("spotanim.gargboss_debris_shadow_120", t);
                    this.fx.projectile(SIPHON_SOURCE, t, "spotanim.fx_wardens_bomb03", 4, { start: 350, end: 80, delay: 30, angle: 40, progress: 64 });
                }
            }),
        );
        this.after(SIPHON_SPAWN, live(() => this.spawnSiphons(tiles)));
        const window = WINDOW_BASE + (this.insanity ? INSANITY_WINDOW_STEP : WINDOW_STEP) * tiles.length;
        this.after(SIPHON_SPAWN + window, live(() => this.resolve(false)));
        this.after(BEAM_FIRST, live(() => this.beams(gen)));
        this.after(PHANTOM_DELAY, () => this.summon(set));
    }

    private spawnSiphons(tiles: readonly Tile[]) {
        for (const t of tiles) {
            this.siphons.push({ npc: new SimNpc("npc.wardens_p3_orb_blue", t, 1), hits: 0, reversed: false });
            if (sameTile(this.player.tile, t)) {
                this.fx.teleport(this.player, translate(t, 0, -PUSH_DISTANCE));
                this.fx.message(FINAL_TEXT.pushedCore);
            }
        }
    }

    private beams(gen: number) {
        for (const s of this.siphons) this.fx.projectile(BEAM_SOURCE, s.npc.tile, "spotanim.fx_wardens_charging01", 3, { start: 400, end: 20, angle: 12, progress: 70 });
        this.after(BEAM_STEP, () => gen === this.token && this.pending && this.beams(gen));
    }

    /** The player's hit on a siphon: only melee turns it, one hit solo. */
    hitSiphon(siphon: Siphon, style: "melee" | "ranged" | "magic"): number {
        if (!this.pending || siphon.reversed || style !== "melee" || !this.siphons.includes(siphon)) return 0;
        siphon.hits++;
        siphon.reversed = true;
        if (--this.unreversed === 0) this.resolve(true);
        return 1;
    }

    private resolve(success: boolean) {
        if (!this.pending) return;
        this.pending = false;
        this.succeeded = success;
        this.token++;
        if (success) {
            for (const s of this.siphons) this.fx.projectile(s.npc.tile, SIPHON_SOURCE, "spotanim.fx_wardens_bomb03", 2, { start: 80, end: 350, angle: 40, progress: 64 });
        } else {
            this.fx.anim(this.warden, "seq.npc_wardens_release01");
            this.floorBurst(this.unreversed * FAIL_DAMAGE * (this.insanity ? INSANITY_FAIL_FACTOR : 1));
        }
        this.siphons.length = 0;
        this.after(RESOLVE_DELAY, () => {
            this.fx.anim(this.warden, "seq.npc_wardens_stagger01");
            this.finishSiphons();
            this.slamsHeld = true;
            this.after(RESUME_DELAY, () => {
                this.slamsHeld = false;
                this.nextSlam = this.ticks;
            });
        });
    }

    private finishSiphons() {
        this.siphonsActive = false;
        this.form = `npc.toa_warden_${this.god}_phase3`;
        if (!this.insanity) this.cursor = 0;
        if (!this.succeeded || this.warden.hp <= 0) return;
        this.after(REFLECT_DELAY, () => {
            if (this.dead) return;
            const damage = REFLECT_BASE + Math.trunc(((this.warden.maxHp - P3_HP) * REFLECT_SLOPE_NUM) / REFLECT_SLOPE_DEN);
            const floor = this.enraged ? 0 : Math.max(this.siphonThreshold() ?? this.enrageThreshold(), 1);
            const dealt = Math.max(0, Math.min(damage, this.warden.hp - floor));
            this.warden.hp -= dealt;
            this.hooks.splat(dealt);
            this.checkEnrage();
        });
    }

    // ---- phantoms

    /** Which phantom a siphon set brings: Zebak or Akkha with the second, Ba-Ba or Kephri with the third. */
    kindFor(set: number): PhantomKind | null {
        if (set === 2) return this.god === "tumeken" ? "zebak" : "akkha";
        if (set === 3) return this.god === "tumeken" ? "baba" : "kephri";
        return null;
    }

    private summon(set: number) {
        const kind = this.kindFor(set);
        if (!kind || this.phantoms.some((p) => p.kind === kind)) return;
        const at = kind === "zebak" || kind === "akkha" ? PHANTOM_TILES.right : PHANTOM_TILES.left;
        this.phantoms.push({ kind, npc: new SimNpc(PHANTOM_NPC[kind], at, 1), cooldown: PHANTOM_FIRST, ranged: kind !== "zebak" || this.fx.random.bool(), shots: 0 });
    }

    private phantomRate(kind: PhantomKind): number {
        if (this.insanity) return PHANTOM_FAST[kind][this.phantomsEnraged ? 1 : 0];
        return this.phantomsEnraged ? PHANTOM_ENRAGED : PHANTOM_RATE;
    }

    private tickPhantoms() {
        for (const p of this.phantoms) {
            if (--p.cooldown > 0) continue;
            p.cooldown = this.phantomRate(p.kind);
            if (p.kind === "zebak") this.zebak(p);
            else if (p.kind === "akkha") this.akkha(p);
            else if (p.kind === "baba") this.baba(p);
            else this.kephri(p);
        }
    }

    private zebak(p: Phantom) {
        if (p.shots > 0 && this.fx.random.nextInt(100) < ZEBAK_SWITCH[Math.min(p.shots, ZEBAK_SWITCH.length) - 1]) {
            p.ranged = !p.ranged;
            p.shots = 0;
        }
        p.shots++;
        const ranged = p.ranged;
        this.fx.sound(ranged ? "synth.toa_zebak_whoosh_projectile_02" : "synth.toa_zebak_red_projectile_04");
        this.fx.sound(ranged ? "synth.toa_zebak_redirected_projectile_02" : "synth.toa_zebak_redirected_jug_break_01", undefined, undefined, 120);
        this.after(1, () => {
            for (const roar of ["synth.toa_zebak_ranged_enranged_gulp_02", "synth.toa_zebak_ranged_enranged_roar_01", "synth.toa_zebak_neutral_projectile_02"]) this.fx.sound(roar, p.npc, SOUND_RANGE);
        });
        this.fx.anim(p.npc, "seq.npc_zebak01_attack_ranged_enraged");
        this.fx.projectile(ZEBAK_SOURCE, ZEBAK_APEX, ranged ? "spotanim.zebak_range_projanim_initial" : "spotanim.zebak_mage_projanim_initial", ZEBAK_SPLIT_DELAY, { start: 200, end: 500, delay: 30, angle: 20 });
        this.after(ZEBAK_SPLIT_DELAY, () => {
            this.fx.spot(ranged ? "spotanim.zebak_ranged_split" : "spotanim.zebak_mage_split", ZEBAK_SPLIT, 535);
            this.fx.projectile(ZEBAK_APEX, this.player, ranged ? this.fx.random.pick(ZEBAK_FRAGMENTS) : "spotanim.zebak_mage_projanim_split", 3, { start: 500, end: 90, angle: 127 });
            this.fx.sound("synth.toa_zebak_projectile_impact_01", undefined, undefined, 90);
            this.after(ZEBAK_HIT_DELAY, () => {
                this.fx.spot(ranged ? "spotanim.darkbow_smoke_arrow_impact" : "spotanim.fireblast_impact", this.player);
                this.hooks.zebakMissile(ranged ? "ranged" : "magic", this.scaling.maxHit(ZEBAK_MAX, false));
            });
        });
    }

    private akkha(p: Phantom) {
        if (this.invocation("stay_vigilant")) {
            p.ranged = this.fx.random.bool();
        } else if (p.shots >= AKKHA_SHOTS_PER_STYLE) {
            p.ranged = !p.ranged;
            p.shots = 0;
            this.fx.anim(p.npc, "seq.npc_akkha_attack_magic_02_spear");
            return;
        }
        p.shots++;
        const ranged = p.ranged;
        this.fx.anim(p.npc, ranged ? "seq.npc_akkha_attack_ranged_spear" : "seq.npc_akkha_attack_magic_spear");
        this.after(AKKHA_FIRE_DELAY, () => {
            const flight = Math.max(AKKHA_MIN_FLIGHT, chebyshev(AKKHA_SOURCE, this.player.tile) * (ranged ? AKKHA_RANGED_STEP : AKKHA_MAGIC_STEP));
            const ticks = Math.ceil(flight / CYCLES_PER_TICK);
            this.fx.projectile(AKKHA_SOURCE, this.player, ranged ? "spotanim.akkha_ranged_travel" : "spotanim.akkha_magic_travel", ticks, { start: 404, end: 138 });
            const damage = this.fx.roll({ min: 0, max: this.scaling.maxHit(AKKHA_MAX, false) });
            this.after(ticks, () => {
                const dealt = this.player.protects(ranged ? "missiles" : "magic") ? this.scaling.prayed(damage) : damage;
                if (dealt > 0) this.fx.hazard(this.player, dealt, 0, "Akkha's phantom", ranged ? "missiles" : "magic");
            });
        });
    }

    private baba(p: Phantom) {
        this.fx.anim(p.npc, "seq.npc_baba_attack_melee");
        const marked = this.player.tile;
        this.fx.spot(this.insanity ? "spotanim.toa_baba_rock_fall_faster" : "spotanim.toa_baba_rock_fall", marked, 0, 20);
        this.fx.sound("synth.toa_baba_circular_rocks_falling_01");
        this.fx.sound("synth.toa_baba_circular_rocks_impact_01", undefined, undefined, this.insanity ? 90 : 150);
        this.after(1, () => {
            for (const roar of ["synth.toa_baba_attack_melee_roar_01", "synth.toa_baba_attack_melee_movement_01", "synth.toa_baba_attack_melee_high_pitched_tone_01"]) this.fx.sound(roar, p.npc, SOUND_RANGE);
        });
        this.after(this.insanity ? BABA_FAST_FALL_TICKS : BABA_FALL_TICKS, () => {
            if (sameTile(marked, this.player.tile)) this.fx.hazard(this.player, this.scaledRoll(BABA_ROLL), 0, "Ba-Ba's falling rock");
        });
    }

    private kephri(p: Phantom) {
        this.fx.anim(p.npc, "seq.npc_kephri_attack_magic_radial");
        this.fx.projectile(KEPHRI_SOURCE, KEPHRI_APEX, "spotanim.vorkath_area_travel", KEPHRI_DROP_DELAY, { start: 700, end: 1000, delay: 39, angle: 50 });
        const aimed = this.player.tile;
        const blast: Tile[] = [];
        if (this.invocation("aerial_assault")) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) blast.push(translate(aimed, dx, dz));
        else blast.push(aimed);
        const explosion = this.fx.random.pick(KEPHRI_EXPLOSIONS);
        this.after(KEPHRI_DROP_DELAY, () => {
            this.fx.projectile(KEPHRI_APEX, aimed, "spotanim.vorkath_area_travel_small", KEPHRI_BLAST_DELAY, { start: 1000, end: 38, angle: 115 });
            for (const t of blast) this.fx.spot("spotanim.gargboss_debris_shadow_90", t);
        });
        this.after(KEPHRI_DROP_DELAY + KEPHRI_BLAST_DELAY, () => {
            for (const t of blast) this.fx.spot(explosion, t);
            this.strikeTiles(blast, KEPHRI_DAMAGE, KEPHRI_SPREAD, "Kephri's bomb");
        });
    }

    // ---- enrage

    private checkEnrage() {
        if (this.enraged || this.siphonsActive || this.warden.hp <= 0) return;
        if (this.siphonsLaunched < SIPHON_THRESHOLDS.length || this.warden.hp > this.enrageThreshold()) return;
        this.enrage();
    }

    private enrage() {
        this.enraged = true;
        this.enragedAt = this.ticks;
        const heal = Math.floor((this.warden.maxHp * HEAL_PERCENT) / 100);
        this.warden.heal(heal);
        this.fx.anim(this.warden, "seq.npc_wardens_enraging01");
        this.fx.anim(this.amascut, "seq.npc_amascut_giant01_enrage01");
        this.phantomsEnraged = true;
        this.fx.sound("synth.selfheal", this.warden, SOUND_RANGE);
        this.after(1, () => this.fx.sound("synth.toa_wardens_enranging_charge_01", this.warden, SOUND_RANGE));
        this.after(2, () => this.fx.sound("synth.toa_wardens_enranging_power_up_01", this.warden, SOUND_RANGE));
        this.fx.spot("spotanim.spotanim_amascut01_sucking01_enraged01", this.amascutCentre);
        this.loop(ENRAGE_LOOP_START, ENRAGE_LOOP_STEP, () => this.fx.anim(this.warden, "seq.npc_wardens_enraged01"));
        this.loop(0, ENRAGE_GLOW_STEP, () => this.fx.spot("spotanim.spotanim_wardens01_idle05", this.wardenCentre));
        this.loop(AMASCUT_PULL_START, ENRAGE_LOOP_STEP, () => this.fx.spot("spotanim.spotanim_amascut01_sucking01", this.amascutCentre));
        this.after(AMASCUT_TRANSFORM, () => (this.amascutForm = "npc.toa_amascut_p3_enrage"));
        this.after(LIGHTNING_START, () => this.lightningCycle());
        this.after(COLLAPSE_START, () => this.collapseRow(0));
    }

    private get wardenCentre(): Tile {
        return translate(WARDEN_TILE, 2, 2);
    }

    private get amascutCentre(): Tile {
        return translate(AMASCUT_TILE, 4, 4);
    }

    private loop(delay: number, step: number, run: () => void) {
        this.after(delay, () => {
            if (this.dead) return;
            run();
            this.loop(step, step, run);
        });
    }

    private lightningCycle() {
        if (this.dead) return;
        this.occupied.clear();
        const cycle = Math.floor((this.ticks - (this.enragedAt + LIGHTNING_START)) / this.collapseRate);
        for (let step = 0; step < LIGHTNING_BATCHES; step++) this.after(step, () => this.lightning(cycle));
        this.after(LIGHTNING_CYCLE, () => this.lightningCycle());
    }

    private lightning(cycle: number) {
        if (this.dead) return;
        const struck: Tile[] = [];
        for (const zone of struckZones(cycle, () => this.fx.random.next())) {
            const standing = zoneTiles(zone).filter((t) => this.isOpenFloor(t));
            if (standing.length === 0) continue;
            const t = this.fx.random.pick(standing);
            if (this.occupied.has(tileKey(t))) continue;
            this.occupied.add(tileKey(t));
            struck.push(t);
            this.fx.spot("spotanim.gargboss_debris_shadow_90", t);
        }
        if (struck.length === 0) return;
        this.after(LIGHTNING_DELAY, () => {
            if (this.dead) return;
            for (const t of struck) this.fx.spot("spotanim.wardens_lightning", t);
            this.fx.sound("synth.toa_wardens_enrage_lightning_01");
            if (this.ticks - this.lastBolt <= LIGHTNING_GRACE || !struck.some((t) => sameTile(t, this.player.tile))) return;
            this.lastBolt = this.ticks;
            this.fx.hazard(this.player, this.scaledRoll(LIGHTNING_ROLL), 0, "Lightning");
        });
    }

    private get collapseRate(): number {
        return this.insanity ? INSANITY_COLLAPSE_RATE : COLLAPSE_RATE;
    }

    private collapseRow(row: number) {
        if (this.dead || row * BATCHES_PER_ROW >= COLLAPSE.length) return;
        const z = FLOOR_MAX.z - row;
        const pieces = COLLAPSE.slice(row * BATCHES_PER_ROW, (row + 1) * BATCHES_PER_ROW).flat();
        const falls = rowFallTicks(z, () => this.fx.random.next());
        this.rowSounds(z);
        for (let step = 0; step < BATCHES_PER_ROW; step++) {
            // The broken edge a fallen tile left turns to open void with the tile in front of it.
            this.after(step, () => !this.dead && this.applyBatch(z, pieces.filter((p) => (falls.get(p.tile.x) ?? 0) === step), row * BATCHES_PER_ROW + step));
        }
        if ((row + 1) * BATCHES_PER_ROW < COLLAPSE.length) this.after(this.collapseRate - ROW_WARNING, () => this.warnRow());
        this.after(this.collapseRate, () => this.collapseRow(row + 1));
    }

    private warnRow() {
        if (this.dead) return;
        this.fx.spot("spotanim.spotanim_amascut01_sucking01_flash01", this.amascutCentre);
        this.fx.sound("synth.contact_rumble_long");
        this.fx.sound("synth.toa_wardens_enraged_strong_wind1_01");
    }

    private rowSounds(z: number) {
        ROW_SWOOSHES.forEach((swoosh, i) => this.fx.sound(swoosh, tile(MIDDLE_X, z), ROW_SOUND_RANGE, i * CYCLES_PER_TICK));
        this.after(BATCHES_PER_ROW, () => !this.dead && this.fx.sound("synth.toa_wardens_enraged_strong_wind2_01"));
        if (!this.insanity) this.after(ROW_LAST_WIND, () => !this.dead && this.fx.sound("synth.toa_wardens_enraged_strong_wind3_01"));
    }

    private applyBatch(currentRow: number, pieces: readonly { tile: Tile; loc: string; rotation: number }[], index: number) {
        let pushed = false;
        for (const piece of pieces) {
            this.broken.push(piece);
            this.brokenKeys.add(tileKey(piece.tile));
            if (piece.tile.z === currentRow) this.fx.projectile(piece.tile, VOID, "spotanim.spotanim_wardens_tiles01", 3, { start: 0, end: 800, angle: 20 });
            if (sameTile(piece.tile, this.player.tile)) pushed = true;
        }
        this.batches = index + 1;
        if (pushed) this.pushOff(currentRow - 1);
    }

    private pushOff(z: number) {
        const from = this.player.tile;
        for (let r = 1; r <= PUSH_RADIUS; r++) {
            for (let dx = -r; dx <= r; dx++) {
                const t = tile(from.x + dx, z);
                if (!this.isOpenFloor(t)) continue;
                this.fx.teleport(this.player, t);
                this.fx.message(FINAL_TEXT.pushedOff);
                this.hooks.knock();
                return;
            }
        }
    }

    private die() {
        this.dead = true;
        this.siphons.length = 0;
        this.fx.anim(this.warden, "seq.npc_wardens_death01");
        this.after(CRYSTAL_DELAY, () => (this.crystal = this.fx.addLoc("loc.toa_teleport_crystal_continue_wardens", CRYSTAL_TILE)));
    }
}
