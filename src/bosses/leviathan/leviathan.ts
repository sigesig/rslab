import { Protection, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx, SimLoc } from "../../core/fx.js";
import { Range, range } from "../../core/rng.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";
import { BEAM_TILES, LIGHTNING_ORB_TILES, PLATFORM, sectionsApart } from "./platform.js";

/**
 * The Leviathan, the Scar's sea creature: a 7x7 boss in a pool that fires volleys of orbs which
 * speed up volley by volley, roars rocks down after each one, takes a shadow spell to stun, then
 * answers a hit on its weak spot with Lightning Barrage or Smoke Blast, and enrages at a fifth of
 * its hitpoints round an abyssal pathfinder. Checked against the wiki (The Leviathan, The Leviathan/Strategies);
 * timings, rolls and tiles marked "recorded" are from the packet captures of both modes in Scim.GG's facts spec
 * (github.com/scimgg/scimgg, MIT). Tiles are region-local (region 8291, plane 0), x east and z north.
 */

export type LeviathanMode = "normal" | "awakened";
export type OrbStyle = "melee" | "ranged" | "magic";
export type Special = "lightning" | "smoke";
export type Phase = "submerged" | "fight" | "enraged" | "dead";

export interface ModeRules {
    readonly hitpoints: number;
    readonly levels: { attack: number; strength: number; defence: number; magic: number; ranged: number };
    readonly orbMax: Record<OrbStyle, number>;
    readonly biteMax: number;
    readonly smoke: Range;
    readonly stunTicks: number;
    /** The volley it opens with, an index into [VOLLEYS]. */
    readonly opening: number;
    /** Chance an attack is a bite while you stand beside the pool (recorded: 4 in 16 and 1 in 9; awakened 1 in 76 or rarer). */
    readonly biteChance: number;
    /** Ticks between orbs once enraged. */
    readonly enragedRate: number;
    /** Client cycles an enraged orb flies, and the ticks from the enrage's rocks to the first one. */
    readonly enragedTravel: number;
    readonly enragedFirst: number;
    /** Share of an enraged orb that goes through the right prayer outside the pathfinder's aura. */
    readonly pierce: number;
    /** Tiles round the pathfinder's 3x3 that its aura covers (5x5, awakened 7x7). */
    readonly auraBorder: number;
    /** Every rockfall drops five lasting boulders in a plus on the player, not one. */
    readonly plusBoulders: boolean;
    /** A tornado hunts the player from half hitpoints. */
    readonly tornado: boolean;
}

/** Wiki infobox (post-quest and awakened) and the Strategies page's awakened changes. */
export const MODES: Record<LeviathanMode, ModeRules> = {
    normal: {
        hitpoints: 900,
        levels: { attack: 300, strength: 360, defence: 250, magic: 160, ranged: 160 },
        orbMax: { melee: 50, ranged: 24, magic: 32 },
        biteMax: 50,
        smoke: range(0, 60),
        stunTicks: 15,
        opening: 0,
        biteChance: 1 / 8,
        enragedRate: 2,
        enragedTravel: 120,
        enragedFirst: 5,
        pierce: 0.25,
        auraBorder: 1,
        plusBoulders: false,
        tornado: false,
    },
    awakened: {
        hitpoints: 2700,
        levels: { attack: 525, strength: 630, defence: 287, magic: 280, ranged: 280 },
        orbMax: { melee: 86, ranged: 41, magic: 55 },
        biteMax: 86,
        smoke: range(0, 75),
        stunTicks: 8,
        opening: 1,
        biteChance: 1 / 100,
        enragedRate: 1,
        enragedTravel: 60,
        enragedFirst: 6,
        pierce: 0.5,
        auraBorder: 2,
        plusBoulders: true,
        tornado: true,
    },
};

export const PROTECTION: Record<OrbStyle, Protection> = { melee: "melee", ranged: "missiles", magic: "magic" };

export const SIZE = 7;
/** South-west tile of the Leviathan (world 2078, 6369). */
export const BOSS_SW = tile(30, 33);
export const CENTRE = translate(BOSS_SW, 3, 3);
/** Just inside the handholds the player climbs in by. */
export const PLAYER_START = tile(23, 32);
/** The platform round the pool that debris falls on (the server's rockfall area). */
export const ARENA = { minX: 23, maxX: 46, minZ: 25, maxZ: 48 } as const;
export const inArena = (t: Tile): boolean => t.x >= ARENA.minX && t.x <= ARENA.maxX && t.z >= ARENA.minZ && t.z <= ARENA.maxZ;

/** Jagex bearings: 0 south, 512 west, 1024 north, 1536 east. */
export const FULL_TURN = 2048;

export function bearing(from: Tile, to: Tile): number {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    if (dx === 0 && dz === 0) return 0;
    return normalise(Math.round((Math.atan2(-dx, -dz) / (2 * Math.PI)) * FULL_TURN));
}

export const normalise = (angle: number): number => ((angle % FULL_TURN) + FULL_TURN) % FULL_TURN;

/** Signed shortest turn from [b] to [a]. */
export function turnDelta(a: number, b: number): number {
    const d = normalise(a - b);
    return d > FULL_TURN / 2 ? d - FULL_TURN : d;
}

export function step(from: Tile, angle: number, distance: number): Tile {
    const theta = (angle * 2 * Math.PI) / FULL_TURN;
    return translate(from, Math.round(-Math.sin(theta) * distance), Math.round(-Math.cos(theta) * distance));
}

/** The closest coordinate of a [size] span starting at [a] to [b] (OSRS line of sight picks its ends this way). */
function nearest(a: number, b: number, size: number): number {
    if (a >= b) return a;
    if (a + size - 1 <= b) return a + size - 1;
    return b;
}

/**
 * OSRS line of sight from a [size] square at [from] to tile [to]: a fixed-point ray from the
 * square's nearest tile, blocked by any tile on the way that [blocks] (the destination included).
 */
export function lineOfSight(from: Tile, size: number, to: Tile, blocks: (t: Tile) => boolean): boolean {
    const sx = nearest(from.x, to.x, size);
    const sz = nearest(from.z, to.z, size);
    if (sx === to.x && sz === to.z) return true;
    const dx = to.x - sx;
    const dz = to.z - sz;
    const ax = Math.abs(dx);
    const az = Math.abs(dz);
    if (ax > az) {
        const inc = dx > 0 ? 1 : -1;
        let x = sx;
        let z = (sz << 16) + 0x8000;
        const slope = Math.trunc((dz * 65536) / ax);
        if (dz < 0) z -= 1;
        while (x !== to.x) {
            x += inc;
            const rz = z >> 16;
            if (blocks(tile(x, rz))) return false;
            z += slope;
            const nz = z >> 16;
            if (nz !== rz && blocks(tile(x, nz))) return false;
        }
    } else {
        const inc = dz > 0 ? 1 : -1;
        let z = sz;
        let x = (sx << 16) + 0x8000;
        const slope = Math.trunc((dx * 65536) / az);
        if (dx < 0) x -= 1;
        while (z !== to.z) {
            z += inc;
            const rx = x >> 16;
            if (blocks(tile(rx, z))) return false;
            x += slope;
            const nx = x >> 16;
            if (nx !== rx && blocks(tile(nx, z))) return false;
        }
    }
    return true;
}

