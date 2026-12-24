import { Protection, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx, SimLoc } from "../../core/fx.js";
import { Range, range } from "../../core/rng.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";

/**
 * The Leviathan, the Scar's sea creature: a 7x7 boss in a pool that fires volleys of orbs which
 * speed up volley by volley, roars rocks down after each one, takes a shadow spell to stun, then
 * answers a hit on its weak spot with Lightning Barrage or Smoke Blast, and enrages at a fifth of
 * its hitpoints round an abyssal pathfinder. Port of the lab server's content/bosses/leviathan,
 * checked against the wiki (The Leviathan, The Leviathan/Strategies). Tiles are region-local
 * (region 8291, plane 0), x east and z north.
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
    /** Ticks between orbs once enraged. */
    readonly enragedRate: number;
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
        enragedRate: 2,
        auraBorder: 1,
        plusBoulders: false,
        tornado: false,
    },
    awakened: {
        hitpoints: 2700,
        levels: { attack: 525, strength: 630, defence: 287, magic: 280, ranged: 280 },
        orbMax: { melee: 86, ranged: 41, magic: 55 },
        biteMax: 86,
        smoke: range(70, 80),
        stunTicks: 7,
        enragedRate: 1,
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
    /** Client cycles the orb flies once launched (30 a tick); it lands ceil((30 + travel) / 30) ticks after. */
    readonly travel: number;
}

/**
 * The seven volleys in order (wiki list; shot counts from the server). The wiki gives the sixth two
 * ticks and the seventh one tick to react, so their orbs fly faster than the server's (README).
 */
export const VOLLEYS: readonly VolleyStage[] = [
    { interval: 3, shots: 6, allStyles: false, travel: 120 },
    { interval: 2, shots: 8, allStyles: false, travel: 120 },
    { interval: 2, shots: 8, allStyles: true, travel: 90 },
    { interval: 1, shots: 12, allStyles: false, travel: 90 },
    { interval: 1, shots: 10, allStyles: true, travel: 90 },
    { interval: 1, shots: 10, allStyles: true, travel: 60 },
    { interval: 1, shots: 12, allStyles: true, travel: 30 },
];

const ORB_DELAY = 30;
export const orbTicks = (travel: number): number => Math.ceil((ORB_DELAY + travel) / 30);
const ENRAGED_TRAVEL = 120;
/** Outside the pathfinder's aura, a quarter of an enraged orb goes through the right prayer (server). */
const PENETRATION = 0.25;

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
    stun: "seq.npc_leviathan_01_projectile_end_01",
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
const RECOVERY = 5;
const BITE_TICKS = 4;

/** Debris (wiki: rocks hit up to 25, the roar's chip up to 7). */
const BOULDER_DAMAGE = range(10, 25);
const CHIP_DAMAGE = range(1, 7);
const SCATTER = range(12, 30);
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
const HINT_RADIUS = 4;
const RUBBLE_CLEAR_DELAY = 7;

/** Where the first roar's lasting boulders land tells which special comes first (wiki). */
export const HINTS: Record<Special, readonly Tile[]> = {
    lightning: [tile(25, 36), tile(41, 36)],
    smoke: [tile(33, 43), tile(33, 29)],
};

/** Weak spot: the half-turn behind where it faced when stunned, give or take this much (server). */
const WEAK_SPOT_ARC = 650;
const STUNNED_CAP = 10;
const WEAK_SPOT_RANGED_MIN = 0.65;
const SPECIAL_DAMAGE = 0.67;
const AURA_RANGED_MIN = 0.2;
/** A stun without a weak-spot hit still resets the volleys once a quarter of its hitpoints has gone since the last reset (wiki). */
const RESET_DAMAGE = 0.25;

const LIGHTNING_WINDUP = 3;
const LIGHTNING_END = LIGHTNING_WINDUP + 35;
const LIGHTNING_ORB_EVERY = 4;
const LIGHTNING_ORBS = range(1, 3);
const LIGHTNING_PLAYER_CHANCE = 3;
/** Wiki: the beam and its orbs hit about 15-20. */
const LIGHTNING_DAMAGE = range(15, 20);
const LIGHTNING_ORB_CYCLES = 150;
const SHADOW_LEAD = 60;
const WINDUP_TURN = 300;
const BEAM_TURN = 100;
const BEAM_LENGTH = 15;
const BEAM_WIDEN_EVERY = 3;
const PERPENDICULAR = 512;

