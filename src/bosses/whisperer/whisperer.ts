import { Protection, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { Range, range } from "../../core/rng.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";

/**
 * The Whisperer, the siren of the Lassar Undercity's sunken cathedral: volleys of ranged and magic
 * shots each followed by shadow tentacles, three special attacks (Corrupted Seeds, Screech, Soul
 * Siphon) that need the Shadow Realm, a bind and chase after each, and an enrage inside the Shadow
 * Realm when she first reaches 0. Sanity drains in the realm and kills at 0. Port of the lab
 * server's content/bosses/whisperer, checked against the wiki (The Whisperer, The
 * Whisperer/Strategies), which also gives the awakened rules the server lacks. Tiles are
 * region-local (region 10595, plane 0), x east and z north.
 */

export type WhispererMode = "normal" | "awakened";
export type ShotStyle = "ranged" | "magic";
export type Special = "seeds" | "screech" | "siphon";
export type Phase = "dormant" | "waking" | "fight" | "enraging" | "enraged" | "dead";
export type SoulPhrase = "vita" | "sanitas" | "mors" | "oratio";
export type DamageSource = "shot" | "tentacle" | "melee" | "seed" | "screech" | "siphon" | "insanity";

export interface ModeRules {
    readonly hitpoints: number;
    readonly shotMax: Record<ShotStyle, number>;
    readonly shots: number;
    /** Melee: both hits deal the same roll; prayer lets [prayed] of it through. */
    readonly melee: Range;
    readonly meleePrayed: number;
    readonly tentacleDamage: number;
    /** Sanity lost (and prayer drained) per sanity tick inside the Shadow Realm; sanity won back outside. */
    readonly realmDrain: number;
    readonly sanityRegen: number;
    readonly enrageHitpoints: number;
    /** Hitpoints at or below which each special starts, in order. */
    readonly specialsAt: readonly number[];
    readonly rotations: readonly (readonly Special[])[];
    readonly seedTicks: number;
    readonly seedDanger: Range;
    readonly seedTimeout: number;
    readonly screeches: number;
    readonly screechDamage: number;
    readonly chantTicks: number;
    readonly cardinalSouls: boolean;
    readonly siphonDamage: number;
    /** Ticks she runs (two tiles a tick) before walking, chasing after a bind. */
    readonly chaseRunTicks: number;
}

const NORMAL_ROTATIONS: readonly (readonly Special[])[] = [
    ["seeds", "screech", "siphon"],
    ["screech", "siphon", "seeds"],
];

export const MODES: Record<WhispererMode, ModeRules> = {
    normal: {
        hitpoints: 900,
        shotMax: { ranged: 40, magic: 36 },
        shots: 3,
        melee: range(15, 42),
        meleePrayed: 0.5,
        tentacleDamage: 20,
        realmDrain: 3,
        sanityRegen: 1,
        enrageHitpoints: 140,
        specialsAt: [720, 495, 270],
        rotations: NORMAL_ROTATIONS,
        seedTicks: 40,
        seedDanger: range(15, 25),
        seedTimeout: 75,
        screeches: 3,
        screechDamage: 45,
        chantTicks: 20,
        cardinalSouls: false,
        siphonDamage: 50,
        chaseRunTicks: 0,
    },
    awakened: {
        hitpoints: 2700,
        shotMax: { ranged: 53, magic: 45 },
        shots: 5,
        melee: range(50, 72),
        meleePrayed: 0.73,
        tentacleDamage: 30,
        realmDrain: 4,
        sanityRegen: 0,
        enrageHitpoints: 250,
        specialsAt: [2400, 2120, 1820, 1600, 1310, 1050, 800, 500],
        rotations: [
            ["screech", "siphon", "seeds", "screech", "siphon", "seeds", "screech", "siphon"],
            ["seeds", "screech", "siphon", "seeds", "screech", "siphon", "seeds", "screech"],
        ],
        seedTicks: 26,
        seedDanger: range(60, 75),
        seedTimeout: 75,
        screeches: 5,
        screechDamage: 70,
        chantTicks: 35,
        cardinalSouls: true,
        siphonDamage: 75,
        chaseRunTicks: 2,
    },
};

export const SIZE = 3;
/** Where the Odd Figure lies and where she returns for Corrupted Seeds and Soul Siphon. */
export const SPAWN = tile(31, 32);
export const CENTRE = translate(SPAWN, 1, 1);
/** Screech: the south end of the cathedral, ten tiles south of her spawn. */
export const SCREECH_SPOT = tile(31, 22);
export const PLAYER_START = tile(32, 44);
export const ARENA = { minX: 19, maxX: 46, minZ: 17, maxZ: 48 };

export const SANITY_MAX = 100;
export const SANITY_INTERVAL = 4;
const INSANITY_DEATH = 10;
/**
 * A volley starts this many ticks after the last shot of the one before it plus one: 8 ticks from volley to volley with
 * three shots (the wiki's tentacle clip), 10 with the awakened five (its infobox).
 */
const VOLLEY_REST = 5;
/** After a melee attack. */
const MELEE_RATE = 6;
const ENRAGED_RATE = 2;
const FIRST_ATTACK = 4;
const SHOT_TICKS = 3;
const KNOCKBACK = 3;
const WAKE_TICKS = 4;

const TENTACLE_SIZE = 3;
const TENTACLE_LIFETIME = 4;
const TENTACLE_STRIKE = 3;
const SPLASH_STEPS = 4;
const X_FORMATION: readonly [number, number][] = [
    [-4, -4],
    [-4, 4],
    [4, -4],
    [4, 4],
];
const PLUS_FORMATION: readonly [number, number][] = [
    [-4, 0],
    [4, 0],
    [0, -4],
    [0, 4],
];

const SPECIAL_DAMAGE_OUTSIDE = 0.3;
const SPECIAL_DAMAGE_INSIDE = 0.4;
const SEED_SANITY_BONUS = 15;
const SEED_SUMMON_WAIT = 5;
const RETURN_DELAY = 2;
const BIND_AFTER_RETURN = 3;
const BIND_SKIP_MARGIN = 50;
const BIND_LAND = 6;
const BIND_TICKS = 13;
const BIND_ESCAPE_RANGE = 10;
const MELEE_FORM_TICKS = BIND_LAND + 5;
const SCREECH_SETUP = 2;
const SCREECH_FIRST = 14;
const SCREECH_INTERVAL = 6;
const SCREECH_FRAGMENT_TICKS = 9;
const SCREECH_CHARGE_WAIT = 3;
const PILLAR_COVER_DEPTH = 2;
const PILLAR_SCREECH_DAMAGE = 20;
const SOUL_RESULT_DELAY = 3;
const SOUL_HEAL_PERCENT = 20;
const SOUL_SANITY = 15;
const SOUL_MORS = 50;
const SOUL_MORS_ALL = 75;
const SIPHON_HEAL = 100;
const ENRAGE_HEAL_DELAY = 1;
/** The wiki's enrage clip: the pull starts 5 ticks after the hit that emptied her, her first shot comes 8 after it. */
const ENRAGE_PULL_DELAY = 5;
const ENRAGE_ATTACK_DELAY = 8;
/** Normal mode: she gives up the chase after the last special below this many hitpoints (wiki). */
const CHASE_GIVE_UP_HP = 100;

/** Client cycles in a game tick. A screech's far splashes start on their own tick, so the renderer never holds more
 * of them than its splash pool (1024) at once: all of them delayed at once left the far rows without one. */
const CYCLES_PER_TICK = 30;

export const SEQ = {
    figure: "seq.npc_whisperer_01_spawn_02",
    rise: "seq.npc_whisperer_01_spawn_01",
    idle: "seq.npc_whisperer_01_idle_01",
    shot: {
        ranged: ["seq.npc_whisperer_01_attack_ranged_03", "seq.npc_whisperer_01_attack_ranged_04"],
        magic: ["seq.npc_whisperer_01_attack_magic_03", "seq.npc_whisperer_01_attack_magic_04"],
    },
    melee: "seq.npc_whisperer_01_attack_melee_01",
    teleport1: "seq.npc_whisperer_01_teleport_01",
    teleport2: "seq.npc_whisperer_01_teleport_02",
    summon: "seq.npc_whisperer_01_summon_leeches_01",
    screechStart: "seq.npc_whisperer_01_attack_screech_01_start",
    screechIdle: "seq.npc_whisperer_01_attack_screech_01_idle",
    screechEnd: "seq.npc_whisperer_01_attack_screech_01_end",
    soulsStart: "seq.npc_whisperer_01_teleport_summon_souls_01_start",
    soulsIdle: "seq.npc_whisperer_01_teleport_summon_souls_01_idle",
    soulsEnd: "seq.npc_whisperer_01_teleport_summon_souls_01_end",
    soulsAttack: "seq.npc_whisperer_01_teleport_summon_souls_01_attack",
    death: "seq.npc_whisperer_01_death_01",
    tentacleSpawn: "seq.npc_whisperer_tentacle_01_spawn_01",
    tentacleAttack: "seq.npc_whisperer_tentacle_01_attack_01",
    soulDeath: "seq.ghost_update_tendrill_death",
} as const;

export const SPOT = {
    shot: { ranged: "spotanim.proj_whisperer_01_ranged_01", magic: "spotanim.proj_whisperer_01_magic_01" },
    magicImpact: "spotanim.whisperer_magic_impact",
    tentacleSpawn: "spotanim.spotanim_whisperer_tentacle_01_spawn_01",
    tentacleAttack: "spotanim.spotanim_whisperer_tentacle_01_attack_02",
    splash: ["spotanim.spotanim_water_splash_01", "spotanim.spotanim_water_splash_02", "spotanim.spotanim_water_splash_03", "spotanim.spotanim_water_splash_04"],
    seedSpawn: "spotanim.npc_whisperer_egg_spawn",
    seedSquash: "spotanim.npc_whisperer_egg_squash_normal",
    seedSquashShadow: "spotanim.npc_whisperer_egg_squash_shadow",
    seedVanish: "spotanim.npc_whisperer_egg_vanish_normal",
    seedVanishShadow: "spotanim.npc_whisperer_egg_vanish_shadow",
    seedHatch: "spotanim.npc_whisperer_egg_hatch_shadow",
    screechBoss: "spotanim.vfx_whisperer_01_attack_screech_01_end",
    pillarSplash: "spotanim.spotanim_water_splash_04",
    wave: "spotanim.spotanim_water_splash_05",
    bindTravel: "spotanim.whisperer_entangle_travel",
    bindImpact: "spotanim.whisperer_entangle_impact",
    bindCast: "spotanim.entangle_casting",
} as const;

export const MESSAGES = {
    disturb: "You disturb the odd figure...",
    noEnergy: "Your blackstone fragment has no energy.",
    pulse: "Your blackstone fragment pulses with energy.",
    energyLost: "Your blackstone fragment loses its energy.",
    seeds: "The Whisperer scatters corrupted seeds across the cathedral...",
    seedsDone: "You crush the last of the corrupted seeds.",
    seedsHatch: "The corrupted seeds hatch, flooding your mind!",
    souls: "The Whisperer summons twelve lost souls and begins to chant...",
    soulsAwakened: "The Whisperer summons sixteen lost souls and begins to chant...",
    vita: "Vita! The lost souls restore some of your health.",
    oratio: "Oratio! The lost souls restore some of your prayer.",
    sanitas: "Sanitas! You feel your mind steady.",
    mors: "Mors! The lost souls tear into the Whisperer.",
    siphoned: "The Whisperer completes her chant, siphoning your soul!",
    screech: "The Whisperer lets out a piercing screech as pillars rise from the water...",
    bind: "The Whisperer binds you in place!",
    enrage: "The Whisperer pulls you into the Shadow Realm...",
    insane: "You have gone insane!",
} as const;

const tiles = (list: readonly (readonly [number, number])[]): Tile[] => list.map(([x, z]) => tile(x, z));

/** The two seed layouts (server WhispererTables): every seed of each, light or dark. */
const LAYOUT_A = tiles([
    [30, 33], [28, 33], [28, 35], [30, 37], [32, 35], [34, 33], [36, 33], [36, 35], [32, 37], [34, 37], [28, 31], [30, 29], [32, 31], [36, 31], [32, 29], [34, 29],
    [29, 32], [34, 35], [35, 34], [35, 36], [33, 36], [30, 31], [29, 30], [31, 30],
]);
const LAYOUT_B = tiles([
    [27, 33], [27, 35], [31, 37], [29, 35], [37, 33], [37, 35], [33, 37], [35, 35], [27, 31], [29, 31], [31, 29], [37, 31], [33, 29], [35, 31],
    [29, 33], [28, 33], [26, 33], [31, 39], [32, 39], [32, 37], [35, 33], [36, 33], [38, 33], [33, 39], [31, 27], [32, 27], [32, 29], [33, 27],
]);

/**
 * The light seeds of the wiki's four routes ("All Corrupted Seeds Alternate View"): routes 1 and 2 share
 * layout A, 3 and 4 layout B. Tiles marked 1/2 are light in both of a pair, the rest in one.
 */
const ROUTE_1_2 = tiles([[30, 37], [34, 37], [28, 35], [32, 35], [36, 35], [30, 33], [34, 33], [28, 31], [32, 31], [36, 31], [30, 29], [34, 29]]);
const ROUTE_3_4 = tiles([[31, 37], [33, 37], [29, 35], [35, 35], [27, 33], [37, 33], [29, 31], [35, 31], [31, 29], [33, 29]]);
const ROUTE_2_ONLY = tiles([[32, 37], [28, 33], [36, 33], [32, 29]]);
const ROUTE_3_ONLY = tiles([[27, 35], [37, 35], [27, 31], [37, 31]]);
const ROUTE_4_ONLY = tiles([[31, 39], [33, 39], [31, 27], [33, 27]]);

const route = (layout: readonly Tile[], light: readonly Tile[]) => ({
    safe: light,
    danger: layout.filter((t) => !light.some((l) => sameTile(l, t))),
});

/** Corrupted Seeds: the wiki's four routes, each the light seeds to crush and the dark ones to avoid. */
export const SEED_ROUTES: readonly { safe: readonly Tile[]; danger: readonly Tile[] }[] = [
    route(LAYOUT_A, ROUTE_1_2),
    route(LAYOUT_A, [...ROUTE_1_2, ...ROUTE_2_ONLY]),
    route(LAYOUT_B, [...ROUTE_3_4, ...ROUTE_3_ONLY]),
    route(LAYOUT_B, [...ROUTE_3_4, ...ROUTE_4_ONLY]),
];

const SOUL_COUNTS: Record<SoulPhrase, number> = { vita: 2, sanitas: 3, mors: 4, oratio: 3 };
export const SOUL_CHANTS: Record<SoulPhrase, string> = { vita: "Vita!", sanitas: "Sanitas!", mors: "Mors!", oratio: "Oratio!" };
const SOUL_SPAWNS: readonly Tile[] = [[26, 39], [26, 37], [24, 37], [24, 30], [26, 28], [28, 26], [38, 26], [38, 28], [40, 28], [36, 39], [38, 37], [40, 35]].map(([x, z]) => tile(x, z));
/** Awakened: one more soul at each cardinal point (wiki), one per set. */
const CARDINAL_SOULS: readonly Tile[] = [[32, 42], [32, 24], [23, 33], [42, 33]].map(([x, z]) => tile(x, z));

const PILLAR_SPOTS: readonly Tile[] = [[22, 29], [24, 25], [27, 27], [30, 28], [33, 28], [36, 27], [39, 25], [41, 29]].map(([x, z]) => tile(x, z));
const PILLAR_HITPOINTS = [20, 20, 20, 20, 20, 20, 40, 60];
export const PILLAR_REAL_MODELS = [49310, 49312, 49313];
export const PILLAR_SHADOW_MODELS: Record<number, number> = { 20: 49309, 40: 49308, 60: 49311 };

const PROTECTION: Record<ShotStyle, Protection> = { ranged: "missiles", magic: "magic" };

type PlanKind = "volley" | "melee" | "seeds" | "siphon" | "screech" | "after" | "enraged";

/**
 * The attack under way, as plain data: [at] is where it goes on from, [n] and [left] its loop counts. Kept as
 * data rather than a generator so a replay take-over can wind an attack back half way through.
 */
interface Plan {
    kind: PlanKind;
    at: number;
    n: number;
    left: number;
    /** volley: its first style and the styles it fires. */
    style: ShotStyle;
    order: ShotStyle[];
    /** siphon: the soul phrases left alive when the chant ended, how many souls that was, and whether it hit. */
    phrases: SoulPhrase[];
    count: number;
    landed: boolean;
    /** after: ticks until the player is sent back to the real realm. */
    ticks: number;
}

function newPlan(kind: PlanKind, fields: Partial<Plan> = {}): Plan {
    return { kind, at: 0, n: 0, left: 0, style: "ranged", order: [], phrases: [], count: 0, landed: false, ticks: 0, ...fields };
}

export interface Tentacle {
    readonly id: number;
    readonly npc: SimNpc;
    readonly faces: Tile;
    readonly until: number;
}

export interface Seed {
    readonly tile: Tile;
    readonly safe: boolean;
}

export interface Pillar {
    readonly id: number;
    readonly tile: Tile;
    hp: number;
    readonly realModel: number;
}

export interface Soul {
    readonly id: number;
    readonly npc: SimNpc;
    readonly phrase: SoulPhrase;
    dead: boolean;
}

export interface WhispererHooks {
    /** One of her shots or her melee through the engine's accuracy against the player, for 0..[max]. */
    roll(style: ShotStyle | "melee", max: number): number;
    heal(percent: number): void;
    restorePrayer(percent: number): void;
    drainPrayer(points: number): void;
    /** Ends the player's bind early (she was frozen). */
    unbind(): void;
}

const defaultHooks = (fx: Fx): WhispererHooks => ({
    roll: (_style, max) => fx.roll(range(0, max)),
    heal: () => {},
    restorePrayer: () => {},
    drainPrayer: () => {},
    unbind: () => {},
});

export class WhispererFight {
    readonly rules: ModeRules;
    readonly boss: SimNpc;
    readonly hooks: WhispererHooks;
    phase: Phase = "dormant";
    ticks = 0;
    startedAt = 0;
    sanity = SANITY_MAX;
    inShadow = false;
    /** The blackstone fragment has energy: it can take the player into the Shadow Realm. */
    canSwitch = false;
    special: Special | null = null;
    specialsDone = 0;
    readonly rotation: readonly Special[];
    /** Melee form: chasing the player after a bind. */
    chasing = false;
    frozenUntil = 0;
    /** Ticks left and total on the charge bar over her head during a special. */
    charge: { left: number; total: number } | null = null;
    readonly tentacles: Tentacle[] = [];
    readonly seeds: Seed[] = [];
    readonly pillars: Pillar[] = [];
    readonly souls: Soul[] = [];
    readonly taken: Record<DamageSource, number> = { shot: 0, tentacle: 0, melee: 0, seed: 0, screech: 0, siphon: 0, insanity: 0 };
    shotsBlocked = 0;
    shotsLanded = 0;
    private script: Plan | null = null;
    private wait = 0;
    private nextAttack = 0;
    private enragedAttacks = 0;
    private insaneAt = 0;
    private ids = 0;
    private chaseEnds = 0;
    private chaseRunUntil = 0;
    private seedFailed = false;
    private fragmentWindowEnds = 0;

    constructor(
        private readonly fx: Fx,
        readonly mode: WhispererMode,
        /** Whether a tile is cathedral floor the player can stand on (not water, not wall). */
        private readonly open: (t: Tile) => boolean,
        private readonly player: SimPlayer,
        hooks: Partial<WhispererHooks> = {},
    ) {
        this.rules = MODES[mode];
        this.boss = new SimNpc("npc.whisperer", SPAWN, this.rules.hitpoints);
        this.hooks = { ...defaultHooks(fx), ...hooks };
        this.rotation = fx.random.pick(this.rules.rotations);
    }

    get dead(): boolean {
        return this.phase === "dead";
    }

    get started(): boolean {
        return this.phase !== "dormant" && this.phase !== "waking";
    }

    /** A perfect kill takes no tentacle hit and no shot damage (wiki). */
    get perfect(): boolean {
        return this.taken.tentacle === 0 && this.taken.shot === 0;
    }

    get bossCentre(): Tile {
        return translate(this.boss.tile, 1, 1);
    }

    /** Whether [t] touches her 3x3 on a side (not a corner) or is under her: where she melees (wiki). */
    inMelee(t: Tile = this.player.tile): boolean {
        const sw = this.boss.tile;
        const dx = t.x < sw.x ? sw.x - t.x : t.x > sw.x + SIZE - 1 ? t.x - (sw.x + SIZE - 1) : 0;
        const dz = t.z < sw.z ? sw.z - t.z : t.z > sw.z + SIZE - 1 ? t.z - (sw.z + SIZE - 1) : 0;
        return dx + dz <= 1;
    }

    private underBoss(t: Tile): boolean {
        const sw = this.boss.tile;
        return t.x >= sw.x && t.x < sw.x + SIZE && t.z >= sw.z && t.z < sw.z + SIZE;
    }

    /** The player clicked the Odd Figure: it knocks them back and rises as the Whisperer. */
    disturb(): void {
        if (this.phase !== "dormant") return;
        this.phase = "waking";
        this.fx.message(MESSAGES.disturb);
        const c = this.bossCentre;
        const p = this.player.tile;
        let to = p;
        for (let n = KNOCKBACK; n >= 1; n--) {
            const t = translate(p, Math.sign(p.x - c.x) * n, Math.sign(p.z - c.z) * n);
            if (this.open(t)) {
                to = t;
                break;
            }
        }
        this.fx.teleport(this.player, to);
        this.fx.anim(this.boss, SEQ.rise);
        this.fx.later(WAKE_TICKS, () => {
            this.phase = "fight";
            this.startedAt = this.ticks;
            this.boss.hp = this.rules.hitpoints;
            this.nextAttack = this.ticks + FIRST_ATTACK;
        });
    }

    tick(): void {
        this.ticks++;
        if (this.dead) return;
        if (this.started) this.tickSanity();
        this.tickTentacles();
        if (!this.started || this.phase === "enraging") return;
        if (this.chasing) this.tickChase();
        if (this.script?.kind === "volley" && this.inMelee()) {
            this.interrupt();
            this.run(newPlan("melee"));
            return;
        }
        if (this.script) {
            this.wait--;
            if (this.wait <= 0) this.advance();
            return;
        }
        if (this.ticks < this.nextAttack || this.chasing) return;
        this.chooseAbility();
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
                case "volley":
                    if (plan.at === 0) {
                        this.nextAttack = this.ticks + this.rules.shots + VOLLEY_REST;
                        plan.order = this.shotOrder(plan.style);
                        plan.at = 1;
                    }
                    if (plan.at === 1) {
                        if (plan.n < plan.order.length) {
                            this.shot(plan.order[plan.n], plan.n % 2 === 0 ? 0 : 1);
                            plan.n++;
                        } else plan.at = 2;
                        return 1;
                    }
                    this.summonTentacles(this.formation());
                    return null;
                case "melee":
                    if (plan.at++ > 0) return null;
                    this.melee();
                    return 2;
                case "enraged":
                    if (plan.at++ > 0) return null;
                    this.enragedAttack();
                    return 1;
                case "seeds": {
                    const wait = this.seedsStep(plan);
                    if (wait !== null) return wait;
                    Object.assign(plan, { kind: "after", at: 0, ticks: RETURN_DELAY });
                    continue;
                }
                case "siphon": {
                    const wait = this.siphonStep(plan);
                    if (wait !== null) return wait;
                    Object.assign(plan, { kind: "after", at: 0, ticks: RETURN_DELAY });
                    continue;
                }
                case "screech": {
                    const wait = this.screechStep(plan);
                    if (wait !== null) return wait;
                    Object.assign(plan, { kind: "after", at: 0, ticks: 0 });
                    continue;
                }
                case "after":
                    return this.afterSpecial(plan);
            }
        }
    }

    private interrupt() {
        this.script = null;
        this.wait = 0;
    }

    private chooseAbility() {
        if (this.inMelee()) {
            this.run(newPlan("melee"));
            return;
        }
        if (this.phase === "enraged") {
            this.run(newPlan("enraged"));
            return;
        }
        const due = this.rules.specialsAt[this.specialsDone];
        if (due !== undefined && this.boss.hp <= due) {
            this.startSpecial();
            return;
        }
        this.run(newPlan("volley", { style: this.fx.random.bool() ? "ranged" : "magic" }));
    }

    private shotOrder(style: ShotStyle): ShotStyle[] {
        const other: ShotStyle = style === "ranged" ? "magic" : "ranged";
        const done = this.specialsDone;
        if (this.mode === "awakened") {
            if (done >= 7) return [style, other, style, other, style];
            if (done >= 2) return [style, other, other, style, style];
            return [style, style, style, other, other];
        }
        if (done >= 3) return [style, other, style];
        if (done >= 1) return [style, style, other];
        return [style, style, style];
    }

    private formation(): (readonly [number, number])[] {
        if (this.mode === "awakened") {
            if (this.specialsDone >= 4) {
                const sideways = this.fx.random.bool();
                return [-2, 0, 2].flatMap((o) => (sideways ? [[-4, o], [4, o]] : [[o, -4], [o, 4]]) as [number, number][]);
            }
            return [...X_FORMATION, ...this.fx.random.shuffle([...PLUS_FORMATION]).slice(0, 3)];
        }
        if (this.specialsDone >= 2 && this.fx.random.bool()) return [...PLUS_FORMATION];
        return [...X_FORMATION];
    }

    private shot(style: ShotStyle, variant: number) {
        this.fx.anim(this.boss, SEQ.shot[style][variant]);
        this.fx.projectile(this.bossCentre, this.player, SPOT.shot[style], SHOT_TICKS, { start: 350, end: 100, delay: 30, travel: 60, angle: 254, progress: 128 });
        if (style === "magic") this.fx.spot(SPOT.magicImpact, this.player, 100, SHOT_TICKS * 30);
        this.fx.later(SHOT_TICKS, () => {
            if (this.dead || this.phase === "enraging") return;
            if (this.player.protects(PROTECTION[style])) {
                this.shotsBlocked++;
                return;
            }
            this.shotsLanded++;
            this.hurt(this.hooks.roll(style, this.rules.shotMax[style]), "shot", 0, PROTECTION[style]);
        });
    }

    private melee() {
        this.fx.anim(this.boss, SEQ.melee);
        const rolled = this.fx.roll(this.rules.melee);
        const hit = this.player.protects("melee") ? Math.floor(rolled * this.rules.meleePrayed) : rolled;
        this.hurt(hit, "melee", 0, "melee");
        this.hurt(hit, "melee", 1, "melee");
        this.nextAttack = this.ticks + (this.phase === "enraged" ? ENRAGED_RATE : MELEE_RATE);
    }

    private hurt(damage: number, source: DamageSource, delay = 0, need?: Protection) {
        if (damage <= 0) return;
        this.taken[source] += damage;
        this.fx.hazard(this.player, damage, delay, source, need);
    }

    changeSanity(delta: number) {
        const before = this.sanity;
        this.sanity = Math.max(0, Math.min(SANITY_MAX, this.sanity + delta));
        if (before > 0 && this.sanity === 0 && this.inShadow) this.insaneAt = this.ticks + INSANITY_DEATH;
    }

    private tickSanity() {
        if (this.insaneAt > 0 && this.ticks >= this.insaneAt) {
            this.insaneAt = 0;
            if (this.inShadow && this.sanity === 0) {
                this.fx.message(MESSAGES.insane, "ff0000");
                this.hurt(this.player.hp, "insanity");
            }
        }
        if ((this.ticks - this.startedAt) % SANITY_INTERVAL !== 0) return;
        if (!this.inShadow) {
            this.changeSanity(this.rules.sanityRegen);
            return;
        }
        this.changeSanity(-this.rules.realmDrain);
        this.hooks.drainPrayer(this.rules.realmDrain);
    }

    /** The player used the blackstone fragment. Leaving the realm always works; going in needs energy. */
    useFragment(): boolean {
        if (!this.started || this.dead) return false;
        if (this.phase === "enraged" || this.phase === "enraging") return false;
        if (this.inShadow) {
            this.inShadow = false;
            this.insaneAt = 0;
            return true;
        }
        if (!this.canSwitch) {
            this.fx.message(MESSAGES.noEnergy);
            return false;
        }
        this.inShadow = true;
        if (this.sanity === 0) this.insaneAt = this.ticks + INSANITY_DEATH;
        return true;
    }

    private energize(ticks = 0) {
        this.canSwitch = true;
        this.fragmentWindowEnds = ticks > 0 ? this.ticks + ticks : 0;
        this.fx.message(MESSAGES.pulse, "a53fff");
        if (ticks > 0)
            this.fx.later(ticks, () => {
                if (this.fragmentWindowEnds !== 0 && this.ticks >= this.fragmentWindowEnds) this.endEnergy();
            });
    }

    private endEnergy() {
        if (!this.canSwitch) return;
        this.canSwitch = false;
        this.fragmentWindowEnds = 0;
        this.fx.message(MESSAGES.energyLost);
    }

    private summonTentacles(offsets: readonly (readonly [number, number])[]) {
        const anchor = this.player.tile;
        const lines: Tile[] = [];
        for (const [dx, dz] of offsets) {
            const centre = translate(anchor, dx, dz);
            const sw = translate(centre, -1, -1);
            if (!this.footprintClear(sw)) continue;
            const npc = new SimNpc("npc.whisperer_tentacle", sw, 1);
            this.tentacles.push({ id: this.ids++, npc, faces: anchor, until: this.ticks + TENTACLE_LIFETIME });
            this.fx.anim(npc, SEQ.tentacleSpawn);
            this.fx.later(1, () => this.fx.anim(npc, SEQ.tentacleAttack));
            const sx = Math.sign(anchor.x - centre.x);
            const sz = Math.sign(anchor.z - centre.z);
            for (let n = 1; n <= SPLASH_STEPS; n++) lines.push(translate(centre, sx * n, sz * n));
        }
        if (lines.length === 0) return;
        this.fx.later(TENTACLE_STRIKE - 1, () => {
            const byDistance = new Map<string, number>();
            for (const t of lines) byDistance.set(tileKey(t), Math.min(byDistance.get(tileKey(t)) ?? 9, chebyshev(t, anchor)));
            for (const t of lines) {
                const step = SPLASH_STEPS - (byDistance.get(tileKey(t)) ?? 0);
                this.fx.spot(SPOT.splash[Math.max(0, Math.min(3, step - 1))], t, 0, 5 * step);
            }
        });
        this.fx.later(TENTACLE_STRIKE, () => {
            if (this.dead || this.phase === "enraging") return;
            if (!sameTile(anchor, this.player.tile)) return;
            this.hurt(this.rules.tentacleDamage, "tentacle");
            this.changeSanity(-this.rules.tentacleDamage);
        });
    }

    private footprintClear(sw: Tile): boolean {
        for (let dx = 0; dx < TENTACLE_SIZE; dx++)
            for (let dz = 0; dz < TENTACLE_SIZE; dz++) {
                const t = translate(sw, dx, dz);
                if (!this.open(t) || this.underBoss(t)) return false;
            }
        return true;
    }

    private tickTentacles() {
        for (let i = this.tentacles.length - 1; i >= 0; i--) if (this.ticks >= this.tentacles[i].until) this.tentacles.splice(i, 1);
    }

    private startSpecial() {
        const special = this.rotation[this.specialsDone % this.rotation.length];
        this.specialsDone++;
        this.special = special;
        this.chasing = false;
        this.run(newPlan(special));
    }

    /** Corrupted seeds: on to the next wait, or null once over. */
    private seedsStep(plan: Plan): number | null {
        switch (plan.at) {
            case 0:
                this.fx.anim(this.boss, SEQ.teleport1);
                this.boss.tile = SPAWN;
                plan.at = 1;
                return 1;
            case 1:
                this.fx.anim(this.boss, SEQ.teleport2);
                this.fx.message(MESSAGES.seeds, "a53fff");
                plan.at = 2;
                return SEED_SUMMON_WAIT;
            case 2: {
                this.fx.anim(this.boss, SEQ.summon);
                const layout = this.fx.random.pick(SEED_ROUTES);
                for (const t of layout.safe) this.seeds.push({ tile: t, safe: true });
                for (const t of layout.danger) this.seeds.push({ tile: t, safe: false });
                for (const s of this.seeds) this.fx.spot(SPOT.seedSpawn, s.tile);
                this.seedFailed = false;
                this.energize();
                this.charge = { left: this.rules.seedTicks, total: this.rules.seedTicks };
                plan.at = 3;
                return 1;
            }
            case 3:
                this.fx.anim(this.boss, SEQ.screechIdle);
                plan.left = this.rules.seedTicks;
                plan.at = 4;
            // falls through
            case 4:
                if (plan.left > 0) {
                    if (this.charge) this.charge.left = plan.left;
                    this.stepSeeds();
                    if (this.seeds.some((s) => s.safe)) {
                        plan.left--;
                        return 1;
                    }
                }
        }
        this.charge = null;
        this.fx.anim(this.boss, SEQ.screechEnd);
        const unstepped = this.seeds.filter((s) => s.safe);
        if (unstepped.length === 0) {
            this.fx.message(MESSAGES.seedsDone, "229628");
            if (!this.seedFailed) this.changeSanity(SEED_SANITY_BONUS);
        } else {
            for (const s of this.seeds) this.fx.spot(s.safe ? SPOT.seedHatch : SPOT.seedVanishShadow, s.tile);
            this.fx.message(MESSAGES.seedsHatch, "ff0000");
            this.hurt(this.rules.seedTimeout, "seed");
            this.changeSanity(-this.rules.seedTimeout);
        }
        this.seeds.length = 0;
        this.endEnergy();
        return null;
    }

    private stepSeeds() {
        const at = this.player.tile;
        const index = this.seeds.findIndex((s) => sameTile(s.tile, at));
        if (index < 0) return;
        const seed = this.seeds[index];
        this.seeds.splice(index, 1);
        if (seed.safe) {
            this.fx.spot(this.inShadow ? SPOT.seedSquashShadow : SPOT.seedSquash, at);
            return;
        }
        this.seedFailed = true;
        this.fx.spot(this.inShadow ? SPOT.seedVanishShadow : SPOT.seedVanish, at);
        const damage = this.fx.roll(this.rules.seedDanger);
        this.hurt(damage, "seed");
        this.changeSanity(-damage);
    }

    /** Soul siphon: on to the next wait, or null once over. */
    private siphonStep(plan: Plan): number | null {
        if (plan.at === 0) {
            this.fx.anim(this.boss, SEQ.soulsStart);
            this.boss.tile = SPAWN;
            plan.at = 1;
            return 1;
        }
        if (plan.at === 1) {
            this.fx.anim(this.boss, SEQ.soulsIdle);
            this.fx.message(this.rules.cardinalSouls ? MESSAGES.soulsAwakened : MESSAGES.souls, "a53fff");
            const phrases = this.fx.random.shuffle((Object.keys(SOUL_COUNTS) as SoulPhrase[]).flatMap((p) => Array.from({ length: SOUL_COUNTS[p] }, () => p)));
            SOUL_SPAWNS.forEach((t, i) => this.souls.push({ id: this.ids++, npc: new SimNpc("npc.whisperer_soul", t, 1), phrase: phrases[i], dead: false }));
            if (this.rules.cardinalSouls) {
                const extra = this.fx.random.shuffle(Object.keys(SOUL_COUNTS) as SoulPhrase[]);
                CARDINAL_SOULS.forEach((t, i) => this.souls.push({ id: this.ids++, npc: new SimNpc("npc.whisperer_soul", t, 1), phrase: extra[i], dead: false }));
            }
            this.energize();
            const total = this.rules.chantTicks;
            this.charge = { left: total, total };
            plan.left = total;
            plan.at = 2;
        }
        if (plan.at === 2) {
            if (plan.left > 0) {
                if (this.charge) this.charge.left = plan.left;
                const alive = this.souls.filter((s) => !s.dead);
                if (alive.length > 0) {
                    for (const s of alive) this.fx.say(s.npc, SOUL_CHANTS[s.phrase]);
                    plan.left--;
                    return 1;
                }
            }
            this.charge = null;
            const alive = this.souls.filter((s) => !s.dead);
            const aliveSets = new Set(alive.map((s) => s.phrase));
            for (const s of alive) {
                s.dead = true;
                this.fx.anim(s.npc, SEQ.soulDeath);
            }
            this.endEnergy();
            plan.landed = this.mode === "awakened" ? alive.length > 0 : aliveSets.size === Object.keys(SOUL_COUNTS).length;
            plan.phrases = [...aliveSets];
            plan.count = alive.length;
            this.fx.anim(this.boss, plan.landed ? SEQ.soulsAttack : SEQ.soulsEnd);
            plan.at = 3;
            return SOUL_RESULT_DELAY;
        }
        for (const phrase of Object.keys(SOUL_COUNTS) as SoulPhrase[]) if (!plan.phrases.includes(phrase)) this.soulSet(phrase, plan.count === 0);
        if (plan.landed) {
            this.fx.message(MESSAGES.siphoned, "ff0000");
            this.hurt(this.rules.siphonDamage, "siphon");
            this.boss.hp = Math.min(this.boss.maxHp, this.boss.hp + SIPHON_HEAL);
        }
        this.souls.length = 0;
        return null;
    }

    private soulSet(phrase: SoulPhrase, all: boolean) {
        if (phrase === "vita") {
            this.hooks.heal(SOUL_HEAL_PERCENT);
            this.fx.message(MESSAGES.vita, "229628");
        } else if (phrase === "oratio") {
            this.hooks.restorePrayer(SOUL_HEAL_PERCENT);
            this.fx.message(MESSAGES.oratio, "229628");
        } else if (phrase === "sanitas") {
            this.changeSanity(SOUL_SANITY);
            this.fx.message(MESSAGES.sanitas, "229628");
        } else {
            this.damageBoss(all ? SOUL_MORS_ALL : SOUL_MORS);
            this.fx.message(MESSAGES.mors, "229628");
        }
    }

    /** A player hit on a lost soul: they can only be hurt from inside the Shadow Realm, and one hit kills. */
    hitSoul(id: number, damage: number): number {
        const soul = this.souls.find((s) => s.id === id);
        if (!soul || soul.dead || !this.inShadow || damage <= 0) return 0;
        soul.dead = true;
        this.fx.anim(soul.npc, SEQ.soulDeath);
        return 1;
    }

    /** The screech: on to the next wait, or null once over. */
    private screechStep(plan: Plan): number | null {
        const first = SCREECH_FIRST - SCREECH_SETUP;
        switch (plan.at) {
            case 0:
                this.fx.anim(this.boss, SEQ.teleport1);
                this.boss.tile = SCREECH_SPOT;
                plan.at = 1;
                return 1;
            case 1:
                this.fx.anim(this.boss, SEQ.teleport2);
                this.fx.message(MESSAGES.screech, "a53fff");
                plan.at = 2;
                return SCREECH_CHARGE_WAIT;
            case 2:
                this.fx.anim(this.boss, SEQ.screechStart);
                plan.at = 3;
                return SCREECH_SETUP;
            case 3: {
                this.fx.anim(this.boss, SEQ.screechIdle);
                const hitpoints = this.fx.random.shuffle([...PILLAR_HITPOINTS]);
                PILLAR_SPOTS.forEach((t, i) => {
                    this.pillars.push({ id: this.ids++, tile: t, hp: hitpoints[i], realModel: this.fx.random.pick(PILLAR_REAL_MODELS) });
                    for (let dx = 0; dx <= 1; dx++) for (let dz = 0; dz <= 1; dz++) this.fx.spot(SPOT.pillarSplash, translate(t, dx, dz));
                });
                this.energize(SCREECH_FRAGMENT_TICKS);
                this.charge = { left: first, total: first };
                plan.left = first;
                plan.at = 4;
            }
            // falls through
            case 4:
                while (plan.n < this.rules.screeches) {
                    if (plan.left > 0) {
                        if (this.charge) this.charge.left = plan.left;
                        plan.left--;
                        return 1;
                    }
                    if (plan.n === 0) this.charge = null;
                    this.screechOnce();
                    if (plan.n < this.rules.screeches - 1) this.fx.later(4, () => this.special === "screech" && this.fx.anim(this.boss, SEQ.screechStart));
                    plan.n++;
                    plan.left = SCREECH_INTERVAL;
                }
                plan.at = 5;
                return 4;
        }
        this.pillars.length = 0;
        this.fx.anim(this.boss, SEQ.summon);
        return null;
    }

    /** Tiles a pillar shelters: the 2x2 straight behind it, seen from her at the south end. */
    cover(p: Pillar): Tile[] {
        const out: Tile[] = [];
        for (let dx = 0; dx <= 1; dx++) for (let dz = 2; dz < 2 + PILLAR_COVER_DEPTH; dz++) out.push(translate(p.tile, dx, dz));
        return out;
    }

    private screechOnce() {
        this.fx.anim(this.boss, SEQ.screechEnd);
        this.fx.spot(SPOT.screechBoss, this.bossCentre, 125);
        const alive = this.pillars.filter((p) => p.hp > 0);
        const covered = new Set(alive.flatMap((p) => this.cover(p).map(tileKey)));
        const c = this.bossCentre;
        for (let z = ARENA.minZ; z <= ARENA.maxZ; z++)
            for (let x = ARENA.minX; x <= ARENA.maxX; x++) {
                const t = tile(x, z);
                if (!this.open(t) || covered.has(tileKey(t))) continue;
                const distance = Math.abs(x - c.x) + Math.abs(z - c.z);
                if (distance > 30) continue;
                const delay = 5 + 3 * Math.max(0, distance - 2);
                const ticks = Math.floor(delay / CYCLES_PER_TICK);
                if (ticks === 0) this.fx.spot(SPOT.wave, t, 0, delay);
                else this.fx.later(ticks, () => this.fx.spot(SPOT.wave, t, 0, delay % CYCLES_PER_TICK));
            }
        const shelter = alive.filter((p) => this.cover(p).some((t) => sameTile(t, this.player.tile)));
        if (shelter.length === 0) {
            this.hurt(this.rules.screechDamage, "screech", 1);
            this.changeSanity(-this.rules.screechDamage);
        }
        for (const p of alive) p.hp = shelter.includes(p) ? 0 : Math.max(0, p.hp - PILLAR_SCREECH_DAMAGE);
        for (let i = this.pillars.length - 1; i >= 0; i--) if (this.pillars[i].hp <= 0) this.pillars.splice(i, 1);
    }

    /** Back to the real realm, then (unless the next special is close) the bind. */
    private afterSpecial(plan: Plan): number | null {
        switch (plan.at++) {
            case 0:
                this.special = null;
                this.endEnergy();
                return plan.ticks;
            case 1:
                this.inShadow = false;
                this.insaneAt = 0;
                return BIND_AFTER_RETURN;
            case 2: {
                const next = this.rules.specialsAt[this.specialsDone];
                if (next !== undefined && this.boss.hp <= next + BIND_SKIP_MARGIN) {
                    this.nextAttack = this.ticks;
                    return null;
                }
                this.bind();
                return 1;
            }
        }
        return null;
    }

    private bind() {
        this.fx.anim(this.boss, SEQ.summon);
        this.fx.spot(SPOT.bindCast, this.bossCentre, 120);
        this.fx.projectile(this.bossCentre, this.player, SPOT.bindTravel, BIND_LAND, { start: 580, end: 0, delay: 80, travel: 100, angle: 16, progress: 150 });
        const escapes = chebyshev(this.bossCentre, this.player.tile) >= BIND_ESCAPE_RANGE;
        this.chasing = true;
        this.chaseEnds = this.ticks + MELEE_FORM_TICKS;
        this.chaseRunUntil = this.ticks + BIND_LAND + this.rules.chaseRunTicks;
        this.nextAttack = this.ticks + MELEE_RATE;
        this.fx.later(BIND_LAND, () => {
            if (this.dead || this.phase !== "fight" || escapes) return;
            this.fx.message(MESSAGES.bind, "ff3045");
            this.fx.spot(SPOT.bindImpact, this.player, 100);
            this.player.frozenTicks = BIND_TICKS;
        });
    }

    private tickChase() {
        const givesUp = this.mode === "normal" && this.specialsDone >= this.rules.specialsAt.length && this.boss.hp < CHASE_GIVE_UP_HP;
        if (this.ticks >= this.chaseEnds || givesUp) {
            this.chasing = false;
            return;
        }
        if (this.inMelee()) {
            this.chasing = false;
            this.run(newPlan("melee"));
            return;
        }
        if (this.ticks < this.frozenUntil || this.ticks < this.chaseEnds - MELEE_FORM_TICKS + BIND_LAND) return;
        const steps = this.ticks < this.chaseRunUntil ? 2 : 1;
        for (let i = 0; i < steps && !this.inMelee(); i++) this.stepTowardsPlayer();
    }

    private stepTowardsPlayer() {
        const p = this.player.tile;
        const sw = this.boss.tile;
        const tx = p.x < sw.x ? -1 : p.x > sw.x + SIZE - 1 ? 1 : 0;
        const tz = p.z < sw.z ? -1 : p.z > sw.z + SIZE - 1 ? 1 : 0;
        for (const [dx, dz] of [
            [tx, tz],
            [tx, 0],
            [0, tz],
        ]) {
            if (dx === 0 && dz === 0) continue;
            const next = translate(sw, dx, dz);
            if (this.fits(next)) {
                this.boss.tile = next;
                return;
            }
        }
    }

    private fits(sw: Tile): boolean {
        for (let dx = 0; dx < SIZE; dx++) for (let dz = 0; dz < SIZE; dz++) if (!this.open(translate(sw, dx, dz)) || sameTile(translate(sw, dx, dz), this.player.tile)) return false;
        return true;
    }

    /** An ice or binding spell landed: frozen while she chases, and the player's bind breaks. */
    freezeBoss(ticks: number): void {
        if (!this.chasing) return;
        this.frozenUntil = this.ticks + ticks;
        this.player.frozenTicks = 0;
        this.hooks.unbind();
    }

    /**
     * A player hit landing on her. During a special she takes 30% (40% inside the Shadow Realm); a hit
     * that would kill her before the enrage leaves her on 1 and starts it.
     */
    hitBoss(rolled: number): number {
        if (!this.started || this.dead || this.phase === "enraging") return 0;
        let damage = Math.max(0, rolled);
        if (this.special !== null) damage = Math.floor(damage * (this.inShadow ? SPECIAL_DAMAGE_INSIDE : SPECIAL_DAMAGE_OUTSIDE));
        return this.damageBoss(damage);
    }

    private damageBoss(damage: number): number {
        const dealt = Math.min(this.boss.hp, damage);
        if (this.phase !== "enraged" && this.boss.hp - dealt <= 0) {
            const kept = this.boss.hp - 1;
            this.boss.hp = 1;
            this.beginEnrage();
            return kept;
        }
        this.boss.hp -= dealt;
        if (this.boss.hp <= 0) this.die();
        return dealt;
    }

    private beginEnrage() {
        this.phase = "enraging";
        this.interrupt();
        this.special = null;
        this.chasing = false;
        this.charge = null;
        this.seeds.length = 0;
        this.pillars.length = 0;
        for (const s of this.souls) s.dead = true;
        this.souls.length = 0;
        this.canSwitch = false;
        this.fx.later(ENRAGE_HEAL_DELAY, () => {
            if (!this.dead) this.boss.hp = this.rules.enrageHitpoints;
        });
        this.fx.later(ENRAGE_PULL_DELAY, () => {
            if (this.dead) return;
            this.fx.anim(this.boss, SEQ.teleport2);
            this.fx.message(MESSAGES.enrage, "ff289d");
            this.inShadow = true;
        });
        this.fx.later(ENRAGE_ATTACK_DELAY, () => {
            if (this.dead) return;
            this.phase = "enraged";
            this.nextAttack = this.ticks;
        });
    }

    private enragedAttack() {
        this.nextAttack = this.ticks + ENRAGED_RATE;
        const n = this.enragedAttacks++;
        const style: ShotStyle =
            this.mode === "awakened" ? (n % 2 === 0 ? "magic" : "ranged") : Math.floor(n / 2) % 2 === 0 ? "ranged" : "magic";
        this.shot(style, n % 2);
        if (this.mode === "awakened") {
            if (n % 2 === 1) this.summonTentacles(this.fx.random.shuffle([...X_FORMATION]).slice(0, this.fx.random.bool() ? 2 : 3));
        } else this.summonTentacles([this.fx.random.pick(X_FORMATION)]);
    }

    private die() {
        this.phase = "dead";
        this.interrupt();
        this.special = null;
        this.chasing = false;
        this.charge = null;
        this.tentacles.length = 0;
        this.sanity = SANITY_MAX;
        this.inShadow = false;
        this.insaneAt = 0;
        this.fx.anim(this.boss, SEQ.death);
    }
}