export interface VolleyStage {
    /** Ticks between orbs. */
    readonly interval: number;
    readonly shots: number;
    /** Melee orbs join ranged and magic ones. */
    readonly allStyles: boolean;
    /** Client cycles the orb flies once launched (30 a tick); it lands floor((30 + travel) / 30) ticks after. */
    readonly travel: number;
}

/** The seven volleys in order (wiki list; orb counts and flights recorded, the seventh's count copies the sixth's). */
export const VOLLEYS: readonly VolleyStage[] = [
    { interval: 3, shots: 6, allStyles: false, travel: 120 },
    { interval: 2, shots: 8, allStyles: false, travel: 120 },
    { interval: 2, shots: 8, allStyles: true, travel: 90 },
    { interval: 1, shots: 12, allStyles: false, travel: 60 },
    { interval: 1, shots: 10, allStyles: true, travel: 60 },
    { interval: 1, shots: 10, allStyles: true, travel: 30 },
    { interval: 1, shots: 10, allStyles: true, travel: 20 },
];

const ORB_DELAY = 30;
/** The last volley's orb hits before its 50 recorded cycles are up: it is drawn arriving with the hit. */
const MIN_FLIGHT = 20;
export const orbTicks = (travel: number): number => Math.floor((ORB_DELAY + travel) / 30);

export const ORBS = {
    melee: {
        projectile: "spotanim.vfx_leviathan_01_projectile_melee_01",
        launch: "spotanim.vfx_leviathan_01_projectile_spotanim_melee_02",
        follow: "spotanim.vfx_leviathan_01_projectile_spotanim_melee_01",
        impact: "spotanim.vfx_leviathan_01_projectile_impact_melee_01",
    },
    ranged: {
        projectile: "spotanim.vfx_leviathan_01_projectile_ranged_01",
        launch: "spotanim.vfx_leviathan_01_projectile_spotanim_ranged_02",
        follow: "spotanim.vfx_leviathan_01_projectile_spotanim_ranged_01",
        impact: "spotanim.vfx_leviathan_01_projectile_impact_ranged_01",
    },
    magic: {
        projectile: "spotanim.vfx_leviathan_01_projectile_magic_01",
        launch: "spotanim.vfx_leviathan_01_projectile_spotanim_magic_02",
        follow: "spotanim.vfx_leviathan_01_projectile_spotanim_magic_01",
        impact: "spotanim.vfx_leviathan_01_projectile_impact_magic_01",
    },
} as const satisfies Record<OrbStyle, { projectile: string; launch: string; follow: string; impact: string }>;

export const SEQ = {
    rise: "seq.npc_leviathan_01_spawn",
    idle: "seq.npc_leviathan_01_idle_01",
    bite: ["seq.npc_leviathan_01_melee_01", "seq.npc_leviathan_01_melee_02"],
    orbStart: "seq.npc_leviathan_01_projectile_start_01",
    orbLoop: "seq.npc_leviathan_01_projectile_loop_01",
    orbSingle: "seq.npc_leviathan_01_projectile_single_01",
    orbEnd: "seq.npc_leviathan_01_projectile_end_01",
    stunIdle: "seq.npc_leviathan_01_stun_idle",
    roar: "seq.npc_leviathan_01_stun_01",
    beamStart: "seq.npc_leviathan_01_360_start",
    beamLoop: "seq.npc_leviathan_01_360_loop",
    beamEnd: "seq.npc_leviathan_01_360_end",
    spitStart: "seq.npc_leviathan_01_spit_start",
    spitLoop: "seq.npc_leviathan_01_spit_loop",
    explode: "seq.npc_leviathan_01_explosion_start",
    death: "seq.npc_leviathan_01_death",
} as const;

/** The server's launch sound per orb style (LeviathanFight.kt). */
const ORB_SOUNDS = {
    melee: "synth.dt2_levboss_melee_launch_sound_01",
    ranged: "synth.dt2_levboss_range_launch_sound_01",
    magic: "synth.dt2_levboss_magic_launch_sound_01",
} as const;

const RISE_DELAY = 3;
const FIRST_VOLLEY_DELAY = 4;
/** From a roar's rocks to the next volley; a tick more after a volley of an orb a tick, whose roar follows its throw's end. */
const RECOVERY = 5;
const BITE_TICKS = 4;

/** Debris: the wiki's "up to 25"; the roar's chip was 4 to 7 in all 449 recorded. */
const BOULDER_DAMAGE = range(0, 25);
const CHIP_DAMAGE = range(4, 7);
/**
 * The two ways a roar's loose rocks fall, as recorded in 683 roars: close round the pool, or spread out to the edges.
 * [counts] is how often each number of rocks from [least] up fell; [rings] how likely a tile that many steps from the
 * centre is to get one.
 */
const ROCK_PATTERNS = [
    { times: 356, least: 9, counts: [2, 8, 11, 26, 32, 38, 43, 46, 44, 34, 28, 19, 13, 5, 2, 3, 0, 1, 1], rings: [0, 0, 0, 0, 0.38, 0.138, 0.097, 0.064, 0.016] },
    { times: 327, least: 15, counts: [2, 1, 2, 14, 7, 17, 18, 22, 31, 33, 23, 31, 39, 22, 18, 21, 13, 4, 3, 4, 1, 1], rings: [0, 0, 0, 0, 0.055, 0.045, 0.082, 0.098, 0.121, 0.083, 0.038] },
] as const;
const BREAK_DELAYS = [20, 50, 80] as const;
const BREAK_SPOTS = ["spotanim.spotanim_brain_01_falling_break_01", "spotanim.spotanim_brain_01_falling_break_02"] as const;
export const STAY_SPOTS = [
    "spotanim.spotanim_brain_01_falling_stay_01",
    "spotanim.spotanim_brain_01_falling_stay_02",
    "spotanim.spotanim_brain_01_falling_stay_03",
    "spotanim.spotanim_brain_01_falling_stay_04",
] as const;
const STAY_DELAY = 50;
const BOULDER_LAND_BASE = 6;
const landingTicks = (delay: number) => BOULDER_LAND_BASE + Math.floor((delay - BREAK_DELAYS[0]) / 30);
const HINT_RADIUS = 1;
const RUBBLE_CLEAR_DELAY = 7;

/** Where the first roar's two extra lasting boulders land, a tile round these at most, tells which special comes first. */
export const HINTS: Record<Special, readonly Tile[]> = {
    lightning: [tile(25, 36), tile(41, 36)],
    smoke: [tile(33, 43), tile(34, 29)],
};