/** The lightning orbs' four strips: north, west, south and east of the pool (server). */
export const STRIPS: readonly { minX: number; maxX: number; minZ: number; maxZ: number }[] = [
    { minX: 25, maxX: 41, minZ: 42, maxZ: 45 },
    { minX: 24, maxX: 27, minZ: 32, maxZ: 45 },
    { minX: 25, maxX: 41, minZ: 27, maxZ: 30 },
    { minX: 39, maxX: 42, minZ: 32, maxZ: 45 },
];

const SMOKE_SPIT_START = 4;
const SMOKE_SPITS = 10;
const SMOKE_BLAST_DELAY = 2;
const SMOKE_END_DELAY = 3;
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
const ENRAGED_ROCKFALL_EVERY = 8;
export const PATHFINDER_SIZE = 3;
/** The pathfinder's south-west tile at each corner, clockwise from the north-west (server). */
export const PATHFINDER_CORNERS: readonly Tile[] = [tile(26, 41), tile(38, 41), tile(38, 30), tile(26, 30)];
const PATHFINDER_SPAWN_DELAY = 3;
const PATHFINDER_WALK_DELAY = 3;
const PATHFINDER_PULSES = 4;

const TORNADO_FRACTION = 0.5;
/** Wiki: "around 40-50 damage". */
const TORNADO_DAMAGE = range(40, 50);
const TORNADO_SPAWN_DISTANCE = 5;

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

/** Hooks the renderer answers: graphics on the boss and its tails, rolls through engine accuracy. */
export interface LeviathanHooks {
    /** A graphic that plays on the Leviathan itself (its lure lighting up, the beam). */
    bossSpot(spot: string): void;
    /** The tails round the arena flinch (a stun, a weak-spot hit). */
    tailsFlinch(): void;
    /** An attack's damage through the engine's accuracy roll, 0..[max]. */
    roll(style: OrbStyle, max: number): number;
}

const defaultHooks = (fx: Fx): LeviathanHooks => ({
    bossSpot: () => {},
    tailsFlinch: () => {},
    roll: (_style, max) => fx.roll(range(0, max)),
});

/** What hit the player and whether the wiki counts it against a perfect kill. */
export type DamageSource = "orb" | "bite" | "debris" | "chip" | "lightning" | "smoke" | "tornado";

type PlanKind = "pause" | "bite" | "volley" | "stun" | "special" | "lightning" | "smoke" | "finish";

/**
 * The attack under way, as plain data: [at] is where it goes on from, [n] its loop count. Kept as data rather than
 * a generator so a replay take-over can wind an attack back half way through.
 */
interface Plan {
    kind: PlanKind;
    at: number;
    n: number;
    /** pause: ticks; finish: recovery ticks. */
    ticks: number;
    /** volley: index into [VOLLEYS] it fires. */
    stage: number;
    /** special: which one, and whether the tails flinch first (a weak-spot hit). */
    special: Special;
    flinch: boolean;
}

