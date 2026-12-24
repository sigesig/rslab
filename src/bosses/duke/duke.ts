import { Protection, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { Range, range } from "../../core/rng.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";

/**
 * Duke Sucellus in the Ghorrock Prison asylum: brew arder-musca poison while he sleeps (mushrooms past
 * the extremities and falling ice, salt among the venting floor, two fermentation vats), feed it to
 * him, then fight: melee with icicles and a slam on the row in front of him, magic outside melee
 * range, a Freezing Gaze every fifth standard attack that only the pillars stop, and gas flares on
 * the vents. Port of the lab server's content/bosses/duke-sucellus, checked against the wiki (Duke
 * Sucellus, Duke Sucellus/Strategies), which also gives the awakened rules the server lacks. Tiles
 * are region-local (region 12132, plane 0), x east and z north.
 */

export type DukeMode = "normal" | "awakened";
export type Phase = "asleep" | "waking" | "fight" | "dying";
export type Ingredient = "arder" | "musca" | "arderPowder" | "muscaPowder" | "salt" | "poison";
export type Mushroom = "arder" | "musca";
export type DamageSource = "vent" | "ice" | "extremity" | "chip" | "slam" | "magic" | "gaze" | "gas" | "bile" | "orb";
export type Side = "west" | "east";

export interface ModeRules {
    readonly hitpoints: number;
    readonly enrageAt: number;
    readonly levels: { attack: number; strength: number; defence: number; magic: number };
    /** Slam on the row in front of him; prayer takes it down to [slamPrayed] (it always hits). */
    readonly slam: Range;
    readonly slamPrayed: number;
    /** The least a bolt that connects does. */
    readonly magicMin: number;
    readonly magicMax: number;
    readonly magicPrayedMax: number;
    readonly gaze: Range;
    readonly gas: Range;
    /** Icicle chip before Protect from Melee, which halves it. */
    readonly chipMax: number;
    /** The poison tolerance meter and what one poison fills of it. */
    readonly meter: number;
    readonly poisonFill: number;
}

export const MODES: Record<DukeMode, ModeRules> = {
    normal: {
        hitpoints: 485,
        enrageAt: 121,
        levels: { attack: 300, strength: 345, defence: 275, magic: 310 },
        slam: range(1, 56),
        slamPrayed: 42,
        magicMin: 19,
        magicMax: 48,
        magicPrayedMax: 28,
        gaze: range(60, 101),
        gas: range(0, 12),
        chipMax: 11,
        meter: 200,
        poisonFill: 125,
    },
    awakened: {
        hitpoints: 1697,
        enrageAt: 440,
        levels: { attack: 435, strength: 500, defence: 316, magic: 465 },
        slam: range(1, 81),
        slamPrayed: 60,
        magicMin: 28,
        magicMax: 71,
        magicPrayedMax: 36,
        gaze: range(72, 121),
        gas: range(25, 27),
        chipMax: 16,
        meter: 370,
        poisonFill: 125,
    },
};

export const SIZE = 7;
export const BOSS_SW = tile(28, 52);
export const PLAYER_START = tile(31, 35);
/** The asylum floor the player walks: the arena between the pillar rows and both corridors, gate to Duke. */
export const ARENA = { minX: 22, maxX: 40, minZ: 34, maxZ: 52 } as const;
export const CORRIDORS: Record<Side, { minX: number; maxX: number }> = { west: { minX: 22, maxX: 24 }, east: { minX: 38, maxX: 40 } };

export const SEQ = {
    asleep: "seq.npc_duke_sucellus01_idle_sleep_01",
    idle: "seq.npc_duke_sucellus01_rig_idle_awake_01",
    melee: "seq.npc_duke_sucellus01_attack_melee_01",
    magic: "seq.npc_duke_sucellus01_magic_attack_01",
    flare: "seq.npc_duke_sucellus01_magic_attack_faster01",
    wake: "seq.npc_duke_sucellus01_wake_up_01",
    gaze: "seq.npc_duke_sucellus01_sight_attack_01",
    death: "seq.npc_duke_sucellus01_death_01",
    reset: "seq.npc_duke_sucellus01_death_reset_01",
    eyeAsleep: "seq.duke_door_eye_01_asleep_idle_01",
    eyeAwake: "seq.duke_door_eye_01_awake_idle_01",
    eyeWake: "seq.duke_door_eye_01_wake_up_01",
    eyeRouse: ["seq.duke_door_eye_01_rouse_01", "seq.duke_door_eye_01_rouse_02", "seq.duke_door_eye_01_rouse_03"],
    eyeDeath: "seq.duke_door_eye_01_death_01",
    vatFill: "seq.qip_cook_hopper_grain",
} as const;

export const SPOT = {
    meleeNpc: "spotanim.vfx_duke_sucellus_attack_melee_spotanim_npc_01",
    icicles: [
        "spotanim.vfx_duke_sucellus_attack_melee_spotanim_tile_01",
        "spotanim.vfx_duke_sucellus_attack_melee_spotanim_tile_02",
        "spotanim.vfx_duke_sucellus_attack_melee_spotanim_tile_03",
        "spotanim.vfx_duke_sucellus_attack_melee_spotanim_tile_04",
    ],
    magic: "spotanim.vfx_duke_sucellus_attack_magic_projectile_01",
    magicImpact: "spotanim.vfx_duke_sucellus_attack_magic_projectile_impact_01",
    spit: "spotanim.projanim_duke_spit_01",
    ventSpawn: "spotanim.spotanim_duke_vent_01_spawn_01",
    ventIdle: "spotanim.spotanim_duke_vent_01_idle_01",
    ventDespawn: "spotanim.spotanim_duke_vent_01_despawn_01",
    iceShadow: "spotanim.gargboss_debris_shadow_120",
    iceLand: "spotanim.enakh_spell_blood_barrage_impact",
    stunned: "spotanim.tob_bloat_stunned",
    freeze: "spotanim.ice_barrage_impact",
    orbWarning: "spotanim.shadow_burst_impact",
    orbBurst: "spotanim.shadow_rush_impact",
    bile: "spotanim.olm_acid_spit",
} as const;

export const MESSAGES = {
    enter: "You enter the Duke's chamber.",
    pickMushroom: "You pick a mushroom.",
    depleted: "There are no mushrooms left to pick.",
    grind: "You grind the mushroom into dust.",
    noPestle: "You need a pestle and mortar to grind this.",
    takePestle: "You take the pestle and mortar.",
    takePickaxe: "You take the pickaxe.",
    noPickaxe: "You need a pickaxe to mine this rock.",
    mineSalt: "You manage to mine some salax salt.",
    mineTired: "You stop mining: the deposit has had five minutes of you.",
    vatNothing: "You have nothing to add to the vat.",
    vatArder: "You add some arder powder to the vat.",
    vatMusca: "You add some musca powder to the vat.",
    vatSalt: "You add some salax salt to the vat.",
    vatFerment: "The mixture in the vat begins to ferment.",
    vatFermenting: "The vat is currently fermenting.",
    vatReady: "A fermentation vat is ready to be emptied.",
    vatReadyCheck: "The vat is ready to be emptied.",
    vatCollect: "You collect some poison from the vat.",
    noPoison: "You don't have any Arder-musca poison to feed to Duke Sucellus.",
    feed: "You feed the poison to Duke Sucellus.",
    feedPowder: "You feed some powder to Duke Sucellus.",
    wake: "Duke Sucellus awakens...",
    frozenInPlace: "You've been frozen in place!",
    gazeWarning: "Duke Sucellus turns his gaze upon you...",
    gazeAvoid: "You manage to avoid Duke Sucellus' gaze.",
    gazeFail: "You failed to avoid Duke Sucellus' gaze.",
    frozen: "You have been frozen!",
    bile: "Duke Sucellus covers you in bile. It slowly drips off your body and onto the floor.",
    dead: "Duke Sucellus has been defeated.",
} as const;

const ATTACK_RATE = 5;
const ENRAGE_RATE = 4;
const GAZE_EVERY = 5;
const GAZE_RESOLVE = 4;
const GAZE_LENGTH = 6;
const GAZE_HIT_DELAY = 1;
const GAZE_FREEZE = 8;
const FIRST_FLARE_AFTER = 8;
/*
 * Measured in Scim.GG's Duke recordings and packet captures (github.com/scimgg/scimgg,
 * docs/encounters/duke-facts-spec.md, MIT): waking up, when each hit lands, the volleys, how long gas
 * lasts, bolt damage, off-row melee, bile and its pools, and the orbs.
 */
/** The awakened four-flare volley launches 0, 3, 5 and 7 ticks after the first. */
const AWAKENED_FLARE_OFFSETS = [0, 3, 5, 7] as const;
/** Normal mode's pair of flares below half health. */
const NORMAL_FLARE_OFFSETS = [0, 3] as const;
/** His magic bolt lands 4 ticks after the windup (leaves at 50 client cycles, arrives at 120). */
const MAGIC_FLIGHT = 4;
/** Away from the row around him, a standard attack is melee 18 times in 55 (no chip, the slam row still checked). */
const OFF_ROW_MELEE = 18 / 55;
const SLAM_DELAY = 2;
/** The last poison shows on his meter a tick after it is fed, and he wakes the tick after that. */
const WAKE_AFTER_FEED = 3;
const WAKE_FIRST_ATTACK = 5;
const DEATH_DROP = 4;
const DEATH_RESET = 19;

const PREP_VENT_INTERVAL = 25;
const PREP_VENT_ACTIVE = { from: 6, to: 11 } as const;
const PREP_VENT_DAMAGE = range(5, 12);
/** A flare reaches its vent 3 ticks after the windup, first burns a tick later, then every 2 until it fades. */
const FIGHT_VENT_SPAWN = 2;
const FLARE_FLIGHT = 3;
const VENT_PULSE = 2;
const FIGHT_VENT_ACTIVE = { from: 2, to: 16 } as const;
/** Gas fades this much sooner from a flare launched enraged, and from the second of a normal pair. */
const VENT_SHORTER = 2;
const VENT_PRAYER_DRAIN = 4;
const ICE_INTERVAL = 2;
const ICE_WINDUP = 4;
const ICE_DAMAGE = range(3, 18);
const ICE_FREEZE = 2;
const SWEEP_INTERVAL = 15;
const SWEEP_STEPS = [
    { delay: 0, base: 44, cones: [1, 3] },
    { delay: 2, base: 40, cones: [2, 1] },
    { delay: 4, base: 48, cones: [3, 2] },
] as const;
const CONE_RESOLVE = 2;
const CONE_LIFESPAN = 4;
const EXTREMITY_DAMAGE = range(30, 70);
const EXTREMITY_FREEZE = 5;
const RESTART = { vents: 15, ice: 4, sweep: 1 } as const;

const POWDER_PER_LEVEL = { offset: 20, step: 10, max: 6 } as const;
const MUSHROOM_PICKS = 8;
const GATHER_TICKS = 3;
const MINING_LIMIT = 500;
const BATCH = 6;
const FERMENT_TICKS = 6;
const POWDER_FILL = 5;

const BILE_FROM = 0.65;
const BILE_CHANCE = 27 / 58;
const BILE_DRIPS = 15;
/** A pool stays 9 ticks and hurts from 1 tick after it drips to the tick it dries, that one included. */
const POOL_TICKS = 9;
const POOL_DAMAGE = range(9, 12);
const POOL_POISON = 2;
const ORB_FROM = 560;
const ORB_EVERY = 12;
/** The warning graphic marks the spawn tile 3 ticks before each orb, the first on the tick he crosses the threshold. */
const ORB_WARNING = 3;
const ORB_DAMAGE = range(25, 27);
const ORB_DRAIN = 8;
const ORB_ROW = 51;
const ORB_X = { min: 26, max: 36 } as const;
const AWAKENED_FLARES_BELOW = 0.76;

/** The south rows of the front pillars and of the salt pillars behind them. */
const PILLAR_ROWS = [52, 48] as const;

/** Vent centres, index = column * 3 + row, columns west to east, rows south to north. */
export const VENTS: readonly Tile[] = [0, 1, 2].flatMap((col) => [0, 1, 2].map((row) => tile(BOSS_SW.x + col * 3, BOSS_SW.z - 10 + row * 4)));
/** Which vents vent together while he sleeps, one group every 25 ticks (wiki image: 1, 2, 3). */
export const PREP_VENT_GROUPS = [
    [2, 4, 6],
    [0, 5, 7],
    [1, 3, 8],
] as const;

export interface Cluster {
    readonly kind: Mushroom;
    readonly at: Tile;
    left: number;
}

export const CLUSTER_TILES: Record<Mushroom, Tile> = { arder: tile(22, 53), musca: tile(40, 53) };
/** Ice never falls on the tile the mushrooms are picked from and the one beside it (wiki). */
const ICE_SAFE: readonly Tile[] = [tile(22, 52), tile(23, 52), tile(40, 52), tile(39, 52)];
/** Salt deposits: 3x1, south-west tile. */
export const SALT_TILES: readonly Tile[] = [tile(25, 48), tile(35, 48)];
/** Fermentation vats: 2x2, south-west tile. */
export const VAT_TILES: readonly Tile[] = [tile(26, 38), tile(35, 38)];
export const PESTLE_TILE = tile(26, 34);
export const PICKAXE_TILE = tile(36, 34);
/** The extremities (prison door eyes): wall x, by cone number and the z the eye sits at. */
export const EYES: { side: Side; x: number; z: number; eye: 1 | 2 | 3 }[] = [
    { side: "west", x: 20, z: 45, eye: 1 },
    { side: "west", x: 20, z: 41, eye: 2 },
    { side: "west", x: 20, z: 49, eye: 3 },
    { side: "east", x: 41, z: 45, eye: 3 },
    { side: "east", x: 41, z: 41, eye: 1 },
    { side: "east", x: 41, z: 49, eye: 2 },
];
export const eyePart = (side: Side, z: number) => `eye:${side}:${z}`;

export type VatStage = "filling" | "fermenting" | "ready";
export interface Vat {
    readonly at: Tile;
    stage: VatStage;
    arderPowder: number;
    muscaPowder: number;
    salt: number;
    readyAt: number;
}

export interface Vent {
    readonly centre: Tile;
    readonly spawned: number;
    readonly from: number;
    readonly to: number;
    readonly prep: boolean;
}

export interface IceFall {
    readonly at: Tile;
    readonly lands: number;
}

export interface Cone {
    readonly side: Side;
    readonly base: number;
    readonly cone: number;
    readonly spawned: number;
}

export interface Orb {
    at: Tile;
    readonly dx: 1 | -1;
}

export type PickaxeTier = "none" | "iron" | "rune" | "dragon" | "crystal";
/** Chance a 3-tick swing gets salt, by pickaxe (guess: the wiki only says a better pickaxe is faster). */
export const PICKAXE_CHANCE: Record<PickaxeTier, number> = { none: 0, iron: 0.3, rune: 0.55, dragon: 0.7, crystal: 0.75 };

export interface DukeHooks {
    /** One of his attacks through the engine's accuracy against the player, for 0..[max]. */
    roll(style: "melee" | "magic", max: number): number;
    /** A spot animation on Duke himself. */
    bossSpot(spot: string): void;
    /** His body's eye opens (true) or closes for the Freezing Gaze. */
    eye(open: boolean): void;
    /** Whether the player is frozen now (a frozen player isn't caught by an extremity again). */
    frozen(): boolean;
    /** The tile the player ran over between two ticks' tiles. */
    between(from: Tile, to: Tile): Tile;
}

const defaultHooks = (fx: Fx): DukeHooks => ({
    roll: (_style, max) => fx.roll(range(0, max)),
    bossSpot: () => {},
    eye: () => {},
    frozen: () => false,
    between: (from, to) => tile(Math.round((from.x + to.x) / 2), Math.round((from.z + to.z) / 2)),
});

type Step = () => void;

const orbStart = (west: boolean) => tile(west ? ORB_X.min : ORB_X.max, ORB_ROW);

export class DukeFight {
    readonly rules: ModeRules;
    readonly boss: SimNpc;
    readonly hooks: DukeHooks;
    phase: Phase = "asleep";
    ticks = 0;
    startedAt = 0;
    kills = 0;
    lastKillTicks = 0;
    meter = 0;
    enraged = false;
    readonly stock: Record<Ingredient, number> = { arder: 0, musca: 0, arderPowder: 0, muscaPowder: 0, salt: 0, poison: 0 };
    pestle = false;
    wallPickaxe = false;
    herblore = 99;
    mining = 99;
    readonly clusters: Record<Mushroom, Cluster>;
    readonly vats: Vat[];
    readonly vents: Vent[] = [];
    readonly ice: IceFall[] = [];
    readonly cones: Cone[] = [];
    readonly orbs: Orb[] = [];
    private orbWarned: { at: number; west: boolean } | null = null;
    /** Bile pools: tile key -> the tick they dry. */
    readonly pools = new Map<string, number>();
    /** Drips of bile still to fall, and the tile the last one left the player on. */
    bile = 0;
    private bileFrom: Tile | null = null;
    private bileStarts = 0;
    gaze: { opened: number; resolved: boolean } | null = null;
    readonly taken: Record<DamageSource, number> = { vent: 0, ice: 0, extremity: 0, chip: 0, slam: 0, magic: 0, gaze: 0, gas: 0, bile: 0, orb: 0 };
    gazes = 0;
    gazesDodged = 0;
    magicHits = 0;
    standardAttacks = 0;
    private nextAttack = 0;
    private sinceGaze = 0;
    private sinceFlare = 0;
    private flareEvery = FIRST_FLARE_AFTER;
    private afterGaze = false;
    private ventGroup = 0;
    private nextVents = PREP_VENT_INTERVAL;
    private nextIce = ICE_INTERVAL;
    private nextSweep = SWEEP_INTERVAL;
    private nextOrb = 0;
    private miningSince = 0;
    private readonly steps: { at: number; run: Step }[] = [];

    constructor(
        private readonly fx: Fx,
        readonly mode: DukeMode,
        /** Whether a tile is asylum floor the player can stand on. */
        private readonly open: (t: Tile) => boolean,
        private readonly player: SimPlayer,
        hooks: Partial<DukeHooks> = {},
    ) {
        this.rules = MODES[mode];
        this.boss = new SimNpc("npc.duke_sucellus_asleep", BOSS_SW, this.rules.hitpoints);
        this.hooks = { ...defaultHooks(fx), ...hooks };
        this.clusters = { arder: { kind: "arder", at: CLUSTER_TILES.arder, left: MUSHROOM_PICKS }, musca: { kind: "musca", at: CLUSTER_TILES.musca, left: MUSHROOM_PICKS } };
        this.vats = VAT_TILES.map((at) => ({ at, stage: "filling", arderPowder: 0, muscaPowder: 0, salt: 0, readyAt: 0 }));
    }

    get started(): boolean {
        return this.phase === "fight";
    }

    get dead(): boolean {
        return this.phase === "dying";
    }

    get attackRate(): number {
        return this.enraged ? ENRAGE_RATE : ATTACK_RATE;
    }

    get feedsNeeded(): number {
        return Math.ceil((this.rules.meter - this.meter) / this.rules.poisonFill);
    }

    /** No magic hit, slam, gaze or gas this kill. */
    get perfect(): boolean {
        return this.magicHits === 0 && this.taken.slam === 0 && this.taken.gaze === 0 && this.taken.gas === 0;
    }

    private later(ticks: number, run: Step) {
        this.steps.push({ at: this.ticks + ticks, run });
    }

    /** Whether [t] touches his 7x7, corners included: where he chooses melee. */
    inMelee(t: Tile = this.player.tile): boolean {
        const sw = this.boss.tile;
        const dx = t.x < sw.x ? sw.x - t.x : t.x > sw.x + SIZE - 1 ? t.x - (sw.x + SIZE - 1) : 0;
        const dz = t.z < sw.z ? sw.z - t.z : t.z > sw.z + SIZE - 1 ? t.z - (sw.z + SIZE - 1) : 0;
        return Math.max(dx, dz) === 1;
    }

    /** The row his slam lands on: the tiles straight in front of him. */
    inFront(t: Tile = this.player.tile): boolean {
        return t.z === this.boss.tile.z - 1 && t.x >= this.boss.tile.x && t.x < this.boss.tile.x + SIZE;
    }

    /** Only the row directly south of a pillar hides from his gaze; a step further back is caught. */
    behindPillar(t: Tile = this.player.tile): boolean {
        const west = this.boss.tile.x;
        const east = west + SIZE - 1;
        const column = (t.x >= west - 2 && t.x <= west - 1) || (t.x >= east + 1 && t.x <= east + 2);
        return column && PILLAR_ROWS.some((z) => t.z === z - 1);
    }

    tick(): void {
        this.ticks++;
        const due = this.steps.filter((s) => s.at <= this.ticks);
        for (const step of due) this.steps.splice(this.steps.indexOf(step), 1);
        for (const step of due) step.run();
        this.tickVents();
        this.tickIce();
        this.tickCones();
        this.tickPools();
        this.tickOrbs();
        this.tickVats();
        if (this.phase === "asleep") this.tickHazardClocks();
        if (this.phase === "fight") this.tickFight();
    }

    // ---- poison brewing ----

    /** Picks one mushroom from a cluster; returns ticks to the next pick, or 0 when there is nothing left. */
    pick(kind: Mushroom): number {
        const cluster = this.clusters[kind];
        if (cluster.left <= 0) {
            this.fx.message(MESSAGES.depleted);
            return 0;
        }
        cluster.left--;
        this.stock[kind]++;
        this.fx.message(MESSAGES.pickMushroom);
        return cluster.left > 0 ? GATHER_TICKS : 0;
    }

    grind(kind: Mushroom): boolean {
        if (this.stock[kind] <= 0) return false;
        if (!this.pestle) {
            this.fx.message(MESSAGES.noPestle);
            return false;
        }
        const amount = Math.max(1, Math.min(POWDER_PER_LEVEL.max, Math.floor((this.herblore - POWDER_PER_LEVEL.offset) / POWDER_PER_LEVEL.step)));
        this.stock[kind]--;
        this.stock[kind === "arder" ? "arderPowder" : "muscaPowder"] += amount;
        this.fx.message(MESSAGES.grind);
        return true;
    }

    takeTool(tool: "pestle" | "pickaxe"): void {
        if (tool === "pestle") this.pestle = true;
        else this.wallPickaxe = true;
        this.fx.message(tool === "pestle" ? MESSAGES.takePestle : MESSAGES.takePickaxe);
    }

    saltYield(): number {
        return this.mining >= 80 ? 6 : this.mining >= 75 ? 5 : this.mining >= 70 ? 4 : 3;
    }

    startMining(): void {
        this.miningSince = this.ticks;
    }

    /** One pickaxe swing at a salt deposit; returns ticks to the next swing, or 0 to stop. */
    mine(pickaxe: PickaxeTier): number {
        if (pickaxe === "none") {
            this.fx.message(MESSAGES.noPickaxe);
            return 0;
        }
        if (this.ticks - this.miningSince >= MINING_LIMIT) {
            this.fx.message(MESSAGES.mineTired);
            return 0;
        }
        if (this.fx.random.next() < PICKAXE_CHANCE[pickaxe]) {
            this.stock.salt += this.saltYield();
            this.fx.message(MESSAGES.mineSalt);
        }
        return GATHER_TICKS;
    }

    fillVat(index: number): void {
        const vat = this.vats[index];
        if (vat.stage === "fermenting") return this.fx.message(MESSAGES.vatFermenting);
        if (vat.stage === "ready") return this.fx.message(MESSAGES.vatReadyCheck);
        let added = 0;
        const deposit = (have: Ingredient, into: "arderPowder" | "muscaPowder" | "salt", text: string) => {
            const amount = Math.min(BATCH - vat[into], this.stock[have]);
            if (amount <= 0) return;
            this.stock[have] -= amount;
            vat[into] += amount;
            added += amount;
            this.fx.message(text);
        };
        deposit("arderPowder", "arderPowder", MESSAGES.vatArder);
        deposit("muscaPowder", "muscaPowder", MESSAGES.vatMusca);
        deposit("salt", "salt", MESSAGES.vatSalt);
        if (vat.arderPowder >= BATCH && vat.muscaPowder >= BATCH && vat.salt >= BATCH) {
            vat.stage = "fermenting";
            vat.readyAt = this.ticks + FERMENT_TICKS + 1;
            this.fx.message(MESSAGES.vatFerment);
        } else if (added === 0) this.fx.message(MESSAGES.vatNothing);
    }

    checkVat(index: number): string {
        const vat = this.vats[index];
        if (vat.stage === "fermenting") return MESSAGES.vatFermenting;
        if (vat.stage === "ready") return MESSAGES.vatReadyCheck;
        return `Musca powder: ${vat.muscaPowder} / ${BATCH}, arder powder: ${vat.arderPowder} / ${BATCH}, salax salt: ${vat.salt} / ${BATCH}`;
    }

    collectVat(index: number): void {
        const vat = this.vats[index];
        if (vat.stage !== "ready") return;
        vat.stage = "filling";
        vat.arderPowder = vat.muscaPowder = vat.salt = 0;
        this.stock.poison++;
        this.fx.message(MESSAGES.vatCollect);
    }

    /** Ticks left fermenting, for the vat's bar. */
    fermentLeft(index: number): number {
        const vat = this.vats[index];
        return vat.stage === "fermenting" ? Math.max(0, vat.readyAt - 1 - this.ticks) : 0;
    }

    private tickVats() {
        for (const vat of this.vats) {
            if (vat.stage !== "fermenting" || this.ticks < vat.readyAt) continue;
            vat.stage = "ready";
            this.fx.message(MESSAGES.vatReady, "229628");
        }
    }

    /** Feeds him a poison (or, without one, a powder); the last one wakes him. */
    feed(): void {
        if (this.phase !== "asleep") return;
        if (this.stock.poison > 0) {
            this.stock.poison--;
            this.meter = Math.min(this.rules.meter, this.meter + this.rules.poisonFill);
            this.fx.message(MESSAGES.feed);
        } else if (this.stock.arderPowder > 0 || this.stock.muscaPowder > 0) {
            this.stock[this.stock.arderPowder > 0 ? "arderPowder" : "muscaPowder"]--;
            this.meter = Math.min(this.rules.meter, this.meter + POWDER_FILL);
            this.fx.message(MESSAGES.feedPowder);
        } else {
            this.fx.message(MESSAGES.noPoison);
            return;
        }
        if (this.meter >= this.rules.meter) this.wake();
    }

    private wake() {
        this.phase = "waking";
        this.clusters.arder.left = this.clusters.musca.left = MUSHROOM_PICKS;
        this.later(WAKE_AFTER_FEED, () => {
            this.phase = "fight";
            this.fx.message(MESSAGES.wake, "ff289d");
            this.fx.anim(this.boss, SEQ.wake);
            this.startedAt = this.ticks;
            this.boss.hp = this.rules.hitpoints;
            this.enraged = false;
            this.standardAttacks = this.sinceGaze = this.sinceFlare = 0;
            this.flareEvery = FIRST_FLARE_AFTER;
            this.afterGaze = false;
            this.nextAttack = this.ticks + WAKE_FIRST_ATTACK;
            this.nextOrb = 0;
            this.orbWarned = null;
            this.magicHits = 0;
            for (const key of Object.keys(this.taken) as DamageSource[]) this.taken[key] = 0;
            this.gazes = this.gazesDodged = 0;
            for (const eye of EYES) this.fx.animLoc(eyePart(eye.side, eye.z), SEQ.eyeWake);
        });
    }

    // ---- hazards while he sleeps ----

    private tickHazardClocks() {
        if (this.ticks >= this.nextVents) {
            for (const index of PREP_VENT_GROUPS[this.ventGroup % PREP_VENT_GROUPS.length]) this.spawnVent(VENTS[index], true);
            this.ventGroup++;
            this.nextVents = this.ticks + PREP_VENT_INTERVAL;
        }
        if (this.ticks >= this.nextIce) {
            for (const side of ["west", "east"] as const) this.dropIce(side);
            this.nextIce = this.ticks + ICE_INTERVAL;
        }
        if (this.ticks >= this.nextSweep) {
            for (const step of SWEEP_STEPS) {
                const fire = () => {
                    if (this.phase !== "asleep") return;
                    this.spawnCone("west", step.base, step.cones[0]);
                    this.spawnCone("east", step.base, step.cones[1]);
                };
                if (step.delay === 0) fire();
                else this.later(step.delay, fire);
            }
            this.nextSweep = this.ticks + SWEEP_INTERVAL;
        }
    }

    private spawnVent(centre: Tile, prep: boolean, shorter = 0) {
        const active = prep ? PREP_VENT_ACTIVE : FIGHT_VENT_ACTIVE;
        const old = this.vents.findIndex((v) => sameTile(v.centre, centre));
        if (old >= 0) this.vents.splice(old, 1);
        this.vents.push({ centre, spawned: this.ticks, from: this.ticks + active.from, to: this.ticks + active.to - shorter, prep });
        this.fx.spot(SPOT.ventSpawn, centre, 0, prep ? 120 : 30);
    }

    private tickVents() {
        for (const vent of [...this.vents]) {
            const age = this.ticks - vent.spawned;
            const span = vent.to - vent.spawned;
            if (this.ticks > vent.to) {
                this.vents.splice(this.vents.indexOf(vent), 1);
                continue;
            }
            if (age === span) this.fx.spot(SPOT.ventDespawn, vent.centre);
            else if (this.ticks >= vent.from && (this.ticks - vent.from) % 2 === 0) this.fx.spot(SPOT.ventIdle, vent.centre);
            const pulses = vent.prep ? this.ticks >= vent.from : this.pulses(vent);
            if (!vent.prep && pulses) this.fx.sound("synth.cave_bubble_2", vent.centre);
            if (!pulses || chebyshev(vent.centre, this.player.tile) > 1 || !this.player.alive) continue;
            this.player.drain("prayer", VENT_PRAYER_DRAIN);
            if (vent.prep) this.hurt(this.fx.roll(PREP_VENT_DAMAGE), "vent", 1);
            else this.hurt(this.fx.roll(this.rules.gas), "gas");
        }
    }

    /** Whether a flare's gas burns this tick. */
    private pulses(vent: Vent): boolean {
        return this.ticks >= vent.from && this.ticks < vent.to && (this.ticks - vent.from) % VENT_PULSE === 0;
    }

    /** Whether gas is coming out of a vent over [t] now. */
    gassed(t: Tile): boolean {
        return this.vents.some((v) => this.ticks >= v.from && chebyshev(v.centre, t) <= 1);
    }

    /** The corridor tiles ice falls on: the corridor north of its stairs, except the two mushroom tiles. */
    iceTiles(side: Side): Tile[] {
        const { minX, maxX } = CORRIDORS[side];
        const tiles: Tile[] = [];
        for (let x = minX; x <= maxX; x++)
            for (let z = 38; z <= 52; z++) {
                const t = tile(x, z);
                if (this.open(t) && !ICE_SAFE.some((s) => sameTile(s, t))) tiles.push(t);
            }
        return tiles;
    }

    private dropIce(side: Side) {
        const tiles = this.iceTiles(side);
        if (tiles.length === 0) return;
        const at = this.fx.random.pick(tiles);
        this.ice.push({ at, lands: this.ticks + ICE_WINDUP });
        this.fx.spot(SPOT.iceShadow, at);
    }

    private tickIce() {
        for (const fall of [...this.ice]) {
            if (this.ticks < fall.lands) continue;
            this.ice.splice(this.ice.indexOf(fall), 1);
            this.fx.spot(SPOT.iceLand, fall.at);
            if (!sameTile(fall.at, this.player.tile) || !this.player.alive) continue;
            this.fx.message(MESSAGES.frozenInPlace, "ff3045");
            this.fx.spot(SPOT.stunned, this.player, 124);
            this.freeze(ICE_FREEZE);
            this.hurt(this.fx.roll(ICE_DAMAGE), "ice", 1);
        }
    }

    /** Where an extremity's gaze lands: its corridor, three rows across from the eye. */
    coneTiles(c: { side: Side; base: number }): Tile[] {
        const { minX, maxX } = CORRIDORS[c.side];
        const tiles: Tile[] = [];
        for (let x = minX; x <= maxX; x++) for (let z = c.base + 1; z <= c.base + 3; z++) tiles.push(tile(x, z));
        return tiles;
    }

    private spawnCone(side: Side, base: number, cone: number) {
        this.cones.push({ side, base, cone, spawned: this.ticks });
        const part = eyePart(side, base + 1);
        this.fx.animLoc(part, SEQ.eyeRouse[cone - 1]);
        this.later(CONE_LIFESPAN + 1, () => this.fx.animLoc(part, this.phase === "fight" ? SEQ.eyeAwake : SEQ.eyeAsleep));
    }

    private tickCones() {
        for (const cone of [...this.cones]) {
            const age = this.ticks - cone.spawned;
            if (age >= CONE_LIFESPAN) {
                this.cones.splice(this.cones.indexOf(cone), 1);
                continue;
            }
            if (age !== CONE_RESOLVE || this.player.frozenTicks > 0 || this.hooks.frozen() || !this.player.alive) continue;
            if (!this.coneTiles(cone).some((t) => sameTile(t, this.player.tile))) continue;
            this.fx.message(MESSAGES.frozenInPlace, "ff3045");
            this.fx.spot(SPOT.stunned, this.player, 124);
            this.fx.spot(SPOT.freeze, this.player);
            this.freeze(EXTREMITY_FREEZE);
            this.player.drain("prayer", Math.floor(this.player.stats.prayer / 4));
            this.hurt(this.fx.roll(EXTREMITY_DAMAGE), "extremity", 1);
        }
    }

    // ---- the fight ----

    private tickFight() {
        if (!this.enraged && this.boss.hp <= this.rules.enrageAt) this.enraged = true;
        if (this.mode === "awakened" && this.boss.hp <= ORB_FROM) {
            if (this.nextOrb === 0) this.nextOrb = this.ticks + ORB_WARNING;
            if (!this.orbWarned && this.ticks >= this.nextOrb - ORB_WARNING) {
                const west = this.fx.random.next() < 0.5;
                this.orbWarned = { at: this.nextOrb, west };
                this.fx.spot(SPOT.orbWarning, orbStart(west));
            }
            if (this.orbWarned && this.ticks >= this.orbWarned.at) {
                this.spawnOrb(this.orbWarned.west);
                this.orbWarned = null;
                this.nextOrb = this.ticks + ORB_EVERY;
            }
        }
        if (this.ticks < this.nextAttack || !this.player.alive) return;
        if (this.sinceGaze >= GAZE_EVERY) return this.freezingGaze();
        if (!this.afterGaze && this.sinceFlare >= this.flareEvery) return this.gasFlares();
        this.afterGaze = false;
        this.standardAttack();
    }

    private standardAttack() {
        this.standardAttacks++;
        this.sinceGaze++;
        this.sinceFlare++;
        this.nextAttack = this.ticks + this.attackRate;
        if (this.inMelee() || this.fx.random.next() < OFF_ROW_MELEE) this.meleeAttack();
        else this.magicAttack();
    }

    private meleeAttack() {
        this.fx.anim(this.boss, SEQ.melee);
        this.hooks.bossSpot(SPOT.meleeNpc);
        for (let i = 0; i < SIZE; i++) {
            const fromEdge = Math.min(i, SIZE - 1 - i);
            this.fx.spot(SPOT.icicles[Math.min(fromEdge, SPOT.icicles.length - 1)], translate(this.boss.tile, i, -1));
        }
        if (this.inMelee()) {
            const rolled = this.hooks.roll("melee", this.rules.chipMax);
            this.hurt(this.player.protects("melee") ? Math.floor(rolled / 2) : rolled, "chip", 0, "melee");
        }
        this.later(SLAM_DELAY, () => {
            if (this.phase !== "fight" || !this.inFront()) return;
            const damage = this.fx.roll(this.rules.slam);
            const prayed = this.player.protects("melee") ? Math.floor((damage * this.rules.slamPrayed) / this.rules.slam.max) : damage;
            this.hurt(prayed, "slam", 0, "melee");
        });
    }

    private magicAttack() {
        this.fx.anim(this.boss, SEQ.magic);
        this.fx.projectile(this.boss, this.player, SPOT.magic, MAGIC_FLIGHT, { start: 350, end: 100, delay: 50, travel: 70, angle: 5, progress: 32 });
        const damage = this.boltDamage();
        this.later(MAGIC_FLIGHT, () => {
            if (this.phase !== "fight") return;
            if (damage > 0) {
                this.fx.spot(SPOT.magicImpact, this.player);
                this.fx.sound("synth.dt2_duke_magic_impact_03");
                this.magicHits++;
            }
            this.hurt(damage, "magic", 0, "magic");
        });
    }

    /** A bolt that connects does the lower of two rolls between its bounds; prayer scales it to its own maximum. */
    private boltDamage(): number {
        const { magicMin, magicMax, magicPrayedMax } = this.rules;
        const prayed = this.player.protects("magic");
        if (this.hooks.roll("magic", magicMax) <= 0) return 0;
        const bounds = range(magicMin, magicMax);
        const damage = Math.min(this.fx.roll(bounds), this.fx.roll(bounds));
        return prayed ? Math.floor((damage * magicPrayedMax) / magicMax) : damage;
    }

    private freezingGaze() {
        this.sinceGaze = 0;
        this.afterGaze = true;
        this.gazes++;
        this.nextAttack = this.ticks + Math.max(this.attackRate, GAZE_LENGTH);
        this.fx.anim(this.boss, SEQ.gaze);
        this.fx.sound("synth.dt2_duke_sight_attack_charge_01");
        this.fx.message(MESSAGES.gazeWarning, "a53fff");
        this.gaze = { opened: this.ticks, resolved: false };
        this.hooks.eye(true);
        this.later(GAZE_RESOLVE, () => {
            if (this.phase !== "fight" || !this.gaze) return;
            this.gaze.resolved = true;
            if (this.behindPillar()) {
                this.gazesDodged++;
                this.fx.message(MESSAGES.gazeAvoid, "229628");
                this.fx.sound("synth.ice_barrage_impact");
                return;
            }
            this.fx.message(MESSAGES.gazeFail, "ff3045");
            this.fx.spot(SPOT.freeze, this.player);
            this.freeze(GAZE_FREEZE);
            this.later(1, () => this.fx.message(MESSAGES.frozen, "ef1020"));
            this.hurt(this.fx.roll(this.rules.gaze), "gaze", GAZE_HIT_DELAY);
        });
        this.later(GAZE_LENGTH, () => {
            this.gaze = null;
            this.hooks.eye(false);
        });
    }

    /** The vent a flare goes for: the nearest one not smoking already, on a tie the northern, then the western. */
    targetVent(t: Tile = this.player.tile): Tile {
        const smoking = (vent: Tile) => this.vents.some((v) => sameTile(v.centre, vent) && this.ticks > v.spawned && this.ticks < v.to);
        const away = (vent: Tile) => (vent.x - t.x) ** 2 + (vent.z - t.z) ** 2;
        const free = VENTS.filter((vent) => !smoking(vent));
        return (free.length > 0 ? free : [...VENTS]).sort((a, b) => away(a) - away(b) || b.z - a.z || a.x - b.x)[0];
    }

    private flareCount(): number {
        const share = this.boss.hp / this.boss.maxHp;
        if (this.mode === "awakened") return share < AWAKENED_FLARES_BELOW ? 4 : 1;
        return share < 0.5 ? 2 : 1;
    }

    private gasFlares() {
        const share = this.boss.hp / this.boss.maxHp;
        this.sinceFlare = 0;
        this.flareEvery = share > 0.75 ? 5 : this.enraged ? 3 : 4;
        const count = this.flareCount();
        const offsets = this.mode === "awakened" ? AWAKENED_FLARE_OFFSETS : NORMAL_FLARE_OFFSETS;
        for (let i = 0; i < count; i++) {
            const cast = () => {
                if (this.phase !== "fight") return;
                this.fx.anim(this.boss, SEQ.flare);
                this.fx.sound("synth.akd_xamphur_magic_attack");
                const vent = this.targetVent();
                this.fx.projectile(translate(this.boss.tile, 3, 1), vent, SPOT.spit, FLARE_FLIGHT, { start: 350, end: 0, delay: 20, travel: 70, angle: 5, progress: 32 });
                const shorter = (this.enraged ? VENT_SHORTER : 0) + (this.mode === "normal" && i > 0 ? VENT_SHORTER : 0);
                this.later(FIGHT_VENT_SPAWN, () => this.phase === "fight" && this.spawnVent(vent, false, shorter));
            };
            if (i === 0) cast();
            else this.later(offsets[i], cast);
        }
        if (count === 1) {
            this.nextAttack = this.ticks + this.attackRate;
            return;
        }
        // After a volley's last flare his next action (bile or a standard attack) comes a tick early; bile then waits a full attack.
        const next = offsets[count - 1] + this.attackRate - 1;
        this.nextAttack = this.ticks + next;
        if (this.mode === "awakened" && share < BILE_FROM && this.fx.random.next() < BILE_CHANCE) {
            this.nextAttack += this.attackRate;
            this.later(next, () => this.phase === "fight" && this.spitBile());
        }
    }

    /** Covers the player in bile, which starts to drip the next tick. */
    private spitBile() {
        this.bile = BILE_DRIPS;
        this.bileStarts = this.ticks + 1;
        this.bileFrom = null;
        this.fx.message(MESSAGES.bile);
        this.fx.anim(this.boss, SEQ.flare);
        this.fx.sound("synth.bane_tolna_spit");
        this.fx.projectile(translate(this.boss.tile, 3, 1), this.player, SPOT.bile, 2, { start: 130, end: 160, delay: 32, travel: 19, progress: 32 });
    }

    private tickPools() {
        const here = this.player.tile;
        if (this.player.alive && this.pools.has(tileKey(here))) {
            this.hurt(this.fx.roll(POOL_DAMAGE), "bile");
            this.player.poison = Math.max(this.player.poison, POOL_POISON);
        }
        for (const [key, dries] of [...this.pools]) if (this.ticks >= dries) this.pools.delete(key);
        if (!this.player.alive || this.bile <= 0 || this.ticks < this.bileStarts) return;
        this.bile--;
        const from = this.bileFrom;
        if (from && chebyshev(from, here) === 2) this.drip(this.hooks.between(from, here));
        this.drip(here);
        this.bileFrom = here;
    }

    /** A pool already there keeps its own time. */
    private drip(at: Tile) {
        const key = tileKey(at);
        if (!this.pools.has(key)) this.pools.set(key, this.ticks + POOL_TICKS);
    }

    private spawnOrb(west: boolean) {
        const at = orbStart(west);
        this.orbs.push({ at, dx: west ? 1 : -1 });
        this.fx.spot(SPOT.orbBurst, at);
        this.fx.sound("synth.toa_path_of_het_orb_spawn_01", at);
    }

    /** An orb that ended last tick on the player's tile bursts on them; the others roll a tile on. */
    private tickOrbs() {
        for (const orb of [...this.orbs]) {
            const next = translate(orb.at, orb.dx, 0);
            const hit = this.player.alive && sameTile(orb.at, this.player.tile);
            if (!hit && next.x >= ORB_X.min && next.x <= ORB_X.max) {
                orb.at = next;
                continue;
            }
            this.orbs.splice(this.orbs.indexOf(orb), 1);
            this.fx.spot(SPOT.orbBurst, orb.at);
            this.fx.sound("synth.shadow_rush_impact", next);
            if (!hit) continue;
            this.hurt(this.fx.roll(ORB_DAMAGE), "orb");
            for (const stat of ["attack", "strength", "defence", "ranged", "magic", "prayer"] as const) this.player.drain(stat, ORB_DRAIN);
        }
    }

    /** The player hit him for [rolled]; returns what he takes. */
    hitBoss(rolled: number): number {
        if (this.phase !== "fight") return 0;
        const dealt = Math.min(this.boss.hp, Math.max(0, rolled));
        this.boss.hp -= dealt;
        if (this.boss.hp <= 0) this.die();
        return dealt;
    }

    private die() {
        this.phase = "dying";
        this.kills++;
        this.fx.cancelHits();
        this.lastKillTicks = this.ticks - this.startedAt;
        this.vents.length = 0;
        this.orbs.length = 0;
        this.orbWarned = null;
        this.bile = 0;
        this.gaze = null;
        this.hooks.eye(false);
        this.steps.length = 0;
        this.fx.anim(this.boss, SEQ.death);
        for (const eye of EYES) this.fx.animLoc(eyePart(eye.side, eye.z), SEQ.eyeDeath);
        this.later(DEATH_DROP, () => this.fx.message(`${MESSAGES.dead} Kill time ${formatTicks(this.lastKillTicks)}.`, "ff981f"));
        this.later(DEATH_DROP + DEATH_RESET, () => {
            this.phase = "asleep";
            this.meter = 0;
            this.boss.hp = this.rules.hitpoints;
            this.fx.anim(this.boss, SEQ.reset);
            for (const eye of EYES) this.fx.animLoc(eyePart(eye.side, eye.z), SEQ.eyeAsleep);
            this.nextVents = this.ticks + RESTART.vents;
            this.nextIce = this.ticks + RESTART.ice;
            this.nextSweep = this.ticks + RESTART.sweep;
        });
    }

    private freeze(ticks: number) {
        this.player.frozenTicks = Math.max(this.player.frozenTicks, ticks);
    }

    private hurt(damage: number, source: DamageSource, delay = 0, need?: Protection) {
        if (damage <= 0 && source !== "magic") return;
        this.taken[source] += Math.max(0, damage);
        this.fx.hazard(this.player, damage, delay, source, need);
    }
}

export const formatTicks = (ticks: number) => {
    const seconds = Math.round(ticks * 0.6);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

export const inArena = (t: Tile) => t.x >= ARENA.minX && t.x <= ARENA.maxX && t.z >= ARENA.minZ && t.z <= ARENA.maxZ;