/** The wound is on the far side: three or four of the platform's eight sections round from where you stood at the stun. */
const WOUND_SECTIONS = 3;
/** A shadow spell takes hold 2 ticks after the cast at any distance (recorded). */
export const STUN_DELAY = 2;
/** An attack thrown up to a tick after the stun still finds the wound; it acts again the tick after that. */
const WOUND_LATE = 1;
/** The longest it holds still for a wound attack in flight. */
const WOUND_HOLD = 6;
const STUNNED_CAP = 10;
const WEAK_SPOT_RANGED_MIN = 0.65;
const SPECIAL_DAMAGE = 0.67;
const AURA_RANGED_MIN = 0.2;
/** A stun without a weak-spot hit still resets the volleys once a quarter of its hitpoints has gone since the last reset (wiki). */
const RESET_DAMAGE = 0.25;

/** Lightning Barrage, in ticks after the wound: it spins up, the beam shows for 35 ticks, then the next volley. */
const LIGHTNING_SPIN = 3;
const LIGHTNING_FIRST_BEAM = 7;
const LIGHTNING_BEAMS = 35;
const LIGHTNING_RECOVERY = 6;
/** The beam points one of 20 ways, 18 degrees apart and half a step off the compass points, turning a step a tick. */
const BEAM_STEP = 18;
const SPOKE_STEPS = 4;
/** All 24 recorded beam hits; the orbs "a similar amount" (wiki), 11 the one recorded. */
const BEAM_DAMAGE = range(18, 22);
const LIGHTNING_ORB_DAMAGE = range(0, 22);
/** How often a burst of 1, 2, 3... orbs was recorded. */
const BURST_COUNTS = [26, 49, 87, 98, 106, 89, 62, 52, 57, 37, 22, 13, 6, 5] as const;
const LIGHTNING_ORB_TICKS = [4, 5, 6] as const;

/** Smoke Blast: ten spits from the 4th tick after the wound, the blast 3 ticks after the last. */
const SMOKE_SPIT_START = 3;
const SMOKE_SPITS = 10;
const SMOKE_BLAST_DELAY = 3;
const SMOKE_RECOVERY = 8;
const DEBRIS_TICKS = 2;
export const EXPLOSION_SPOTS = [
    "spotanim.vfx_leviathan_explosion_03",
    "spotanim.vfx_leviathan_explosion_04",
    "spotanim.vfx_leviathan_explosion_05",
    "spotanim.vfx_leviathan_explosion_06",
    "spotanim.vfx_leviathan_explosion_07",
    "spotanim.vfx_leviathan_explosion_08",
    "spotanim.vfx_leviathan_explosion_01",
    "spotanim.vfx_leviathan_explosion_02",
] as const;
export const smokeDelay = (t: Tile): number => Math.max(0, (Math.abs(t.x - CENTRE.x) + Math.abs(t.z - CENTRE.z)) * 3 - 6);
export const smokeSpot = (t: Tile): string => EXPLOSION_SPOTS[Math.floor((bearing(CENTRE, t) + 128) / 256) % 8];

export const ENRAGE_FRACTION = 0.2;
/** Once enraged, rocks fall 8 ticks after its roar and then every 10. */
const ENRAGED_ROCKFALL_FIRST = 8;
const ENRAGED_ROCKFALL_EVERY = 10;
export const PATHFINDER_SIZE = 3;
/** The pathfinder's south-west tile at each corner, clockwise from the north-west (server). */
export const PATHFINDER_CORNERS: readonly Tile[] = [tile(26, 41), tile(38, 41), tile(38, 30), tile(26, 30)];
const PATHFINDER_SPAWN_DELAY = 3;
const PATHFINDER_WALK_DELAY = 3;
const PATHFINDER_PULSES = 4;
/** A lasting rock this close to a corner's middle sends the pathfinder to the next corner. */
const PATHFINDER_CLEARANCE = 2;

const TORNADO_FRACTION = 0.5;
/** Wiki: "around 40-50 damage". */
const TORNADO_DAMAGE = range(40, 50);
/** The tiles it was recorded rising on. */
export const TORNADO_SPAWNS: readonly Tile[] = [tile(34, 41), tile(42, 35), tile(36, 42), tile(28, 30), tile(30, 44), tile(36, 46), tile(25, 35), tile(34, 44)];
/** After a hit it stays on that tile, hidden in the graphic on the player, before it chases again. */
const TORNADO_PAUSE = 7;

export const MESSAGES = {
    stun: "Your spell stuns the Leviathan!",
    weakSpot: "You hit the Leviathan right in its weak spot!",
    lightning: "The Leviathan charges up a lightning attack...",
    smoke: "The Leviathan begins to spit out debris...",
    enrage: "The Leviathan focuses on you intensely...",
} as const;

export interface Rubble {
    readonly loc: SimLoc;
    /** 0-3: which of the four falling-rock models landed (they face different ways). */
    readonly angle: number;
}

export interface Pathfinder {
    readonly npc: SimNpc;
    corner: number;
    walking: boolean;
}

/** What held when a player's attack was thrown: its damage is judged by that, not by when it lands. */
export interface Shot {
    /** Thrown while it was stunned: capped at 10. */
    readonly stunned: boolean;
    /** Thrown at the wound from behind it. */
    readonly wound: boolean;
    /** Thrown during a special: a third less. */
    readonly special: boolean;
    /** Thrown from inside the pathfinder's aura. */
    readonly aura: boolean;
}

/** One step of the game's 8-way direction from [from] towards [to]: diagonal once the short side is over half the long one. */
export function directionTowards(from: Tile, to: Tile): { dx: number; dz: number } {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const ax = Math.abs(dx);
    const az = Math.abs(dz);
    const diagonal = ax === az || (ax > az ? 2 * az > ax || (2 * az === ax && dx * dz < 0) : 2 * ax > az || (2 * ax === az && dx * dz > 0));
    if (diagonal) return { dx: Math.sign(dx), dz: Math.sign(dz) };
    return ax > az ? { dx: Math.sign(dx), dz: 0 } : { dx: 0, dz: Math.sign(dz) };
}

/** Where its orbs and spits leave from: two tiles out of its middle towards the target. */
export function launchTile(to: Tile): Tile {
    const { dx, dz } = directionTowards(CENTRE, to);
    return translate(CENTRE, 2 * dx, 2 * dz);
}

const degreesTo = (t: Tile): number => ((Math.atan2(t.x - CENTRE.x, t.z - CENTRE.z) * 180) / Math.PI + 360) % 360;
const wrapDegrees = (d: number): number => ((d % 360) + 360) % 360;
/** Degrees clockwise from north as a Jagex bearing. */
const jagexAngle = (degrees: number): number => normalise(Math.round(1024 + (degrees * FULL_TURN) / 360));

/** The beam's first direction: the one at or anticlockwise of where it faces, less half a step (recorded). */
export const firstBeam = (facing: number): number => wrapDegrees(BEAM_STEP / 2 + Math.floor((facing - BEAM_STEP) / BEAM_STEP) * BEAM_STEP);