function newPlan(kind: PlanKind, fields: Partial<Plan> = {}): Plan {
    return { kind, at: 0, n: 0, ticks: 0, stage: 0, special: "lightning", flinch: false, ...fields };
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
    private stunBearing = 0;
    special: Special | null = null;
    nextSpecial: Special | null = null;
    /** Where the lightning beam points, a Jagex bearing from the centre. */
    beamAngle = 0;
    beaming = false;
    /** The latest bearing the Leviathan faces when it's not following the player (stun, beam). */
    faceAngle: number | null = null;
    readonly rubble = new Map<string, Rubble>();
    pathfinder: Pathfinder | null = null;
    tornado: SimNpc | null = null;
    private tornadoDue = false;
    private script: Plan | null = null;
    private wait = 0;
    private lastAbility: "bite" | "volley" | null = null;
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
        const back = normalise(this.stunBearing + FULL_TURN / 2);
        return Math.abs(turnDelta(bearing(CENTRE, t), back)) <= WEAK_SPOT_ARC;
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
        if (this.script) {
            this.wait--;
            if (this.wait <= 0) this.advance();
        }
        if (this.script || this.dead) return;
        if (this.phase === "enraged") this.enragedTurn();
        else this.chooseAbility();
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
                case "bite":
                    if (plan.at++ > 0) return null;
                    this.bite();
                    return BITE_TICKS;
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
                            const styles: OrbStyle[] = stage.allStyles ? ["melee", "ranged", "magic"] : ["ranged", "magic"];
                            this.orb(this.fx.random.pick(styles), stage.travel, plan.n > 0 && stage.interval === 1);
                            plan.at = 2;
                            return 1;
                        }
                        this.rockfall(true, true);
                        this.stage = Math.min(this.stage + 1, VOLLEYS.length - 1);
                        plan.at = 4;
                        return RECOVERY;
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
                    this.endStun();
                    return null;
                case "special":
                    if (plan.at === 0) {
                        plan.at = 1;
                        return 1;
                    }
                    if (plan.flinch) {
                        this.fx.anim(this.boss, SEQ.stun);
                        this.hooks.tailsFlinch();
                    }
                    plan.kind = plan.special;
                    plan.at = 0;
                    continue;
                case "lightning":
                    if (plan.at === 0) {
                        this.startLightning();
                        plan.at = 1;
                    }
                    if (plan.at === 1) {
                        if (plan.n < LIGHTNING_END) this.lightningTick(plan.n++);
                        else {
                            this.beaming = false;
                            this.fx.anim(this.boss, SEQ.beamEnd);
                            plan.at = 2;
                        }
                        return 1;
                    }
                    Object.assign(plan, { kind: "finish", at: 0, ticks: 3 });
                    continue;
                case "smoke":
                    switch (plan.at) {
                        case 0:
                            this.faceAngle = null;
                            this.fx.anim(this.boss, SEQ.roar);
                            this.fx.message(MESSAGES.smoke, "a53fff");
                            plan.at = 1;
                            return SMOKE_SPIT_START;
                        case 1:
                            this.fx.anim(this.boss, SEQ.spitStart);
                            plan.at = 2;
                            return 1;
                        case 2:
                            if (plan.n < SMOKE_SPITS) {
                                plan.n++;
                                this.fx.anim(this.boss, SEQ.spitLoop);
                                this.spit();
                                return 1;
                            }
                            plan.at = 3;
                            return SMOKE_BLAST_DELAY;
                        case 3:
                            this.fx.anim(this.boss, SEQ.explode);
                            this.hooks.bossSpot("spotanim.spotanim_leviathan_explode_02");
                            this.smokeWave();
                            plan.at = 4;
                            return SMOKE_END_DELAY;
                    }
                    Object.assign(plan, { kind: "finish", at: 0, ticks: 4 });
                    continue;
                case "finish":
                    if (plan.at++ === 0) {
                        this.special = null;
                        this.beaming = false;
                        this.faceAngle = null;
                        this.beamTiles = [];
                        this.lastAbility = "volley";
                        return plan.ticks;
                    }
                    if (this.phase === "enraged") {
                        this.nextEnragedOrb = this.ticks;
                        this.nextRockfall = Math.max(this.nextRockfall, this.ticks + ENRAGED_ROCKFALL_EVERY);
                    } else this.run(newPlan("volley"));
                    return null;
            }
        }
    }

    private interrupt() {
        this.script = null;
        this.wait = 0;
    }

    private chooseAbility() {
        const canBite = this.besidePool(this.player.tile) && this.lastAbility !== "bite";
        if (canBite && this.fx.random.bool()) {
            this.lastAbility = "bite";
            this.run(newPlan("bite"));
            return;
        }
        this.lastAbility = "volley";
        this.run(newPlan("volley"));
    }

    private bite() {
        this.fx.anim(this.boss, this.fx.random.pick(SEQ.bite));
        this.fx.later(1, () => {
            if (this.dead || !this.besidePool(this.player.tile)) return;
            if (this.player.protects("melee")) return;
            this.hurt(this.hooks.roll("melee", this.rules.biteMax), "bite", 0, "melee");
        });
    }

    /** Fires one orb; it hits on impact unless the matching prayer is up then. */
    private orb(style: OrbStyle, travel: number, follow: boolean, penetrates = false) {
        const look = ORBS[style];
        this.fx.anim(this.boss, follow ? SEQ.orbLoop : SEQ.orbStart);
        this.hooks.bossSpot(follow ? look.follow : look.launch);
        this.fx.sound(ORB_SOUNDS[style], this.boss);
        const ticks = orbTicks(travel);
        this.fx.projectile(step(CENTRE, bearing(CENTRE, this.player.tile), 2.5), this.player, look.projectile, ticks, { start: 548, end: 100, delay: ORB_DELAY, travel, angle: 30, progress: 124 });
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
        const damage = prayed ? Math.floor(rolled * PENETRATION) : rolled;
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

    /** The roar after a volley (or on its own when enraged): rocks fall, one lands for good on the player. */
    private rockfall(animated: boolean, hints: boolean) {
        if (animated) this.fx.anim(this.boss, SEQ.roar);
        this.fx.sound("synth.rumbling");
        if (hints && this.nextSpecial === null) {
            const first: Special = this.fx.random.bool() ? "lightning" : "smoke";
            this.nextSpecial = first;
            for (const hint of HINTS[first]) {
                const at = this.nearestFree(hint, HINT_RADIUS);
                if (at) this.stayingBoulder(at);
            }
        }
        const free = this.freeTiles();
        for (const at of this.fx.random.shuffle(free).slice(0, this.fx.roll(SCATTER))) this.breakingBoulder(at);
        for (const at of this.underPlayer()) this.stayingBoulder(at);
        if (animated) this.fx.later(2, () => this.hurt(this.fx.roll(CHIP_DAMAGE), "chip"));
    }

    /** The tile(s) a roar drops lasting rubble on: the player's, or a plus round it when awakened. */
    private underPlayer(): Tile[] {
        const at = this.player.tile;
        if (!inArena(at)) return [];
        if (!this.rules.plusBoulders) return [at];
        return [at, translate(at, 0, 1), translate(at, 1, 0), translate(at, 0, -1), translate(at, -1, 0)].filter((t) => this.free(t));
    }

    private breakingBoulder(at: Tile) {
        const delay = this.fx.random.pick(BREAK_DELAYS);
        this.fx.spot(this.fx.random.pick(BREAK_SPOTS), at, 0, delay);
        this.fx.later(landingTicks(delay), () => {
            if (!this.dead && sameTile(this.player.tile, at)) this.hurt(this.fx.roll(BOULDER_DAMAGE), "debris", 1);
        });
    }

    private stayingBoulder(at: Tile) {
        const angle = this.fx.random.nextInt(STAY_SPOTS.length);
        this.fx.spot(STAY_SPOTS[angle], at, 0, STAY_DELAY);
        this.fx.later(landingTicks(STAY_DELAY), () => this.land(at, angle));
    }

    /** A lasting rock lands: rubble that blocks the player and line of sight; whoever stood there is hit and shoved aside. */
    private land(at: Tile, angle = this.fx.random.nextInt(STAY_SPOTS.length)) {
        if (this.dead || !this.free(at)) return;
        this.rubble.set(tileKey(at), { loc: this.fx.addLoc("loc.leviathan_rubble", at), angle });
        if (!sameTile(this.player.tile, at)) return;
        this.hurt(this.fx.roll(BOULDER_DAMAGE), "debris", 1);
        const out: Tile[] = [];
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (dx || dz) out.push(translate(at, dx, dz));
        const free = out.filter((t) => this.free(t));
        if (free.length > 0) this.fx.teleport(this.player, this.fx.random.pick(free));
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

    /** A shadow spell landed on it (hit or splash): stuns it between and during volleys. */
    shadowSpell(): boolean {
        if (this.phase !== "fight" || this.stunned || this.special !== null || this.volleys < 1) return false;
        this.interrupt();
        this.stunned = true;
        this.stunBearing = bearing(CENTRE, this.player.tile);
        this.faceAngle = this.stunBearing;
        this.fx.anim(this.boss, SEQ.stun);
        this.hooks.tailsFlinch();
        this.fx.message(MESSAGES.stun, "06600c");
        this.run(newPlan("stun"));
        return true;
    }

    private endStun() {
        this.stunned = false;
        this.faceAngle = null;
        if (this.damageSinceReset >= this.boss.maxHp * RESET_DAMAGE) this.resetVolleys();
        this.lastAbility = "volley";
        this.run(newPlan("volley"));
    }

    /** A counted stun sends the volleys back to the list's (n + 1)th entry after its nth reset (wiki). */
    private resetVolleys() {
        this.resets++;
        this.stage = Math.min(this.stage, this.resets);
        this.damageSinceReset = 0;
    }

    /**
     * A player hit landing on it, rolled 0..[maxHit] by the engine. Stunned, it takes 10 at most unless
     * hit from behind; from behind ranged hits at least 65% of the max and magic hits double, and the
     * hit sets off its special. Specials take a third off. Enraged, the pathfinder's aura lifts ranged
     * to at least a fifth of the max and doubles magic.
     */
    hitBoss(rolled: number, style: "melee" | "ranged" | "magic", maxHit: number): number {
        if (this.phase === "submerged" || this.dead) return 0;
        let damage = Math.max(0, rolled);
        const wasStunned = this.stunned;
        if (this.stunned) {
            if (this.behind()) {
                if (style === "ranged") damage = Math.max(damage, Math.floor(maxHit * WEAK_SPOT_RANGED_MIN));
                if (style === "magic") damage *= 2;
                this.weakSpot();
            } else damage = Math.min(damage, STUNNED_CAP);
        } else if (this.special !== null) damage = Math.floor(damage * SPECIAL_DAMAGE);
        else if (this.phase === "enraged" && this.inAura()) {
            if (style === "ranged") damage = Math.max(damage, Math.floor(maxHit * AURA_RANGED_MIN));
            if (style === "magic") damage *= 2;
        }
        const dealt = Math.min(this.boss.hp, damage);
        this.boss.hp -= dealt;
        this.damageSinceReset += dealt;
        if (this.boss.hp <= 0) this.die();
        else {
            if (this.phase === "fight" && this.boss.hp <= this.boss.maxHp * ENRAGE_FRACTION) this.enrage(wasStunned);
            if (this.rules.tornado && !this.tornado && !this.tornadoDue && this.boss.hp <= this.boss.maxHp * TORNADO_FRACTION) this.tornadoDue = true;
        }
        return dealt;
    }

    private weakSpot() {
        this.interrupt();
        this.stunned = false;
        this.resetVolleys();
        const special: Special = this.nextSpecial ?? (this.fx.random.bool() ? "lightning" : "smoke");
        this.nextSpecial = special === "lightning" ? "smoke" : "lightning";
        this.special = special;
        this.fx.message(MESSAGES.weakSpot, "06600c");
        this.run(newPlan("special", { special, flinch: true }));
    }

    private startLightning() {
        this.beamAngle = bearing(CENTRE, this.player.tile);
        this.faceAngle = this.beamAngle;
        this.fx.message(MESSAGES.lightning, "a53fff");
        this.fx.anim(this.boss, SEQ.beamStart);
        this.hooks.bossSpot("spotanim.beam_360_attack_vfx_01");
    }

    private lightningTick(t: number) {
        if (t % LIGHTNING_ORB_EVERY === 0) this.lightningOrbs();
        if (t < LIGHTNING_WINDUP) this.turnBeam(WINDUP_TURN);
        else {
            this.beaming = true;
            this.fx.anim(this.boss, SEQ.beamLoop);
            this.hooks.bossSpot("spotanim.beam_360_attack_vfx_01");
            this.fireBeam();
            this.turnBeam(BEAM_TURN);
        }
    }

    private turnBeam(maxStep: number) {
        const wanted = bearing(CENTRE, this.player.tile);
        const delta = Math.max(-maxStep, Math.min(maxStep, turnDelta(wanted, this.beamAngle)));
        this.beamAngle = normalise(this.beamAngle + delta);
        this.faceAngle = this.beamAngle;
    }

    /** The tiles one sweep of the beam covers: a cone from the centre, a tile wider every three tiles out. */
    beamCone(angle: number = this.beamAngle): Tile[] {
        const struck = new Map<string, Tile>();
        for (let depth = 1; depth <= BEAM_LENGTH; depth++) {
            const width = 1 + Math.floor((depth - 1) / BEAM_WIDEN_EVERY);
            const forward = step(CENTRE, angle, depth);
            const tiles = [forward];
            for (let side = 1; side < width; side++) {
                const offset = Math.floor((side + 1) / 2);
                const perpendicular = angle + (side % 2 === 1 ? PERPENDICULAR : -PERPENDICULAR);
                tiles.push(step(forward, perpendicular, offset));
            }
            for (const t of tiles) {
                if (width > 1 && !inArena(t)) continue;
                struck.set(tileKey(t), t);
            }
        }
        return [...struck.values()];
    }

    private fireBeam() {
        const cone = this.beamCone();
        this.beamTiles = cone;
        cone.forEach((t, i) => {
            if (this.open(t)) this.fx.spot("spotanim.vfx_leviathan_360_ground", t, 0, 2 + 2 * Math.min(i, BEAM_LENGTH));
        });
        if (cone.some((t) => sameTile(t, this.player.tile))) this.hurt(this.fx.roll(LIGHTNING_DAMAGE), "lightning", 1);
    }

    private lightningOrbs() {
        const struck = new Map<string, Tile>();
        for (const strip of STRIPS) for (const t of this.fx.random.shuffle(this.freeTiles(strip)).slice(0, this.fx.roll(LIGHTNING_ORBS))) struck.set(tileKey(t), t);
        if (this.fx.random.nextInt(LIGHTNING_PLAYER_CHANCE) === 0) {
            const p = this.player.tile;
            if (STRIPS.some((s) => p.x >= s.minX && p.x <= s.maxX && p.z >= s.minZ && p.z <= s.maxZ)) struck.set(tileKey(p), p);
        }
        for (const at of struck.values()) {
            this.fx.projectile(CENTRE, at, "spotanim.dt2_leviathan_bomb01", LIGHTNING_ORB_CYCLES / 30, { start: 800, end: 0, delay: 40, travel: LIGHTNING_ORB_CYCLES - 40, angle: 3 });
            this.fx.spot("spotanim.gargboss_debris_shadow_90", at, 0, LIGHTNING_ORB_CYCLES - SHADOW_LEAD);
            this.fx.spot("spotanim.vfx_leviathan_360_lightning", at, 0, LIGHTNING_ORB_CYCLES);
            this.fx.later(LIGHTNING_ORB_CYCLES / 30, () => {
                this.fx.sound("synth.dt2_levboss_lightning_attack_01", at);
                if (!this.dead && sameTile(this.player.tile, at)) this.hurt(this.fx.roll(LIGHTNING_DAMAGE), "lightning", 1);
            });
        }
    }

    /** Spits a rock at the player's tile; it lands two ticks later as lasting rubble. */
    private spit() {
        const at = this.player.tile;
        if (!this.free(at)) return;
        this.fx.projectile(step(CENTRE, bearing(CENTRE, at), 2.5), at, "spotanim.projanim_brain_01", DEBRIS_TICKS, { start: 600, end: 0, travel: DEBRIS_TICKS * 30, angle: 40 });
        this.fx.spot("spotanim.gargboss_debris_shadow_90", at);
        this.fx.later(DEBRIS_TICKS, () => {
            if (this.dead) return;
            this.fx.spot("spotanim.projanim_brain_01_impact_01", at);
            this.land(at);
        });
    }

    /** The blast rolls out over every tile it can see; only rubble between it and the player saves them. */
    private smokeWave() {
        for (const t of this.freeTiles()) if (this.seen(t)) this.fx.spot(smokeSpot(t), t, 0, smokeDelay(t));
        const at = this.player.tile;
        this.fx.later(Math.floor(smokeDelay(at) / 30), () => {
            if (this.dead || !this.seen(this.player.tile)) return;
            this.hurt(this.fx.roll(this.rules.smoke), "smoke", 1);
        });
    }

    /** Enrage at a fifth of its hitpoints; a hit that gets there while it's stunned is answered with a special (wiki). */
    private enrage(retaliate = false) {
        const chosen = this.special !== null;
        const special: Special | null = retaliate ? (this.special ?? this.nextSpecial ?? (this.fx.random.bool() ? "lightning" : "smoke")) : null;
        this.phase = "enraged";
        this.interrupt();
        this.stunned = false;
        this.special = null;
        this.beaming = false;
        this.faceAngle = null;
        this.beamTiles = [];
        this.summonPathfinder();
        this.fx.later(PATHFINDER_SPAWN_DELAY, () => {
            if (!this.dead) this.fx.message(MESSAGES.enrage, "ff289d");
        });
        this.rockfall(true, false);
        this.nextRockfall = this.ticks + RECOVERY + ENRAGED_ROCKFALL_EVERY;
        this.nextEnragedOrb = this.ticks + RECOVERY;
        if (special !== null) {
            if (!chosen) this.nextSpecial = special === "lightning" ? "smoke" : "lightning";
            this.special = special;
            this.run(newPlan("special", { special }));
            return;
        }
        this.run(newPlan("pause", { ticks: RECOVERY }));
    }

    private enragedTurn() {
        if (this.ticks >= this.nextRockfall) {
            this.nextRockfall = this.ticks + ENRAGED_ROCKFALL_EVERY;
            this.rockfall(false, false);
        }
        if (this.ticks < this.nextEnragedOrb) return;
        this.nextEnragedOrb = this.ticks + this.rules.enragedRate;
        if (this.besidePool(this.player.tile) && this.lastAbility !== "bite" && this.fx.random.bool()) {
            this.lastAbility = "bite";
            this.nextEnragedOrb = this.ticks + BITE_TICKS;
            this.run(newPlan("bite"));
            return;
        }
        this.lastAbility = "volley";
        this.orb(this.fx.random.pick(["ranged", "magic"] as const), ENRAGED_TRAVEL, false, true);
        this.fx.later(1, () => {
            if (!this.dead) this.fx.anim(this.boss, SEQ.orbSingle);
        });
    }

    private summonPathfinder() {
        const corner = Math.max(
            0,
            PATHFINDER_CORNERS.findIndex((sw) => {
                for (let dx = 0; dx < PATHFINDER_SIZE; dx++) for (let dz = 0; dz < PATHFINDER_SIZE; dz++) if (this.rubble.has(tileKey(translate(sw, dx, dz)))) return false;
                return true;
            }),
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

    /** Awakened, from half hitpoints: a tornado homes in on the player and hits them on contact. */
    private tickTornado() {
        if (this.tornadoDue && !this.tornado && this.phase !== "submerged") {
            this.tornadoDue = false;
            this.tornado = new SimNpc("npc.leviathan_tornado", this.tornadoSpawn(), 1);
            return;
        }
        const t = this.tornado;
        if (!t) return;
        const p = this.player.tile;
        const next = translate(t.tile, Math.sign(p.x - t.tile.x), Math.sign(p.z - t.tile.z));
        t.tile = this.free(next) || !inArena(next) ? next : translate(t.tile, Math.sign(p.x - t.tile.x), 0);
        if (sameTile(t.tile, p)) {
            this.hurt(this.fx.roll(TORNADO_DAMAGE), "tornado");
            t.tile = this.tornadoSpawn();
        }
    }

    private tornadoSpawn(): Tile {
        const far = this.freeTiles().filter((t) => chebyshev(t, this.player.tile) >= TORNADO_SPAWN_DISTANCE && chebyshev(t, this.player.tile) <= TORNADO_SPAWN_DISTANCE + 2);
        return far.length > 0 ? this.fx.random.pick(far) : this.fx.random.pick(this.freeTiles());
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