/** One tick's turn: a step towards [target], or none when that's under half a step away. */
export function turnBeam(beam: number, target: Tile): number {
    const towards = wrapDegrees(degreesTo(target) - beam + 180) - 180;
    return Math.abs(towards) < BEAM_STEP / 2 ? beam : wrapDegrees(beam + Math.sign(towards) * BEAM_STEP);
}

/** Every fourth direction throws a burst of orbs. */
export const onSpoke = (beam: number): boolean => Math.round((beam - BEAM_STEP / 2) / BEAM_STEP) % SPOKE_STEPS === 0;

/** Hooks the renderer answers: graphics on the boss and its tails, rolls through engine accuracy. */
export interface LeviathanHooks {
    /** A graphic that plays on the Leviathan itself (its lure lighting up, the beam). */
    bossSpot(spot: string): void;
    /** The tails round the arena flick: on a bite and on the roar of a weak-spot hit. */
    tailsFlinch(on: "bite" | "wound"): void;
    /** An attack's damage, 0..[max]: its orbs and bites never miss (recorded). */
    roll(style: OrbStyle, max: number): number;
    /** The stun took hold: the player's next attack comes at once. */
    stunLanded(): void;
}

const defaultHooks = (fx: Fx): LeviathanHooks => ({
    bossSpot: () => {},
    tailsFlinch: () => {},
    stunLanded: () => {},
    roll: (_style, max) => fx.roll(range(0, max)),
});

/** What hit the player and whether the wiki counts it against a perfect kill. */
export type DamageSource = "orb" | "bite" | "debris" | "chip" | "lightning" | "smoke" | "tornado";

type PlanKind = "pause" | "volley" | "stun" | "lightning" | "smoke" | "enrage";

/**
 * The attack under way, as plain data: [at] is where it goes on from, [n] its loop count. Kept as data rather than
 * a generator so a replay take-over can wind an attack back half way through.
 */
interface Plan {
    kind: PlanKind;
    at: number;
    n: number;
    /** pause, enrage: ticks to wait first. */
    ticks: number;
    /** volley: index into [VOLLEYS] it fires. */
    stage: number;
    /** enrage: it was throwing an orb a tick, so its roar waits for the throw to end. */
    trailing: boolean;
}

function newPlan(kind: PlanKind, fields: Partial<Plan> = {}): Plan {
    return { kind, at: 0, n: 0, ticks: 0, stage: 0, trailing: false, ...fields };
}

export class LeviathanFight {
    readonly rules: ModeRules;
    readonly boss: SimNpc;
    readonly hooks: LeviathanHooks;
    phase: Phase = "submerged";
    ticks = 0;
    /** Index into [VOLLEYS] of the next volley. */
    stage = 0;
    volleys = 0;
    private resets = 0;
    private damageSinceReset = 0;
    stunned = false;
    private stunTile: Tile = PLAYER_START;
    /** The last tick an attack from behind finds the wound. */
    private woundUntil = -1;
    /** It holds still until then for a wound attack in flight. */
    private woundHold = -1;
    /** The attack a stun cut short, picked up again if the wound isn't hit. */
    private paused: Plan | null = null;
    /** At a fifth of its hitpoints it roars on its next action. */
    private enrageDue = false;
    special: Special | null = null;
    nextSpecial: Special | null = null;
    /** Where the lightning beam points, in degrees clockwise from north; null before it shows. */
    beamDegrees: number | null = null;
    private spinDegrees = 0;
    private beamTarget: Tile = PLAYER_START;
    beaming = false;
    /** The latest bearing the Leviathan faces when it's not following the player (stun, beam). */
    faceAngle: number | null = null;
    readonly rubble = new Map<string, Rubble>();
    /** Tiles a rock is on its way to, with how many: no other rock is thrown there. */
    private readonly falling = new Map<string, number>();
    pathfinder: Pathfinder | null = null;
    tornado: SimNpc | null = null;
    /** Until then the tornado stays where it caught the player, hidden. */
    private tornadoStill = 0;
    private script: Plan | null = null;
    private wait = 0;
    private nextRockfall = 0;
    private nextEnragedOrb = 0;
    /** Tiles hit by the last beam sweep, for the renderer and tests. */
    beamTiles: Tile[] = [];
    /** Damage taken by source, for the practice panel and the perfect-kill check. */
    readonly taken: Record<DamageSource, number> = { orb: 0, bite: 0, debris: 0, chip: 0, lightning: 0, smoke: 0, tornado: 0 };
    orbsBlocked = 0;
    orbsLanded = 0;
    startedAt = 0;

    constructor(
        private readonly fx: Fx,
        readonly mode: LeviathanMode,
        /** Whether a tile is platform the player can stand on (not water, not wall); rubble is tracked here. */
        private readonly open: (t: Tile) => boolean,
        /** Whether a tile is the Leviathan's pool, which it bites from. */
        private readonly pool: (t: Tile) => boolean,
        private readonly player: SimPlayer,
        hooks: Partial<LeviathanHooks> = {},
    ) {
        this.rules = MODES[mode];
        this.boss = new SimNpc("npc.leviathan", BOSS_SW, this.rules.hitpoints);
        this.stage = this.rules.opening;
        this.hooks = { ...defaultHooks(fx), ...hooks };
    }

    get dead(): boolean {
        return this.phase === "dead";
    }

    get started(): boolean {
        return this.phase !== "submerged";
    }

    /** A perfect kill takes no avoidable damage (wiki: chip from the roar doesn't count). */
    get perfect(): boolean {
        return (Object.keys(this.taken) as DamageSource[]).every((k) => k === "chip" || this.taken[k] === 0);
    }

    free(t: Tile): boolean {
        return inArena(t) && this.open(t) && !this.rubble.has(tileKey(t));
    }

    /** Line of sight from the Leviathan to [t]: lasting rubble blocks it. */
    seen(t: Tile): boolean {
        return lineOfSight(BOSS_SW, SIZE, t, (at) => this.rubble.has(tileKey(at)));
    }

    /** Whether [t] is beside the pool (diagonals too), where it bites. */
    besidePool(t: Tile): boolean {
        if (this.pool(t)) return false;
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if ((dx || dz) && this.pool(translate(t, dx, dz))) return true;
        return false;
    }

    inAura(t: Tile = this.player.tile): boolean {
        const p = this.pathfinder;
        if (!p) return false;
        const b = this.rules.auraBorder;
        const sw = p.npc.tile;
        return t.x >= sw.x - b && t.x <= sw.x + PATHFINDER_SIZE - 1 + b && t.z >= sw.z - b && t.z <= sw.z + PATHFINDER_SIZE - 1 + b;
    }

    /** Whether [t] is behind the Leviathan as it was stunned, where its wound is. */
    behind(t: Tile = this.player.tile): boolean {
        return sectionsApart(t, this.stunTile) >= WOUND_SECTIONS;
    }

    get playerTile(): Tile {
        return this.player.tile;
    }

    get tornadoHidden(): boolean {
        return this.ticks < this.tornadoStill;
    }

    /** One game tick, after due hits have landed. */
    tick(): void {
        this.ticks++;
        if (this.dead) return;
        if (this.phase === "submerged") {
            if (this.ticks >= RISE_DELAY) this.rise();
            return;
        }
        this.tickPathfinder();
        this.tickTornado();
        if (this.ticks <= this.woundHold) return;
        if (this.script) {
            this.wait--;
            if (this.wait <= 0) this.advance();
        }
        if (this.script || this.dead) return;
        if (this.enrageDue) this.enrage(false);
        else if (this.phase === "enraged") this.enragedTurn();
        else this.run(newPlan("volley"));
    }

    private rise() {
        this.phase = "fight";
        this.startedAt = this.ticks;
        this.fx.anim(this.boss, SEQ.rise);
        this.run(newPlan("pause", { ticks: FIRST_VOLLEY_DELAY }));
    }

    private run(script: Plan) {
        this.script = script;
        this.wait = 0;
        this.advance();
    }

    private advance() {
        while (this.script && this.wait <= 0) {
            if (this.enrageDue) {
                this.enrage(false);
                return;
            }
            const script = this.script;
            const wait = this.step(script);
            if (this.script !== script) continue;
            if (wait === null) {
                this.script = null;
                return;
            }
            this.wait = wait;
        }
    }

    /** Runs [plan] on to its next wait and returns it, or null once it's over. */
    private step(plan: Plan): number | null {
        for (;;) {
            switch (plan.kind) {
                case "pause":
                    if (plan.at++ === 0) return plan.ticks;
                    return null;
                case "volley": {
                    const stage = VOLLEYS[plan.stage];
                    if (plan.at === 0) {
                        plan.stage = this.stage;
                        this.volleys++;
                        this.faceAngle = null;
                        plan.at = 1;
                        continue;
                    }
                    if (plan.at === 1) {
                        if (plan.n < stage.shots) {
                            if (this.bites()) return BITE_TICKS;
                            const styles: OrbStyle[] = stage.allStyles ? ["melee", "ranged", "magic"] : ["ranged", "magic"];
                            this.orb(this.fx.random.pick(styles), stage.travel, plan.n > 0 && stage.interval === 1);
                            plan.at = 2;
                            return 1;
                        }
                        this.roar(stage.interval === 1);
                        this.stage = Math.min(this.stage + 1, VOLLEYS.length - 1);
                        plan.at = 4;
                        return stage.interval === 1 ? RECOVERY + 1 : RECOVERY;
                    }
                    if (plan.at === 2 && stage.interval > 1) {
                        this.fx.anim(this.boss, SEQ.orbSingle);
                        plan.at = 3;
                        return stage.interval - 1;
                    }
                    if (plan.at === 2 || plan.at === 3) {
                        plan.n++;
                        plan.at = 1;
                        continue;
                    }
                    return null;
                }
                case "stun":
                    if (plan.at++ === 0) return this.rules.stunTicks;
                    if (plan.at === 2) {
                        this.stunned = false;
                        this.faceAngle = null;
                        if (this.damageSinceReset >= this.boss.maxHp * RESET_DAMAGE) {
                            this.resetVolleys();
                            this.paused = null;
                            return RECOVERY;
                        }
                        return WOUND_LATE + 1;
                    }
                    this.script = this.paused;
                    this.paused = null;
                    return null;
                case "lightning":
                    switch (plan.at) {
                        case 0:
                            this.fx.message(MESSAGES.lightning, "a53fff");
                            this.fx.sound("synth.dt2_levboss_lightning_start_01");
                            plan.at = 1;
                            return LIGHTNING_SPIN;
                        case 1:
                            this.spinDegrees = degreesTo(this.player.tile);
                            this.faceAngle = jagexAngle(this.spinDegrees);
                            this.beamDegrees = null;
                            this.fx.anim(this.boss, SEQ.beamStart);
                            plan.at = 2;
                            return LIGHTNING_FIRST_BEAM - LIGHTNING_SPIN - 1;
                        case 2:
                            this.beamTarget = this.player.tile;
                            plan.at = 3;
                            return 1;
                        case 3:
                            if (plan.n++ < LIGHTNING_BEAMS) {
                                this.beam();
                                return 1;
                            }
                            this.beaming = false;
                            this.beamTiles = [];
                            this.fx.anim(this.boss, SEQ.beamEnd);
                            plan.at = 4;
                            return 1;
                        case 4:
                            this.endSpecial();
                            plan.at = 5;
                            return LIGHTNING_RECOVERY - 1;
                    }
                    return null;
                case "smoke":
                    switch (plan.at) {
                        case 0:
                            this.fx.message(MESSAGES.smoke, "a53fff");
                            plan.at = 1;
                            return SMOKE_SPIT_START;
                        case 1:
                            this.fx.anim(this.boss, SEQ.spitStart);
                            plan.at = 2;
                            return 1;
                        case 2:
                            plan.n++;
                            this.spit();
                            if (plan.n < SMOKE_SPITS) {
                                this.fx.anim(this.boss, SEQ.spitLoop);
                                return 1;
                            }
                            this.fx.anim(this.boss, SEQ.explode);
                            this.hooks.bossSpot("spotanim.spotanim_leviathan_explode");
                            plan.at = 3;
                            return SMOKE_BLAST_DELAY;
                        case 3:
                            this.fx.anim(this.boss, SEQ.beamEnd);
                            this.hooks.bossSpot("spotanim.spotanim_leviathan_explode_02");
                            this.smokeWave();
                            plan.at = 4;
                            return 1;
                        case 4:
                            this.endSpecial();
                            plan.at = 5;
                            return SMOKE_RECOVERY - 1;
                    }
                    return null;
                case "enrage":
                    if (plan.at++ === 0 && plan.ticks > 0) return plan.ticks;
                    this.roar(plan.trailing);
                    this.summonPathfinder();
                    this.nextRockfall = this.ticks + ENRAGED_ROCKFALL_FIRST;
                    this.nextEnragedOrb = this.ticks + this.rules.enragedFirst;
                    return null;
            }
        }
    }

    private endSpecial() {
        this.special = null;
        this.beaming = false;
        this.faceAngle = null;
        this.beamDegrees = null;
        this.beamTiles = [];
    }

    private interrupt() {
        this.script = null;
        this.wait = 0;
    }

    /** Beside the pool an attack now and then is a bite instead; it doesn't count as one of the volley's orbs. */
    private bites(): boolean {
        if (!this.besidePool(this.player.tile) || this.fx.random.next() >= this.rules.biteChance) return false;
        this.fx.anim(this.boss, this.fx.random.pick(SEQ.bite));
        this.hooks.tailsFlinch("bite");
        const prayed = this.player.protects("melee");
        this.fx.later(1, () => {
            if (!this.dead && !prayed) this.hurt(this.hooks.roll("melee", this.rules.biteMax), "bite", 0, "melee");
        });
        return true;
    }

    /** Fires one orb; it hits on impact unless the matching prayer is up then. */
    private orb(style: OrbStyle, travel: number, follow: boolean, penetrates = false) {
        const look = ORBS[style];
        this.fx.anim(this.boss, follow ? SEQ.orbLoop : SEQ.orbStart);
        this.hooks.bossSpot(follow ? look.follow : look.launch);
        this.fx.sound(ORB_SOUNDS[style], this.boss);
        const ticks = orbTicks(travel);
        const delay = Math.min(ORB_DELAY, ticks * 30 - MIN_FLIGHT);
        this.fx.projectile(launchTile(this.player.tile), this.player, look.projectile, ticks, { start: 550, end: 100, delay, travel: ticks * 30 - delay, angle: 30, progress: 124 });
        this.fx.later(ticks, () => this.orbLands(style, penetrates));
    }

    private orbLands(style: OrbStyle, penetrates: boolean) {
        if (this.dead) return;
        const prayed = this.player.protects(PROTECTION[style]);
        const piercing = penetrates && this.phase === "enraged" && !this.inAura();
        if (prayed && !piercing) {
            this.orbsBlocked++;
            return;
        }
        const rolled = this.hooks.roll(style, this.rules.orbMax[style]);
        const damage = prayed ? Math.floor(rolled * this.rules.pierce) : rolled;
        if (!prayed) {
            this.orbsLanded++;
            this.fx.spot(ORBS[style].impact, this.player, 100);
            this.fx.sound(style === "ranged" ? "synth.dt2_levboss_ranged_impact_sound_01" : style === "magic" ? "synth.dt2_levboss_magic_impact_sound_01" : "synth.dt2_levboss_melee_impact_sound_01");
        }
        this.hurt(damage, "orb", 0, PROTECTION[style]);
    }

    private hurt(damage: number, source: DamageSource, delay = 0, need?: Protection) {
        if (damage <= 0) return;
        this.taken[source] += damage;
        this.fx.hazard(this.player, damage, delay, source, need);
    }

    /** The roar after a volley: rocks fall and it chips you. After an orb a tick its throw ends first, the roar a tick later. */
    private roar(trailing: boolean) {
        this.fx.anim(this.boss, trailing ? SEQ.orbEnd : SEQ.roar);
        this.fx.sound("synth.rumbling");
        this.rockfall();
        this.fx.later(1, () => {
            if (this.dead) return;
            if (trailing) this.fx.anim(this.boss, SEQ.roar);
            this.hurt(this.fx.roll(CHIP_DAMAGE), "chip");
        });
    }

    /** One set of debris: a lasting rock on the player, loose ones round the arena, and the first time two that tell the special. */
    private rockfall() {
        const lasting = this.underPlayer();
        if (this.nextSpecial === null) {
            const first: Special = this.fx.random.bool() ? "lightning" : "smoke";
            this.nextSpecial = first;
            for (const hint of HINTS[first]) {
                const at = this.nearestFree(hint, HINT_RADIUS);
                if (at && !lasting.some((t) => sameTile(t, at))) lasting.push(at);
            }
        }
        for (const at of lasting) this.stayingBoulder(at);
        for (const at of this.looseRocks()) this.breakingBoulder(at);
    }

    private weighted(weights: readonly number[]): number {
        let left = this.fx.random.next() * weights.reduce((sum, w) => sum + w, 0);
        for (let i = 0; i < weights.length; i++) {
            left -= weights[i];
            if (left < 0) return i;
        }
        return weights.length - 1;
    }

    private looseRocks(): Tile[] {
        const pattern = ROCK_PATTERNS[this.weighted(ROCK_PATTERNS.map((p) => p.times))];
        const rings: readonly number[] = pattern.rings;
        const tiles = this.freeTiles().filter((t) => !this.falling.has(tileKey(t)) && (rings[chebyshev(t, CENTRE)] ?? 0) > 0);
        const weights = tiles.map((t) => rings[chebyshev(t, CENTRE)]);
        const out: Tile[] = [];
        for (let left = pattern.least + this.weighted(pattern.counts); left > 0 && tiles.length > 0; left--) {
            const i = this.weighted(weights);
            out.push(tiles[i]);
            tiles.splice(i, 1);
            weights.splice(i, 1);
        }
        return out;
    }

    /** The tile(s) a roar drops lasting rubble on: the player's, or a plus round it when awakened. */
    private underPlayer(): Tile[] {
        const at = this.player.tile;
        const tiles = this.rules.plusBoulders ? [at, translate(at, 0, 1), translate(at, 1, 0), translate(at, 0, -1), translate(at, -1, 0)] : [at];
        return tiles.filter((t) => this.free(t) && !this.falling.has(tileKey(t)));
    }

    /** Runs [land] when the rock thrown at [at] comes down, and keeps the tile taken until then. */
    private fall(at: Tile, ticks: number, land: () => void) {
        const key = tileKey(at);
        this.falling.set(key, (this.falling.get(key) ?? 0) + 1);
        this.fx.later(ticks, () => {
            const left = (this.falling.get(key) ?? 1) - 1;
            if (left > 0) this.falling.set(key, left);
            else this.falling.delete(key);
            if (this.dead) return;
            this.fx.sound("synth.barbassault_splat", at);
            this.fx.sound("synth.dt2_levboss_brain_impact_01", at);
            land();
        });
    }

    private breakingBoulder(at: Tile) {
        const delay = this.fx.random.pick(BREAK_DELAYS);
        this.fx.spot(this.fx.random.pick(BREAK_SPOTS), at, 0, delay);
        this.fall(at, landingTicks(delay), () => {
            if (sameTile(this.player.tile, at)) this.hurt(this.fx.roll(BOULDER_DAMAGE), "debris");
        });
    }

    private stayingBoulder(at: Tile) {
        const angle = this.fx.random.nextInt(STAY_SPOTS.length);
        this.fx.spot(STAY_SPOTS[angle], at, 0, STAY_DELAY);
        this.fall(at, landingTicks(STAY_DELAY), () => this.land(at, angle));
    }

    /**
     * A lasting rock lands: rubble that blocks the player and line of sight. Whoever stood there is hit and pushed a
     * tile south-west (recorded each time), or to another open tile beside it when that one is taken.
     */
    private land(at: Tile, angle: number) {
        if (this.dead || !this.free(at)) return;
        this.rubble.set(tileKey(at), { loc: this.fx.addLoc("loc.leviathan_rubble", at), angle });
        if (!sameTile(this.player.tile, at)) return;
        this.hurt(this.fx.roll(BOULDER_DAMAGE), "debris");
        const southWest = translate(at, -1, -1);
        const to = this.free(southWest) ? southWest : this.nearestFree(at, 1);
        if (to) this.fx.teleport(this.player, to);
    }

    freeTiles(area: { minX: number; maxX: number; minZ: number; maxZ: number } = ARENA): Tile[] {
        const tiles: Tile[] = [];
        for (let x = area.minX; x <= area.maxX; x++) for (let z = area.minZ; z <= area.maxZ; z++) if (this.free(tile(x, z))) tiles.push(tile(x, z));
        return tiles;
    }

    private nearestFree(at: Tile, radius: number): Tile | null {
        for (let r = 0; r <= radius; r++) {
            const ring: Tile[] = [];
            for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r) ring.push(translate(at, dx, dz));
            const free = ring.filter((t) => this.free(t));
            if (free.length > 0) return this.fx.random.pick(free);
        }
        return null;
    }

    /** A shadow spell took hold ([STUN_DELAY] ticks after the cast at [from]): stuns it between and during volleys. */
    shadowSpell(from: Tile = this.player.tile): boolean {
        if (this.phase !== "fight" || this.stunned || this.enrageDue || this.special !== null || this.volleys < 1) return false;
        this.paused = this.script?.kind === "stun" ? this.paused : this.script;
        this.stunned = true;
        this.stunTile = from;
        this.woundUntil = this.ticks + this.rules.stunTicks + WOUND_LATE;
        this.faceAngle = bearing(CENTRE, from);
        this.fx.later(1, () => {
            if (this.stunned) this.hooks.bossSpot("spotanim.shadow_barrage_impact_large");
        });
        this.fx.message(MESSAGES.stun, "06600c");
        this.hooks.stunLanded();
        this.run(newPlan("stun"));
        return true;
    }

    /**
     * A counted stun sends the volleys back to the list's (n + 1)th entry after its nth reset (wiki); awakened, every
     * recorded reset went to the third.
     */
    private resetVolleys() {
        this.resets++;
        this.stage = this.mode === "awakened" ? 2 : Math.min(this.stage, this.resets);
        this.damageSinceReset = 0;
    }

    /** A player's attack leaves for it now: what its damage will be judged by. */
    launch(): Shot {
        const wound = this.phase === "fight" && this.special === null && this.ticks <= this.woundUntil && this.behind();
        if (wound) this.woundHold = this.ticks + WOUND_HOLD;
        return { stunned: this.stunned, wound, special: this.special !== null, aura: this.phase === "enraged" && this.inAura() };
    }

    /** A roll from a raised minimum: twice, keeping the higher, as 525 recorded hits fit best. */
    private raisedRoll(maxHit: number, minimum: number): number {
        const roll = () => this.fx.roll(range(Math.floor(maxHit * minimum), maxHit));
        return Math.max(roll(), roll());
    }

    /**
     * A player hit landing on it, rolled 0..[maxHit] by the engine and judged by when it was thrown ([shot]). Thrown
     * at it stunned, it takes 10 at most unless it hits the wound; there ranged rolls from 65% of the max, magic hits
     * double, and the hit sets off its special. Specials take a third off. From the pathfinder's aura ranged rolls
     * from a fifth of the max and magic doubles.
     */
    hitBoss(rolled: number, style: "melee" | "ranged" | "magic", maxHit: number, shot: Shot = this.launch()): number {
        if (this.phase === "submerged" || this.dead) return 0;
        let damage = Math.max(0, rolled);
        if (shot.wound || shot.aura) {
            if (style === "ranged") damage = this.raisedRoll(maxHit, shot.wound ? WEAK_SPOT_RANGED_MIN : AURA_RANGED_MIN);
            if (style === "magic") damage *= 2;
        } else if (shot.stunned) damage = Math.min(damage, STUNNED_CAP);
        else if (shot.special) damage = Math.floor(damage * SPECIAL_DAMAGE);
        const dealt = Math.min(this.boss.hp, damage);
        this.boss.hp -= dealt;
        this.damageSinceReset += dealt;
        if (this.boss.hp <= 0) {
            this.die();
            return dealt;
        }
        const enrages = this.phase === "fight" && this.boss.hp <= this.boss.maxHp * ENRAGE_FRACTION;
        if (shot.wound && this.phase === "fight" && this.special === null) this.weakSpot(enrages);
        else if (enrages && this.special !== null) this.enrage(false);
        else if (enrages) {
            this.enrageDue = true;
            if (this.stunned) this.wait = 0;
        }
        return dealt;
    }

    /** The wound was hit: it roars out of the stun into its next special, or, at a fifth of its hitpoints, into its enrage. */
    private weakSpot(enrages: boolean) {
        this.interrupt();
        this.paused = null;
        this.stunned = false;
        this.faceAngle = null;
        this.woundUntil = -1;
        this.woundHold = -1;
        this.resetVolleys();
        const special: Special = this.nextSpecial ?? (this.fx.random.bool() ? "lightning" : "smoke");
        this.nextSpecial = special === "lightning" ? "smoke" : "lightning";
        this.fx.message(MESSAGES.weakSpot, "06600c");
        this.fx.anim(this.boss, SEQ.roar);
        this.hooks.tailsFlinch("wound");
        if (enrages) {
            this.fx.message(special === "lightning" ? MESSAGES.lightning : MESSAGES.smoke, "a53fff");
            this.enrage(true);
            return;
        }
        this.special = special;
        this.run(newPlan(special));
    }

    /** One tick of the beam: it lights its direction's tiles, hits whoever began the tick on one and throws orbs on a spoke. */
    private beam() {
        const beam = this.beamDegrees === null ? firstBeam(this.spinDegrees) : turnBeam(this.beamDegrees, this.beamTarget);
        this.beamTarget = this.player.tile;
        this.beamDegrees = beam;
        this.beaming = true;
        this.faceAngle = jagexAngle(beam);
        this.beamTiles = [...BEAM_TILES[beam]];
        this.fx.anim(this.boss, SEQ.beamLoop);
        this.fx.sound("synth.dt2_levboss_lightning_attack_01");
        this.hooks.bossSpot("spotanim.beam_360_attack_vfx_01");
        for (const t of this.beamTiles) this.fx.spot("spotanim.vfx_leviathan_360_ground", t, 0, 2 * chebyshev(t, CENTRE));
        if (this.beamTiles.some((t) => sameTile(t, this.player.tile))) this.hurt(this.fx.roll(BEAM_DAMAGE), "lightning");
        if (onSpoke(beam)) this.lightningOrbs();
    }

    private lightningOrbs() {
        const count = 1 + this.weighted(BURST_COUNTS);
        for (const at of this.fx.random.shuffle([...LIGHTNING_ORB_TILES]).slice(0, count)) {
            const ticks = this.fx.random.pick(LIGHTNING_ORB_TICKS);
            const delay = 20 * (ticks - 3);
            this.fx.projectile(CENTRE, at, "spotanim.dt2_leviathan_bomb01", ticks, { start: 800, end: 0, delay, travel: ticks * 30 - delay, angle: 3, progress: 200 });
            this.fx.spot("spotanim.gargboss_debris_shadow_90", at, 0, 30 * (ticks - 3));
            this.fx.later(ticks, () => {
                if (this.dead || this.phase === "enraged") return;
                this.fx.spot("spotanim.vfx_leviathan_360_lightning", at);
                this.fx.sound("synth.dt2_levboss_lightning_impact_02", at);
                if (sameTile(this.player.tile, at)) this.hurt(this.fx.roll(LIGHTNING_ORB_DAMAGE), "lightning");
            });
        }
    }

    /** Spits a rock at the player's tile; it lands two ticks later as lasting rubble. */
    private spit() {
        const at = this.player.tile;
        this.fx.projectile(launchTile(at), at, "spotanim.projanim_brain_01", DEBRIS_TICKS, { start: 600, end: 100, delay: 0, travel: DEBRIS_TICKS * 30, angle: 40, progress: 80 });
        this.fx.later(DEBRIS_TICKS, () => {
            if (this.dead || this.special !== "smoke" || !this.free(at)) return;
            this.fx.spot("spotanim.projanim_brain_01_impact_01", at);
            this.fx.sound("synth.barbassault_splat", at);
            this.land(at, 0);
        });
    }

    /** The blast rolls out over every tile it can see; only rubble between it and the player saves them. */
    private smokeWave() {
        this.fx.sound("synth.dt2_levboss_explosion_01");
        for (const t of this.freeTiles()) if (this.seen(t)) this.fx.spot(smokeSpot(t), t, 0, smokeDelay(t));
        if (this.seen(this.player.tile)) this.hurt(this.fx.roll(this.rules.smoke), "smoke");
    }

    /**
     * Enrage at a fifth of its hitpoints: a roar's rocks and the pathfinder's arrival, on its next action, or the tick
     * after a weak-spot hit that got it there (recorded: the special that hit called for never comes).
     */
    private enrage(wounded: boolean) {
        const trailing = wounded || (this.script?.kind === "volley" && VOLLEYS[this.script.stage].interval === 1);
        this.phase = "enraged";
        this.enrageDue = false;
        this.interrupt();
        this.paused = null;
        this.stunned = false;
        this.woundHold = -1;
        this.endSpecial();
        this.run(newPlan("enrage", { trailing, ticks: wounded ? 1 : 0 }));
    }

    private enragedTurn() {
        if (this.ticks >= this.nextRockfall) {
            this.nextRockfall = this.ticks + ENRAGED_ROCKFALL_EVERY;
            this.rockfall();
        }
        if (this.ticks < this.nextEnragedOrb) return;
        this.nextEnragedOrb = this.ticks + this.rules.enragedRate;
        if (this.bites()) {
            this.nextEnragedOrb = this.ticks + BITE_TICKS;
            return;
        }
        const looping = this.rules.enragedRate === 1;
        this.orb(this.fx.random.pick(["ranged", "magic"] as const), this.rules.enragedTravel, looping, this.pathfinder !== null);
        if (!looping)
            this.fx.later(1, () => {
                if (!this.dead) this.fx.anim(this.boss, SEQ.orbSingle);
            });
    }

    /** Its arrival shows at once on the first corner, clockwise from the north-west, with no lasting rock near its middle. */
    private summonPathfinder() {
        const rocks = [...this.rubble.values()].map((r) => r.loc.tile);
        const corner = Math.max(
            0,
            PATHFINDER_CORNERS.findIndex((sw) => rocks.every((t) => chebyshev(t, translate(sw, 1, 1)) > PATHFINDER_CLEARANCE)),
        );
        const sw = PATHFINDER_CORNERS[corner];
        const middle = translate(sw, 1, 1);
        for (let pulse = 0; pulse < PATHFINDER_PULSES; pulse++)
            for (const [dx, dz] of [
                [0, 0],
                [0, 1],
                [1, 0],
                [0, -1],
                [-1, 0],
            ])
                this.fx.spot("spotanim.leviathan_buff_spawn", translate(middle, dx, dz), 124, pulse * 30);
        this.fx.later(PATHFINDER_SPAWN_DELAY, () => {
            if (this.dead) return;
            this.fx.message(MESSAGES.enrage, "ff289d");
            const npc = new SimNpc("npc.leviathan_buff_npc", sw, 1);
            this.pathfinder = { npc, corner, walking: false };
            this.fx.anim(npc, "seq.npc_buff01_spawn01");
            this.fx.later(PATHFINDER_WALK_DELAY, () => {
                if (this.pathfinder) this.pathfinder.walking = true;
            });
        });
    }

    /** It walks the platform clockwise, corner to corner, a tile a tick. */
    private tickPathfinder() {
        const p = this.pathfinder;
        if (!p || !p.walking) return;
        let target = PATHFINDER_CORNERS[(p.corner + 1) % PATHFINDER_CORNERS.length];
        if (sameTile(p.npc.tile, target)) {
            p.corner = (p.corner + 1) % PATHFINDER_CORNERS.length;
            target = PATHFINDER_CORNERS[(p.corner + 1) % PATHFINDER_CORNERS.length];
        }
        p.npc.tile = translate(p.npc.tile, Math.sign(target.x - p.npc.tile.x), Math.sign(target.z - p.npc.tile.z));
    }

    /**
     * Awakened, from half hitpoints: a tornado steps onto the tile you stood on as the tick began, over pool and
     * rubble alike, and catches you only if you end the tick there. It hits a tick later and stays there 7 ticks.
     */
    private tickTornado() {
        const t = this.tornado;
        if (!t) {
            if (!this.rules.tornado || this.boss.hp > this.boss.maxHp * TORNADO_FRACTION) return;
            this.tornado = new SimNpc("npc.leviathan_tornado", this.fx.random.pick(TORNADO_SPAWNS), 1);
            return;
        }
        if (this.ticks < this.tornadoStill) return;
        const p = this.player.tile;
        if (this.ticks !== this.tornadoStill && sameTile(t.tile, p)) {
            this.hurt(this.fx.roll(TORNADO_DAMAGE), "tornado");
            this.fx.spot("spotanim.leviathan_tornado_spotanim", this.player);
            this.tornadoStill = this.ticks + TORNADO_PAUSE;
            return;
        }
        const { dx, dz } = directionTowards(t.tile, p);
        const next = translate(t.tile, dx, dz);
        const overPool = next.x >= BOSS_SW.x - 1 && next.x <= BOSS_SW.x + SIZE && next.z >= BOSS_SW.z - 1 && next.z <= BOSS_SW.z + SIZE;
        if (overPool || PLATFORM.has(tileKey(next))) t.tile = next;
    }

    private die() {
        this.phase = "dead";
        this.interrupt();
        this.stunned = false;
        this.special = null;
        this.beaming = false;
        this.pathfinder = null;
        this.tornado = null;
        this.fx.anim(this.boss, SEQ.death);
        this.fx.later(RUBBLE_CLEAR_DELAY, () => {
            for (const r of this.rubble.values()) {
                this.fx.spot("spotanim.projanim_brain_01_impact_02", r.loc.tile);
                this.fx.delLoc(r.loc);
            }
            this.rubble.clear();
        });
    }
}
