import { Protection, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { Range, range } from "../../core/rng.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";

/**
 * The Doom of Mokhaiotl, a delve boss: every kill opens a burrow hole one delve level deeper, where it comes back
 * with more hitpoints and more mechanics, up to level 8, after which deep delves repeat level 8. Port of the lab
 * server's content/bosses/doom-of-mokhaiotl (projectile shapes and timings), checked against the OSRS Wiki (Doom of
 * Mokhaiotl, Doom of Mokhaiotl/Strategies), which wins where the two differ, and against the packet captures and
 * recordings Scim.GG measured (docs/encounters/doom-facts-spec.md, MIT), which win over both for ticks and tiles.
 * Tiles are region-local (region 14180, plane 0), x east and z north. Guessed numbers are listed in
 * docs/DEVELOPMENT.md under the Doom.
 */

export type OrbStyle = "magic" | "ranged" | "melee";
export type Form = "fight" | "shielded" | "burrowed";
export type LarvaKind = "plain" | "praysMelee" | "praysMissiles" | "praysMagic" | "melee" | "magic" | "ranged" | "giantMagic" | "giantRanged";

export const PROTECTION: Record<OrbStyle, Protection> = { melee: "melee", ranged: "missiles", magic: "magic" };

export interface AcidSpread {
    /** Tiles splattered per damaging hit. */
    readonly bleeds: number;
}

export interface Delve {
    readonly level: number;
    readonly hitpoints: number;
    readonly attackSpeed: number;
    readonly orbMax: number;
    /** Client cycles a standard orb flies after its 55-cycle launch. */
    readonly orbTravel: number;
    /** Red melee orbs join magic and ranged (delve 2+). */
    readonly meleeOrbs: boolean;
    /** Orbs the rock throw's debris fires after it lands. */
    readonly rockShots: number;
    readonly debris: Range;
    /** Hardest orb it fires while burrowed (car phase). */
    readonly burrowedMax: number;
    readonly beam: number;
    /** Ticks a melee punish pushes the Doom's next attack back. */
    readonly punishDelay: number;
    readonly slams: number;
    /** The earthen shield walks at half speed (delves 1-2). */
    readonly shieldCrawls: boolean;
    readonly larvae: "plain" | "single" | "coloured";
    readonly acid: AcidSpread | null;
    /** Ticks between shield-phase larvae, or null for no shield phase. */
    readonly shieldLarvaRate: Range | null;
    readonly larvaCount: number;
    readonly burrowRocks: Range;
    readonly trample: number;
    readonly carSlams: number;
    /** Client cycles the rock debris' first follow-up orb flies (each later one 30 more). */
    readonly shotTravel: number;
    /** Tiles the burrowed Doom moves a tick. */
    readonly rushSpeed: number;
    readonly doubleRock: boolean;
    readonly giantLarva: boolean;
    /** The burrow drops a rock on the Doom's own centre (not at 8+). */
    readonly centreRock: boolean;
}

/**
 * Per delve level. Hitpoints, attack speed, orb max hits (where the infobox gives one), beam, shockwave slams,
 * trample and punish delay are the wiki's; orb travel, debris counts, burrow rocks, larva rates and rush speeds the
 * server port's.
 */
export const DELVES: readonly Delve[] = [
    { level: 1, hitpoints: 525, attackSpeed: 6, orbMax: 47, orbTravel: 150, meleeOrbs: false, rockShots: 1, debris: range(7, 8), burrowedMax: 0, beam: 60, punishDelay: 8, slams: 1, shieldCrawls: true, larvae: "plain", acid: null, shieldLarvaRate: null, larvaCount: 1, burrowRocks: range(25, 29), trample: 10, carSlams: 0, shotTravel: 90, rushSpeed: 4, doubleRock: false, giantLarva: false, centreRock: true },
    { level: 2, hitpoints: 550, attackSpeed: 6, orbMax: 50, orbTravel: 150, meleeOrbs: true, rockShots: 2, debris: range(10, 12), burrowedMax: 0, beam: 60, punishDelay: 8, slams: 1, shieldCrawls: true, larvae: "single", acid: null, shieldLarvaRate: null, larvaCount: 1, burrowRocks: range(25, 29), trample: 10, carSlams: 0, shotTravel: 90, rushSpeed: 4, doubleRock: false, giantLarva: false, centreRock: true },
    { level: 3, hitpoints: 575, attackSpeed: 5, orbMax: 50, orbTravel: 120, meleeOrbs: true, rockShots: 2, debris: range(12, 15), burrowedMax: 0, beam: 60, punishDelay: 7, slams: 2, shieldCrawls: false, larvae: "single", acid: { bleeds: 2 }, shieldLarvaRate: range(7, 9), larvaCount: 1, burrowRocks: range(25, 29), trample: 10, carSlams: 0, shotTravel: 90, rushSpeed: 4, doubleRock: false, giantLarva: false, centreRock: true },
    { level: 4, hitpoints: 600, attackSpeed: 5, orbMax: 53, orbTravel: 120, meleeOrbs: true, rockShots: 3, debris: range(15, 18), burrowedMax: 0, beam: 80, punishDelay: 7, slams: 2, shieldCrawls: false, larvae: "coloured", acid: { bleeds: 3 }, shieldLarvaRate: range(7, 9), larvaCount: 1, burrowRocks: range(25, 29), trample: 10, carSlams: 0, shotTravel: 90, rushSpeed: 4, doubleRock: false, giantLarva: false, centreRock: true },
    { level: 5, hitpoints: 625, attackSpeed: 5, orbMax: 53, orbTravel: 90, meleeOrbs: true, rockShots: 3, debris: range(17, 20), burrowedMax: 0, beam: 80, punishDelay: 7, slams: 3, shieldCrawls: false, larvae: "coloured", acid: { bleeds: 3 }, shieldLarvaRate: range(5, 7), larvaCount: 2, burrowRocks: range(25, 29), trample: 10, carSlams: 0, shotTravel: 90, rushSpeed: 4, doubleRock: false, giantLarva: false, centreRock: true },
    { level: 6, hitpoints: 650, attackSpeed: 5, orbMax: 57, orbTravel: 90, meleeOrbs: true, rockShots: 3, debris: range(18, 21), burrowedMax: 55, beam: 99, punishDelay: 7, slams: 3, shieldCrawls: false, larvae: "coloured", acid: { bleeds: 3 }, shieldLarvaRate: range(5, 7), larvaCount: 2, burrowRocks: range(21, 23), trample: 20, carSlams: 3, shotTravel: 90, rushSpeed: 4, doubleRock: false, giantLarva: false, centreRock: true },
    { level: 7, hitpoints: 650, attackSpeed: 4, orbMax: 57, orbTravel: 90, meleeOrbs: true, rockShots: 3, debris: range(20, 24), burrowedMax: 56, beam: 99, punishDelay: 6, slams: 4, shieldCrawls: false, larvae: "coloured", acid: { bleeds: 3 }, shieldLarvaRate: range(4, 6), larvaCount: 2, burrowRocks: range(22, 23), trample: 30, carSlams: 3, shotTravel: 30, rushSpeed: 6, doubleRock: false, giantLarva: false, centreRock: true },
    { level: 8, hitpoints: 675, attackSpeed: 4, orbMax: 65, orbTravel: 90, meleeOrbs: true, rockShots: 3, debris: range(22, 26), burrowedMax: 58, beam: 99, punishDelay: 6, slams: 5, shieldCrawls: false, larvae: "coloured", acid: { bleeds: 4 }, shieldLarvaRate: range(4, 6), larvaCount: 1, burrowRocks: range(15, 16), trample: 40, carSlams: 3, shotTravel: 30, rushSpeed: 8, doubleRock: true, giantLarva: true, centreRock: false },
];

/** Delve 9 and deeper: level 8's mechanics on 625 hitpoints (wiki). */
export const DEEP_LEVEL = 9;
export const DEEP_HITPOINTS = 625;
export const delveOf = (level: number): Delve => (level >= DEEP_LEVEL ? { ...DELVES[7], level, hitpoints: DEEP_HITPOINTS, burrowedMax: 60 } : DELVES[Math.max(1, level) - 1]);
/** Wiki: combat level 558 at delve 1, 50 more each level up to 908. */
export const combatLevelOf = (level: number) => 558 + 50 * (Math.min(level, 8) - 1);

export const SIZE = 5;
/** The Doom's south-west tile (server spawn 1309, 9571) and centre. */
export const BOSS_SW = tile(29, 35);
export const CENTRE = translate(BOSS_SW, 2, 2);
/** Where the descent lands you (packets). */
export const PLAYER_START = tile(31, 30);
/** The floor: a 25x25 square less two tiles cut from its south-west corner (cache collision). */
export const FLOOR = { minX: 19, maxX: 43, minZ: 25, maxZ: 49 } as const;
export const onFloor = (t: Tile) => t.x >= FLOOR.minX && t.x <= FLOOR.maxX && t.z >= FLOOR.minZ && t.z <= FLOOR.maxZ && !(t.x === FLOOR.minX && t.z <= FLOOR.minZ + 1);

/** Jagex bearings: 0 south, 512 west, 1024 north, 1536 east. */
export const FULL_TURN = 2048;
export const normalise = (angle: number): number => ((angle % FULL_TURN) + FULL_TURN) % FULL_TURN;
export function bearing(from: Tile, to: Tile): number {
    return normalise(Math.round((Math.atan2(-(to.x - from.x), -(to.z - from.z)) / (2 * Math.PI)) * FULL_TURN));
}
const angleDelta = (a: number, b: number) => {
    const d = normalise(a - b);
    return d > FULL_TURN / 2 ? d - FULL_TURN : d;
};

/** Infobox and Strategies numbers shared by every delve. */
export const TONGUE_MAX = 40;
export const TONGUE_SPEED = 4;
/** Protect from Melee takes half off the tongue. */
export const TONGUE_PRAYED = 0.5;
/** Percent of its turns that are rock throws: after a standard attack 44 of 85 recorded, after a rock throw 4 of 45. */
const ROCK_THROW_ODDS = 52;
const ROCK_THROW_AGAIN = 9;
/** A melee charge starts 2 ticks after 33 of the 58 rock throws recorded, never the one before a shockwave. */
const CHARGE_AFTER_ROCK = 2;
const CHARGE_ODDS = 57;
const MELEE_CHARGE_TICKS = 13;
/** The beam lands the tick after it fires; the next attack comes 10 ticks after a melee charge's beam. */
const BEAM_RECOVERY = 10;
const BEAM_HIT_DELAY = 1;
/** Shield phase at 75% hitpoints after at least 2 attacks; 500 shield points; 17 ticks of charge. */
export const SHIELD_AT = 0.75;
export const SHIELD_POOL = 500;
export const SHIELD_CHARGE = 17;
const SHIELD_ENTRY = 2;
/** Its own beam ends the shield 2 ticks later; breaking the shield ends it at once. */
const SHIELD_AFTER_BEAM = 2;
/** A broken shield costs the Doom 4 + 1 per 2 ticks it stood, at most 50, 7 ticks after it breaks. */
const BREAK_COST = 4;
const BREAK_COST_MAX = 50;
const BREAK_COST_DELAY = 7;
/** Larva hits on the Doom (5-10), on the shield (100). */
const LARVA_BLAST_BOSS = range(5, 10);
const LARVA_BLAST_SHIELD = 100;
const LARVA_BLAST_PLAYER = range(0, 21);
/** One in five attacks drops larvae (server). */
const LARVA_ODDS = 5;
const LARVA_RING = range(8, 12);
const SHIELD_LARVA_RING = range(6, 12);
const SHIELD_LARVA_ANCHOR = range(8, 10);
const SHIELD_LARVA_FIRST = 5;
const LARVA_ARCS = [171, 342, FULL_TURN / 2];
/** Larvae crawl a tile every other tick and are gone 30 ticks after they drop. */
const LARVA_STEP_TICKS = 2;
const LARVA_LIFE = 30;
/** Wiki: 10 healed and 1 damage, both +1 per Demonic Charge stack; giant larvae triple the base. */
const LARVA_HEAL = 10;
const LARVA_DAMAGE = 1;
const LARVA_DAMAGE_CAP = 12;
const LARVA_DAMAGE_CAP_DEEP = 20;
const LARVA_DAMAGE_CAP_GIANT = 30;
/** Rock throw: splits 7 ticks after the throw (6 on car delves), debris and rock land 3 ticks after the split. */
const SPLIT_TICKS = 7;
const ROCK_LANDS = 3;
const DEBRIS_RADIUS = 4;
export const DEBRIS_DAMAGE = range(0, 21);
export const ROCK_DAMAGE = range(10, 21);
const SECOND_ROCK = 3;
/** What the second rock of a double throw marks. */
const SECOND_DEBRIS = range(15, 20);
/** Shockwave: 79 fight ticks in on delves 1-4; slams 15 ticks after the volatile earth. */
const SHOCKWAVE_AFTER = 79;
const SHOCKWAVE_CHARGE = 15;
/** Wiki: 30-42 per shockwave. */
export const SLAM_DAMAGE = range(30, 42);
const NODE_COUNT = range(14, 27);
/** Ticks from the volatile earth to the first wave, and how long before that wave its last attack can start. */
const FIRST_WAVE = 21;
const QUIET_BEFORE_WAVE = 10;
/** Car phase. */
const BURROW_TICKS = 5;
const BURROW_ROCKS_LAND = 6;
const BURROW_CHARGE = 20;
const FIRST_TELEGRAPH = 3;
const TELEGRAPH = 3;
const RUSH_GAP = 14;
const EMERGE_DELAY = 4;
const CAR_SLAM_DELAY = 6;
const NEXT_RUSH = 4;
const POST_EMERGE_ATTACK = 5;
const CAR_SLAM_RADIUS2 = 250;
const CRUMBLE_RANGE = 15;
export const CAR_SLAM_DAMAGE = range(25, 39);
/** Acid blood: 3-7 venom damage a tick while you stand in it. */
const ACID_BURN = range(3, 7);
/** A spray lands 3 tiles from the centre first, then each time within 2 of the tile one further out than the last. */
const ACID_FIRST = 3;
const ACID_REACH = 2;
/** Holy water when the Doom dies to (or during) a melee punish, delves 1-8: 32 hitpoints, 24 prayer, 25% spec (Jagex, 6 August 2025; the captures' prayer rises by 24). */
const HOLY_DROPLETS = 7;
const HOLY_SPREAD = 4;
const HOLY_HEAL = 32;
const HOLY_PRAYER = 24;
const HOLY_SPEC = 25;
/** The Doom digs out 4 ticks after you arrive and attacks 6 ticks after that (server). */
const SPAWN_DELAY = 4;
const FIRST_ATTACK = 6;
const HOLE_DELAY = 5;
const DESPAWN = 7;

/** Volatile earth spots round the Doom's south-west tile (server). */
const NODE_OFFSETS: readonly [number, number][] = [
    [-10, -8], [-10, 7], [-9, 3], [-8, 12], [-7, -6], [-7, -1], [-7, 10], [-6, 5],
    [-5, 2], [-4, -3], [-4, 8], [-4, 12], [-3, -7], [-2, 0], [-2, 4], [-1, 10],
    [0, -4], [0, 3], [0, 7], [0, 14], [1, -8], [1, 0], [2, 5], [2, 12],
    [3, -3], [3, 9], [4, -10], [4, -6], [4, 2], [5, 0], [6, -8], [6, 6],
    [6, 13], [7, -2], [7, 3], [7, 9], [8, -10], [9, -6], [9, 1], [10, -3],
    [10, 7], [10, 13], [11, -9], [11, 0], [11, 3], [11, 10], [11, 14],
];

const OCTANTS: readonly [number, number][] = [[0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1]];
const CARDINALS: readonly [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];
/** The order the game's path search tries steps in: west, east, south, north, south-west, south-east, north-west, north-east. */
const PATH_ORDER: readonly [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
/** A diagonal step needs both its straight halves open. */
const stepOpen = (from: Tile, dx: number, dz: number, open: (t: Tile) => boolean) => dx === 0 || dz === 0 || (open(translate(from, dx, 0)) && open(translate(from, 0, dz)));
/** The rocks' projectiles alternate magic and ranged, the thrown rock's style first. */
const shotStyle = (thrown: OrbStyle, i: number): OrbStyle => (i % 2 === 0 ? thrown : thrown === "magic" ? "ranged" : "magic");

export const ORB_SPOT: Record<OrbStyle, string> = {
    magic: "spotanim.vfx_standard_projectile_magic",
    ranged: "spotanim.vfx_standard_projectile_range",
    melee: "spotanim.vfx_standard_projectile_melee",
};
export const ORB_IMPACT: Record<OrbStyle, string> = {
    magic: "spotanim.vfx_leviathan_01_projectile_impact_magic_01",
    ranged: "spotanim.vfx_leviathan_01_projectile_impact_ranged_01",
    melee: "spotanim.vfx_leviathan_01_projectile_impact_melee_01",
};
const ORB_SPIT: Record<OrbStyle, string> = {
    magic: "synth.delve_boss_std_range_attack_spit_01",
    ranged: "synth.delve_boss_std_range_attack_spit_02",
    melee: "synth.delve_boss_std_range_attack_spit_03",
};
const ORB_IMPACT_SOUND: Record<OrbStyle, string> = {
    magic: "synth.dt2_levboss_magic_impact_sound_01",
    ranged: "synth.dt2_levboss_ranged_impact_sound_01",
    melee: "synth.dt2_levboss_melee_impact_sound_01",
};
const DEBRIS_SPOTS = [
    "spotanim.vfx_rock_projectile_projectile01",
    "spotanim.vfx_rock_projectile_projectile02",
    "spotanim.vfx_rock_projectile_projectile03",
    "spotanim.vfx_rock_projectile_projectile04",
    "spotanim.vfx_rock_projectile_projectile05",
    "spotanim.vfx_rock_projectile_projectile06",
    "spotanim.vfx_rock_projectile_projectile07",
    "spotanim.vfx_rock_projectile_projectile08",
];
const RIPPLES = ["spotanim.vfx_area_slam_01", "spotanim.vfx_area_slam_02", "spotanim.vfx_area_slam_03"];
export const ACID_SPLATS = ["spotanim.vfx_doom_boss_blood_splat_n", "spotanim.vfx_doom_boss_blood_splat_e", "spotanim.vfx_doom_boss_blood_splat_s", "spotanim.vfx_doom_boss_blood_splat_w"];

/** Standard orb: server ProjectileConfig(387, 100, delay 55, travel, angle 30, progress 147), hit on impact. */
const ORB_SHAPE = { start: 387, end: 100, delay: 55, angle: 30, progress: 147 } as const;
/** Ticks from launch to an orb's hit: the server resolves it on the tick of impact, rounded up. */
export const orbTicks = (delay: number, travel: number) => Math.max(1, Math.ceil((delay + travel) / 30));

export const LARVA_NPC: Record<LarvaKind, string> = {
    plain: "npc.dom_demonic_energy",
    praysMelee: "npc.dom_demonic_energy",
    praysMissiles: "npc.dom_demonic_energy",
    praysMagic: "npc.dom_demonic_energy",
    melee: "npc.dom_demonic_energy_melee",
    magic: "npc.dom_demonic_energy_mage",
    ranged: "npc.dom_demonic_energy_range",
    giantMagic: "npc.dom_demonic_energy_giant_mage",
    giantRanged: "npc.dom_demonic_energy_giant_range",
};
/** The styles each larva prays against: coloured ones are open only to their colour's style. */
export const LARVA_PRAYS: Record<LarvaKind, readonly OrbStyle[]> = {
    plain: [],
    praysMelee: ["melee"],
    praysMissiles: ["ranged"],
    praysMagic: ["magic"],
    melee: ["ranged", "magic"],
    magic: ["melee", "ranged"],
    ranged: ["melee", "magic"],
    giantMagic: ["melee", "ranged"],
    giantRanged: ["melee", "magic"],
};
export const isGiant = (kind: LarvaKind) => kind === "giantMagic" || kind === "giantRanged";

export class Larva {
    nextStep = 0;
    readonly bornAt: number;
    gone = false;

    constructor(
        readonly kind: LarvaKind,
        readonly npc: SimNpc,
        born: number,
    ) {
        this.bornAt = born;
        this.nextStep = born + 1;
    }

    get size() {
        return isGiant(this.kind) ? 2 : 1;
    }

    get potency() {
        return isGiant(this.kind) ? 3 : 1;
    }

    get alive() {
        return !this.gone && this.npc.alive;
    }
}

export class EarthNode {
    popped = false;
    gone = false;
    constructor(readonly npc: SimNpc) {}
}

export interface EarthShield {
    /** South-west tile of the 3x3 shield. */
    tile: Tile;
    target: Tile;
    stepEvery: number;
    since: number;
    dissolving: boolean;
}

export interface Acid {
    readonly tile: Tile;
    readonly rotation: number;
    /** Under a rock: it shows again when the rock goes. */
    hidden: boolean;
}

/** What the engine does for the fight: rolls, the player's gear, and the effects that reach past the sim's own state. */
export interface DoomWorld {
    /** Open floor: no wall on it (rocks are the fight's own). */
    walkable(t: Tile): boolean;
    /** A hit of [style] for up to [max]: accuracy-rolled against the player's defences, or [sure] (its orbs never miss). */
    roll(style: OrbStyle | "slash", max: number, sure?: boolean): number;
    /** Whether hits already in the air will kill [npc]: a larva doesn't leak then. */
    doomed?(npc: SimNpc): boolean;
    envenom(): void;
    /** The player's visible melee strength bonus (the punish bonus is a fifth of it). */
    strengthBonus(): number;
    /** Holy water: hitpoints, prayer, special attack percent. */
    restore(hitpoints: number, prayer: number, special: number): void;
    /** A graphic on the Doom itself (charge-up sparks). */
    bossSpot(spot: string): void;
    /** A larva's or node's animation by gameval name. */
    playOn(npc: SimNpc, seq: string): void;
}

/** One scheduled step of the fight, dropped when the delve it belongs to ends. */
interface Job {
    at: number;
    delve: number;
    run: () => void;
}

/** Where the boss is in its loop: the server's rotation steps (after the car phase, after a shockwave). */
type Step = "open" | "volley" | "postShockwave";

export interface Charge {
    kind: "melee" | "shield" | "burrow";
    /** Tick the beam fires. */
    endsAt: number;
    startedAt: number;
}

/**
 * One run of delves against one player. Engine-neutral: the region draws the npcs and locs it lists, rolls the
 * accuracy of the Doom's hits through [DoomWorld.roll] and hands the player's hits on the Doom, larvae and volatile
 * earth to [bossHit], [larvaHit] and [nodeHit].
 */
export class DoomFight {
    /** A new npc each delve: its hitpoints (and the cap on larva heals) change with the delve. */
    boss: SimNpc;
    readonly larvae: Larva[] = [];
    readonly nodes: EarthNode[] = [];
    earthShield: EarthShield | null = null;
    /** Rocks on the floor, by tile key. */
    readonly rocks = new Map<string, Tile>();
    /** Acid blood on the floor, by tile key; it outlives the delve. */
    readonly acid = new Map<string, Acid>();
    /** The burrow hole the Doom leaves (its south-west tile), once it is there. */
    hole: Tile | null = null;
    level: number;
    delve: Delve;
    form: Form = "fight";
    ticks = 0;
    /** The Doom is out and fighting this delve (not yet dug out, or dead). */
    present = false;
    dying = false;
    /** Delves completed on this page. */
    cleared = 0;
    /** Wiki "Demonic Charge": larvae that reached the Doom, never reset between delves. */
    charges = 0;
    charge: Charge | null = null;
    /** The Doom prays against ranged and magic while it charges for a melee punish. */
    praysDistance = false;
    /** The tick it was punished, for holy water on a kill in the same breath. */
    punishedAt = -10;
    shieldPool = 0;
    private shieldedAt = 0;
    /** The shield is over (broken, or by its own beam) and it is digging in. */
    private shieldOver = false;
    shieldsUsed = 0;
    nextAttack = 0;
    /** Attacks this delve (the shield waits for 2) and since the last rotation step. */
    attacks = 0;
    private stepAttacks = 0;
    private step: Step = "open";
    private fightTicks = 0;
    private waveDone = false;
    /** Ticks until the shockwave's slams start, once volatile earth is out. */
    shockwaveAt = -1;
    slamming = false;
    /** The rock throw it still owes before a shockwave. */
    private owesRock = false;
    private lastWasRock = false;
    /** Style of the rock projectile landing on a tick: an orb landing with it takes the same (no two styles at once). */
    private readonly rockLandings = new Map<number, OrbStyle>();
    /** Last tick the earthen shield still covers the player. */
    private coveredUntil = -1;
    private readonly jobs: Job[] = [];
    private acidDirection: [number, number] = [0, 1];
    /** Ticks the player can't be hurt (burrowing grace). */
    graceUntil = -1;
    car: { rush: number; destination: Tile | null } | null = null;
    private lastHolyAt = -1;
    killedAt = -1;
    startedAt = 0;
    /** Delve start tick, for its time. */
    delveStartedAt = 0;
    readonly delveTimes: number[] = [];
    /** Practice score. */
    readonly taken = { orb: 0, tongue: 0, rock: 0, beam: 0, shockwave: 0, larva: 0, acid: 0, car: 0 };
    orbsPrayed = 0;
    orbsLanded = 0;
    punishes = 0;

    constructor(
        readonly fx: Fx,
        readonly player: SimPlayer,
        readonly world: DoomWorld,
        startLevel = 1,
    ) {
        this.level = Math.max(1, startLevel);
        this.delve = delveOf(this.level);
        this.boss = new SimNpc("npc.dom_boss", BOSS_SW, this.delve.hitpoints);
        this.boss.hp = 0;
        this.startDelve(true);
    }

    get centre(): Tile {
        return translate(this.boss.tile, 2, 2);
    }

    get dead() {
        return this.killedAt >= 0 && !this.present;
    }

    /** What the boss's health bar shows: the shield's points while shielded. */
    get shownHp(): { now: number; max: number } {
        if (this.form === "shielded") return { now: this.shieldPool, max: SHIELD_POOL };
        return { now: this.boss.hp, max: this.delve.hitpoints };
    }

    private after(ticks: number, run: () => void) {
        this.jobs.push({ at: this.ticks + Math.max(0, ticks), delve: this.level, run });
    }

    // ---------------------------------------------------------------- delves

    /** Starts the current delve level: the Doom digs out a few ticks later. */
    private startDelve(first: boolean) {
        this.delve = delveOf(this.level);
        this.fx.message(`Delve level: ${this.level >= DEEP_LEVEL ? `8+ (${this.level})` : this.level}`, "ef1020");
        if (this.level === 6 && !first) {
            this.rocks.clear();
            this.acid.clear();
        }
        this.form = "fight";
        this.charge = null;
        this.praysDistance = false;
        this.step = "open";
        this.attacks = 0;
        this.stepAttacks = 0;
        this.fightTicks = 0;
        this.waveDone = false;
        this.shockwaveAt = -1;
        this.slamming = false;
        this.owesRock = false;
        this.lastWasRock = false;
        this.shieldOver = false;
        this.rockLandings.clear();
        this.shieldsUsed = 0;
        this.car = null;
        this.dying = false;
        this.acidDirection = this.fx.random.pick(CARDINALS);
        this.after(SPAWN_DELAY, () => this.emerge());
    }

    private emerge() {
        this.boss = new SimNpc("npc.dom_boss", BOSS_SW, this.delve.hitpoints);
        this.present = true;
        this.killedAt = -1;
        this.delveStartedAt = this.ticks;
        if (this.level === 1 || this.startedAt === 0) this.startedAt = this.ticks;
        this.fx.anim(this.boss, "seq.dom_burrowed_emerge");
        this.world.bossSpot("spotanim.vfx_dom_burrowed_emerge");
        this.nextAttack = this.ticks + FIRST_ATTACK;
    }

    /** Descends the burrow hole: the next delve, the player back by the south wall. */
    descend() {
        if (!this.hole || this.present) return;
        this.hole = null;
        this.cleared = Math.max(this.cleared, this.level);
        this.level++;
        this.fx.message("You jump further into the burrow...");
        this.fx.teleport(this.player, PLAYER_START);
        this.startDelve(false);
    }

    private die() {
        const level = this.level;
        this.present = false;
        this.dying = true;
        this.killedAt = this.ticks;
        this.delveTimes.push(this.ticks - this.delveStartedAt);
        const holy = this.level < DEEP_LEVEL && (this.charge?.kind === "melee" || this.ticks - this.punishedAt <= 1);
        this.charge = null;
        this.praysDistance = false;
        this.form = "fight";
        this.earthShield = null;
        for (const larva of this.larvae) if (larva.alive) larva.gone = true;
        for (const node of this.nodes) node.gone = true;
        this.shockwaveAt = -1;
        this.slamming = false;
        this.jobs.length = 0;
        this.fx.anim(this.boss, "seq.dom_despawn");
        this.world.bossSpot("spotanim.vfx_dom_despawn");
        this.fx.message(`Delve level ${level >= DEEP_LEVEL ? "8+" : level} complete: ${formatTicks(this.ticks - this.delveStartedAt)}.`, "00ff00");
        if (holy) this.holyWater();
        this.after(HOLE_DELAY, () => {
            this.hole = BOSS_SW;
            for (let dx = 0; dx < SIZE; dx++) for (let dz = 0; dz < SIZE; dz++) this.acid.delete(tileKey(translate(BOSS_SW, dx, dz)));
        });
        this.after(DESPAWN, () => (this.dying = false));
        this.cleared = Math.max(this.cleared, level);
    }

    // ---------------------------------------------------------------- tick

    tick(): void {
        this.ticks++;
        if (this.inEarthShield(this.player.tile)) this.coveredUntil = this.ticks + 1;
        for (const job of this.jobs.filter((j) => j.at <= this.ticks)) {
            this.jobs.splice(this.jobs.indexOf(job), 1);
            if (job.delve === this.level) job.run();
        }
        this.acidTick();
        if (!this.present) return;
        if (this.boss.hp <= 0 && this.form !== "shielded") {
            this.die();
            return;
        }
        this.fightTicks++;
        this.larvaTick();
        this.chargeTick();
        if (this.form === "fight" && !this.charge && !this.slamming) this.attack();
    }

    // ---------------------------------------------------------------- attacks

    /** Edge distance from the Doom to the player. */
    distance(): number {
        return edgeDistance(this.boss.tile, SIZE, this.player.tile);
    }

    /** The player stands within a tile of it, corners included, where the tongue reaches. */
    beside(): boolean {
        return this.distance() === 1;
    }

    private attack() {
        if (this.ticks < this.nextAttack) return;
        if (this.shieldDue()) {
            this.startShield();
            return;
        }
        if (this.level < 5 && !this.waveDone && this.fightTicks >= SHOCKWAVE_AFTER) {
            this.waveDone = true;
            this.volatileEarth();
            this.step = "volley";
            this.owesRock = true;
            this.nextAttack = this.ticks + 5;
            return;
        }
        const lastTurn = this.shockwaveAt < 0 ? Infinity : this.shockwaveAt + FIRST_WAVE - SHOCKWAVE_CHARGE - QUIET_BEFORE_WAVE;
        if (this.ticks > lastTurn) return;
        if (this.beside()) {
            this.tongue();
            return;
        }
        const mustThrow = this.owesRock && this.ticks + this.delve.attackSpeed > lastTurn;
        const odds = this.lastWasRock ? ROCK_THROW_AGAIN : ROCK_THROW_ODDS;
        if (mustThrow || this.fx.random.nextInt(100) < odds) this.rockThrow(this.step !== "volley");
        else this.standard();
    }

    private shieldDue(): boolean {
        if (!this.delve.shieldLarvaRate) return false;
        if (this.step === "postShockwave") return this.stepAttacks >= 2;
        if (this.step !== "open" || this.shieldsUsed > 0) return false;
        return this.boss.hp <= this.delve.hitpoints * SHIELD_AT && this.attacks >= 2;
    }

    private counted() {
        this.attacks++;
        this.stepAttacks++;
        if (this.fx.random.nextInt(LARVA_ODDS) === 0) this.dropLarvae();
    }

    private tongue() {
        this.fx.anim(this.boss, "seq.dom_melee_attack");
        this.nextAttack = this.ticks + TONGUE_SPEED;
        const prayed = this.player.protects("melee");
        const rolled = this.world.roll("slash", TONGUE_MAX);
        this.hurt(prayed ? Math.floor(rolled * TONGUE_PRAYED) : rolled, "tongue", { need: "melee" });
        this.counted();
    }

    private standard() {
        this.fx.anim(this.boss, "seq.dom_standard_range_attack");
        this.nextAttack = this.ticks + this.delve.attackSpeed;
        this.lastWasRock = false;
        const styles: OrbStyle[] = this.delve.meleeOrbs ? ["magic", "ranged", "melee"] : ["magic", "ranged"];
        const withRock = this.rockLandings.get(this.ticks + orbTicks(ORB_SHAPE.delay, this.delve.orbTravel));
        this.orb(withRock ?? this.fx.random.pick(styles), this.centre, ORB_SHAPE.delay, this.delve.orbTravel, ORB_SHAPE);
        this.counted();
    }

    /** An orb from [from] that hits on impact unless its prayer is up then. */
    private orb(style: OrbStyle, from: Tile, delay: number, travel: number, shape: { start: number; end: number; angle: number; progress?: number }, max = this.delve.orbMax) {
        const ticks = orbTicks(delay, travel);
        this.fx.projectile(from, this.player, ORB_SPOT[style], ticks, { ...shape, delay, travel });
        this.fx.sound(ORB_SPIT[style], this.boss);
        const level = this.level;
        this.after(ticks, () => {
            if (level !== this.level || !this.present) return;
            if (this.player.protects(PROTECTION[style])) {
                this.orbsPrayed++;
                return;
            }
            this.orbsLanded++;
            this.fx.spot(ORB_IMPACT[style], this.player, 100);
            this.fx.sound(ORB_IMPACT_SOUND[style]);
            this.hurt(this.world.roll(style, max, true), "orb", { need: PROTECTION[style] });
        });
    }

    /**
     * Rock throw: a rock flies to the point halfway between the Doom and the player and splits, turning off
     * overhead prayers; debris rains on the player's tile and round it, a solid rock lands where they stood and
     * the debris fires orbs of alternating style at them. Delve 8+ throws two, the second's debris missing the first's.
     */
    private rockThrow(mayCharge: boolean) {
        const delve = this.delve;
        this.fx.anim(this.boss, "seq.dom_rock_throw_attack");
        this.nextAttack = this.ticks + delve.attackSpeed * (delve.doubleRock ? 3 : 2);
        const style: OrbStyle = this.fx.random.bool() ? "magic" : "ranged";
        const aim = tile(Math.floor((this.centre.x + this.player.tile.x) / 2), Math.floor((this.centre.z + this.player.tile.z) / 2));
        const travel = delve.carSlams > 0 || this.level >= 5 ? 120 : 150;
        const launch = style === "magic" ? "spotanim.vfx_rock_projectile_launch_magic" : "spotanim.vfx_rock_projectile_launch_range";
        for (let i = 0; i < (delve.doubleRock ? 2 : 1); i++) {
            const t = travel + i * SECOND_ROCK * 30;
            this.fx.projectile(this.centre, aim, launch, orbTicks(60, t), { start: 340, end: 500, delay: 60, travel: t, angle: 50, progress: 124 });
        }
        const split = this.level >= 5 ? SPLIT_TICKS - 1 : SPLIT_TICKS;
        this.after(split, () => this.split(style, aim, null, delve.doubleRock));
        for (const at of delve.doubleRock ? [split, split + SECOND_ROCK] : [split])
            for (let i = 0; i < delve.rockShots; i++) this.rockLandings.set(this.ticks + at + ROCK_LANDS + orbTicks(0, delve.shotTravel + i * 30), shotStyle(style, i));
        this.lastWasRock = true;
        this.owesRock = false;
        this.counted();
        if (mayCharge && this.fx.random.nextInt(100) < CHARGE_ODDS) this.after(CHARGE_AFTER_ROCK, () => this.meleeCharge());
    }

    private split(style: OrbStyle, aim: Tile, exclude: Set<string> | null, another: boolean) {
        if (!this.present) return;
        const delve = this.delve;
        const at = this.player.tile;
        const tiles = this.debrisTiles(at, exclude);
        this.fx.spot(style === "magic" ? "spotanim.vfx_rock_projectile_split_magic" : "spotanim.vfx_rock_projectile_split_range", aim, 244);
        this.fx.sound("synth.delve_boss_std_rock_attack_impact_01", aim);
        this.player.overhead = null;
        for (const t of tiles) {
            const fall = 60 + 3 * chebyshev(aim, t);
            this.fx.spot("spotanim.gargboss_debris_shadow_90_small", t);
            this.fx.projectile(aim, t, this.fx.random.pick(DEBRIS_SPOTS), orbTicks(0, fall), { start: 500, end: 0, delay: 0, travel: fall, angle: 0 });
            this.fx.spot("spotanim.vfx_rock_projectile_impact", t, 0, fall);
        }
        const keys = new Set(tiles.map(tileKey));
        this.after(ROCK_LANDS, () => {
            if (keys.has(tileKey(this.player.tile)) && !sameTile(this.player.tile, at)) this.hurt(this.fx.roll(DEBRIS_DAMAGE), "rock");
            this.placeRock(at, true);
            for (let i = 0; i < delve.rockShots; i++) {
                const from = this.fx.random.pick(tiles);
                this.orb(shotStyle(style, i), from, 0, delve.shotTravel + i * 30, { start: 100, end: 100, angle: 0 });
            }
        });
        if (another) this.after(SECOND_ROCK, () => this.split(style, aim, keys, false));
    }

    /** The player's tile and debris round it, a few of the 9x9 around (never a tile of [exclude]). */
    private debrisTiles(at: Tile, exclude: Set<string> | null): Tile[] {
        const around: Tile[] = [];
        for (let dx = -DEBRIS_RADIUS; dx <= DEBRIS_RADIUS; dx++)
            for (let dz = -DEBRIS_RADIUS; dz <= DEBRIS_RADIUS; dz++) {
                if (dx === 0 && dz === 0) continue;
                const t = translate(at, dx, dz);
                if (onFloor(t) && this.world.walkable(t) && !exclude?.has(tileKey(t))) around.push(t);
            }
        const own = exclude?.has(tileKey(at)) ? [] : [at];
        return [...own, ...this.fx.random.shuffle(around).slice(0, Math.max(0, this.fx.roll(exclude ? SECOND_DEBRIS : this.delve.debris) - own.length))];
    }

    /** A rock lands on [at]: whoever stands there is knocked aside and hurt. */
    private placeRock(at: Tile, fromThrow: boolean) {
        if (!onFloor(at) || !this.world.walkable(at) || this.underBoss(at)) return;
        if (fromThrow && this.earthShield && this.inEarthShield(at)) return;
        this.rocks.set(tileKey(at), at);
        const acid = this.acid.get(tileKey(at));
        if (acid) acid.hidden = true;
        if (sameTile(this.player.tile, at)) {
            const free = this.freeAround(at, 1);
            if (free) this.fx.teleport(this.player, free);
            this.hurt(this.fx.roll(ROCK_DAMAGE), "rock");
        }
    }

    private freeAround(at: Tile, radius: number, avoid?: Set<string>): Tile | null {
        for (let r = 1; r <= radius; r++) {
            const ring: Tile[] = [];
            for (let dx = -r; dx <= r; dx++)
                for (let dz = -r; dz <= r; dz++) {
                    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
                    const t = translate(at, dx, dz);
                    if (onFloor(t) && this.world.walkable(t) && !this.rocks.has(tileKey(t)) && !avoid?.has(tileKey(t))) ring.push(t);
                }
            if (ring.length > 0) return this.fx.random.pick(ring);
        }
        return null;
    }

    private destroyRock(t: Tile) {
        if (!this.rocks.delete(tileKey(t))) return;
        this.fx.spot("spotanim.vfx_colossi_stab_dust_01", t);
        const acid = this.acid.get(tileKey(t));
        if (acid) acid.hidden = false;
    }

    // ---------------------------------------------------------------- charges and the beam

    /** Melee charge: it prays against ranged and magic and charges the beam for 13 ticks; only a melee hit stops it. */
    private meleeCharge() {
        if (!this.present || this.form !== "fight" || this.charge || this.slamming) return;
        this.charge = { kind: "melee", startedAt: this.ticks, endsAt: this.ticks + MELEE_CHARGE_TICKS };
        this.praysDistance = true;
        this.fx.anim(this.boss, "seq.dom_beam_charge");
        this.fx.message("The Doom of Mokhaiotl begins charging a beam!", "ff981f");
    }

    private chargeTick() {
        const charge = this.charge;
        if (!charge) return;
        if (this.ticks < charge.endsAt) {
            if (this.ticks > charge.startedAt) {
                if (charge.kind === "burrow") this.world.bossSpot("spotanim.vfx_beam_charge_up_burrow_01");
                else {
                    this.fx.anim(this.boss, "seq.dom_beam_charge_loop");
                    this.world.bossSpot("spotanim.vfx_beam_charge_up_01");
                }
            }
            return;
        }
        this.beam();
        if (charge.kind === "melee") {
            this.charge = null;
            this.praysDistance = false;
            this.nextAttack = this.ticks + BEAM_RECOVERY;
        } else if (charge.kind === "shield") {
            this.charge = null;
            this.after(SHIELD_AFTER_BEAM, () => this.endShield());
        } else this.charge = { kind: "burrow", startedAt: this.ticks, endsAt: this.ticks + BURROW_CHARGE };
    }

    /** The Special Beam Cannon: a fixed hit of the delve's beam damage the tick after it fires. */
    private beam() {
        if (this.form !== "burrowed") this.fx.anim(this.boss, "seq.dom_beam_fire");
        const from = this.centre;
        const segments: [string, number, number][] = [
            ["spotanim.vfx_beam_attack_head_01", 0, 25],
            ["spotanim.vfx_beam_middle_segment_01", 1, 25],
            ["spotanim.vfx_beam_middle_segment_01", 1, 26],
            ["spotanim.vfx_beam_middle_segment_01", 1, 27],
            ["spotanim.vfx_beam_end_segment_01", 2, 27],
        ];
        for (const [spot, delay, travel] of segments) this.fx.projectile(from, this.player, spot, 1, { start: 100, end: 100, delay, travel, angle: 0 });
        const damage = this.delve.beam;
        this.after(BEAM_HIT_DELAY, () => {
            this.fx.spot("spotanim.vfx_beam_impact_01", this.player, 50);
            this.fx.sound("synth.delve_boss_attack_beam_impact_01");
            this.hurt(damage, "beam");
        });
    }

    // ---------------------------------------------------------------- the player's hits

    /**
     * A player's hit on the Doom of [rolled] (style, and whether the weapon is demonbane or the Eye of Ayak);
     * returns what it takes. Melee punishes a melee charge, the shield only takes demonbane, the burrowed Doom resets
     * its charge on any hit, and every damaging hit in the open fight sprays acid from delve 3.
     */
    bossHit(rolled: number, style: OrbStyle, demonbane: boolean): number {
        if (!this.present) return 0;
        if (this.form === "shielded") {
            if (this.shieldBroken) return 0;
            if (!demonbane) {
                this.fx.message("The demonic shield resists your attack!", "a53fff");
                return 0;
            }
            const dealt = Math.min(this.shieldPool, rolled);
            this.shieldPool -= dealt;
            if (this.charge?.kind === "shield") {
                this.fx.anim(this.boss, "seq.dom_beam_cancel");
                if (this.shieldPool > 0) this.charge = { kind: "shield", startedAt: this.ticks, endsAt: this.ticks + SHIELD_CHARGE };
                else this.breakShield();
            }
            return dealt;
        }
        if (this.praysDistance && style !== "melee") return 0;
        if (this.charge?.kind === "melee" && style === "melee") this.punish();
        else if (style === "melee" && this.punishedAt === this.ticks) this.punishBonus();
        if (this.charge?.kind === "burrow") this.charge = { kind: "burrow", startedAt: this.ticks, endsAt: this.ticks + BURROW_CHARGE };
        const dealt = Math.min(this.boss.hp, rolled);
        this.boss.hp -= dealt;
        if (dealt > 0 && this.form === "fight") this.sprayAcid();
        return dealt;
    }

    /** Whether the player's attacks on the Doom never miss now (charging, shielded, burrowed). */
    get alwaysHits(): boolean {
        return this.charge !== null || this.form !== "fight";
    }

    private punish() {
        this.charge = null;
        this.praysDistance = false;
        this.punishedAt = this.ticks;
        this.punishes++;
        this.fx.anim(this.boss, "seq.dom_beam_cancel");
        // The hit lands the tick after the swing its delay is counted from.
        this.nextAttack = this.ticks - 1 + this.delve.punishDelay;
        this.punishBonus();
    }

    /** Every hitsplat of the punishing attack adds a fifth of the melee strength bonus (wiki: crystal halberd 2 x 23, scythe 3 x 15). */
    private punishBonus() {
        const bonus = Math.floor(this.world.strengthBonus() / 5);
        if (bonus > 0) this.after(1, () => this.present && this.bossTyped(bonus));
    }

    /** Damage from the fight itself (punish bonus, a larva's blast): shown as a hitsplat on the Doom. */
    readonly bossSplats: number[] = [];

    private bossTyped(damage: number) {
        if (this.form === "shielded") {
            if (this.shieldBroken) return;
            const dealt = Math.min(this.shieldPool, damage);
            this.shieldPool -= dealt;
            this.bossSplats.push(dealt);
            if (this.shieldPool <= 0 && this.charge?.kind === "shield") this.breakShield();
            return;
        }
        const dealt = Math.min(this.boss.hp, damage);
        this.boss.hp -= dealt;
        this.bossSplats.push(dealt);
        if (dealt > 0 && this.form === "fight") this.sprayAcid();
    }

    // ---------------------------------------------------------------- shield phase

    private startShield() {
        this.shieldsUsed++;
        this.step = "open";
        this.stepAttacks = 0;
        this.fx.anim(this.boss, "seq.dom_beam_charge");
        this.nextAttack = Number.MAX_SAFE_INTEGER;
        this.charge = { kind: "shield", startedAt: this.ticks, endsAt: Number.MAX_SAFE_INTEGER };
        this.after(SHIELD_ENTRY, () => {
            this.form = "shielded";
            this.shieldedAt = this.ticks;
            this.shieldOver = false;
            this.shieldPool = SHIELD_POOL;
            this.charge = { kind: "shield", startedAt: this.ticks, endsAt: this.ticks + SHIELD_CHARGE };
            this.fx.message("The Doom of Mokhaiotl raises a demonic shield!", "a53fff");
            this.shieldLarvae();
        });
    }

    /** From the hit that breaks the shield until it is underground (or fighting again) nothing can be aimed at it. */
    get shieldBroken(): boolean {
        return this.form === "shielded" && this.shieldPool <= 0;
    }

    /** Broken, it digs in at once, and pays for how long the shield stood: 4 + 1 every 2 ticks, never its last hitpoint. */
    private breakShield() {
        this.charge = null;
        const cost = Math.min(BREAK_COST_MAX, BREAK_COST + Math.floor((this.ticks - this.shieldedAt) / 2));
        this.after(BREAK_COST_DELAY, () => {
            const dealt = Math.min(cost, this.boss.hp - 1);
            if (dealt <= 0) return;
            this.boss.hp -= dealt;
            this.bossSplats.push(dealt);
        });
        this.endShield();
    }

    private endShield() {
        if (this.form !== "shielded" || this.shieldOver) return;
        this.shieldOver = true;
        this.charge = null;
        if (this.level >= 5) {
            this.burrow();
            return;
        }
        this.form = "fight";
        this.nextAttack = this.ticks + 1;
    }

    private shieldLarvae() {
        const rate = this.delve.shieldLarvaRate;
        if (!rate) return;
        let anchor: Tile | null = null;
        const next = (wait: number) =>
            this.after(wait, () => {
                if (this.form !== "shielded" || this.shieldOver || !this.present) return;
                const side = this.ringTiles(SHIELD_LARVA_RING).filter((t) => t.x <= this.centre.x);
                let at = anchor ? this.pickNear(side, anchor) : null;
                if (!at) {
                    const anchors = side.filter((t) => SHIELD_LARVA_ANCHOR.min <= chebyshev(this.centre, t) && chebyshev(this.centre, t) <= SHIELD_LARVA_ANCHOR.max);
                    anchor = anchors.length ? this.fx.random.pick(anchors) : null;
                    at = anchor ? this.pickNear(side, anchor) : null;
                }
                if (at) this.spawnLarva(this.shieldKind(), at);
                next(this.fx.roll(rate));
            });
        next(SHIELD_LARVA_FIRST);
    }

    private pickNear(tiles: Tile[], anchor: Tile): Tile | null {
        const near = tiles.filter((t) => chebyshev(t, anchor) <= 2);
        return near.length ? this.fx.random.pick(near) : null;
    }

    // ---------------------------------------------------------------- larvae

    private larvaKind(): LarvaKind {
        const d = this.delve;
        if (d.larvae === "plain") return "plain";
        if (d.larvae === "single") return this.fx.random.pick<LarvaKind>(["praysMelee", "praysMissiles", "praysMagic"]);
        if (d.giantLarva) return this.fx.random.bool() ? "giantMagic" : "giantRanged";
        return this.fx.random.bool() ? "magic" : "ranged";
    }

    private shieldKind(): LarvaKind {
        if (this.delve.larvae === "coloured") return this.fx.random.pick<LarvaKind>(["melee", "magic", "ranged"]);
        return this.larvaKind();
    }

    /** Larvae drop on the far side of the player from the Doom, 8-12 tiles out, near the player's bearing. */
    private dropLarvae() {
        const ring = this.ringTiles(LARVA_RING);
        const facing = bearing(this.centre, this.player.tile);
        let first: Tile | null = null;
        for (const arc of LARVA_ARCS) {
            const inArc = ring.filter((t) => Math.abs(angleDelta(bearing(this.centre, t), facing)) <= arc);
            if (inArc.length) {
                first = this.fx.random.pick(inArc);
                break;
            }
        }
        if (!first) return;
        const tiles = [first];
        const neighbours = ring.filter((t) => !sameTile(t, first!) && chebyshev(t, first!) === 1);
        for (const t of this.fx.random.shuffle(neighbours).slice(0, this.delve.larvaCount - 1)) tiles.push(t);
        const kind = this.larvaKind();
        for (const t of tiles) this.spawnLarva(kind, t);
    }

    private ringTiles(ring: Range): Tile[] {
        const out: Tile[] = [];
        const c = this.centre;
        for (let d = ring.min; d <= ring.max; d++)
            for (let dx = -d; dx <= d; dx++)
                for (let dz = -d; dz <= d; dz++) {
                    if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
                    const t = translate(c, dx, dz);
                    if (onFloor(t) && this.world.walkable(t) && !this.rocks.has(tileKey(t))) out.push(t);
                }
        return out;
    }

    private spawnLarva(kind: LarvaKind, at: Tile) {
        const larva = new Larva(kind, new SimNpc(LARVA_NPC[kind], at, isGiant(kind) ? 4 : 2), this.ticks);
        this.larvae.push(larva);
        this.fx.spot("spotanim.vfx_demonic_grub_spawn", at);
        this.fx.sound("synth.delve_boss_demonic_grub_land_01", at);
    }

    private larvaTick() {
        for (const larva of this.larvae) {
            if (!larva.alive) continue;
            const target = translate(this.centre, -(larva.size - 1), -(larva.size - 1));
            if (sameTile(larva.npc.tile, target)) {
                this.reach(larva);
                continue;
            }
            if (this.ticks - larva.bornAt >= LARVA_LIFE) {
                larva.gone = true;
                continue;
            }
            if (this.ticks < larva.nextStep) continue;
            larva.nextStep = this.ticks + LARVA_STEP_TICKS;
            const next = this.larvaStep(larva.npc.tile, target, larva.size);
            if (next) larva.npc.tile = next;
        }
        for (let i = this.larvae.length - 1; i >= 0; i--) if (this.larvae[i].gone && !this.larvae[i].npc.alive) this.larvae.splice(i, 1);
    }

    /** The first step of the game's path search to [to]: west, east, south, north, then the diagonals, round the rocks. */
    private larvaStep(from: Tile, to: Tile, size: number): Tile | null {
        const open = (t: Tile) => {
            for (let dx = 0; dx < size; dx++)
                for (let dz = 0; dz < size; dz++) {
                    const at = translate(t, dx, dz);
                    if (!onFloor(at) || !this.world.walkable(at) || this.rocks.has(tileKey(at))) return false;
                }
            return true;
        };
        // Searched back from the target, a tile's step is the first neighbour (in the search's order) one nearer to it.
        const left = new Map<string, number>([[tileKey(to), 0]]);
        const queue = [to];
        for (let head = 0; head < queue.length && !left.has(tileKey(from)); head++)
            for (const [dx, dz] of PATH_ORDER) {
                const t = translate(queue[head], dx, dz);
                if (left.has(tileKey(t)) || !(sameTile(t, from) || open(t)) || !stepOpen(t, -dx, -dz, open)) continue;
                left.set(tileKey(t), left.get(tileKey(queue[head]))! + 1);
                queue.push(t);
            }
        const distance = left.get(tileKey(from));
        if (distance === undefined) return null;
        // Straight along the longer way until level, then diagonally.
        const long = Math.abs(to.x - from.x) >= Math.abs(to.z - from.z) ? [Math.sign(to.x - from.x), 0] : [0, Math.sign(to.z - from.z)];
        const nearer = ([dx, dz]: readonly number[]) => left.get(tileKey(translate(from, dx, dz))) === distance - 1 && open(translate(from, dx, dz)) && stepOpen(from, dx, dz, open);
        if (Math.abs(to.x - from.x) !== Math.abs(to.z - from.z) && nearer(long)) return translate(from, long[0], long[1]);
        const step = PATH_ORDER.find(nearer);
        return step ? translate(from, step[0], step[1]) : null;
    }

    private reach(larva: Larva) {
        if (this.shieldBroken || this.world.doomed?.(larva.npc)) return;
        larva.gone = true;
        larva.npc.hp = 0;
        const potency = larva.potency;
        const heal = LARVA_HEAL * potency + this.charges;
        if (this.form === "shielded") this.shieldPool = Math.min(SHIELD_POOL, this.shieldPool + heal);
        else this.boss.heal(heal);
        this.bossHeals.push(heal);
        const cap = potency > 1 ? LARVA_DAMAGE_CAP_GIANT : this.delve.giantLarva ? LARVA_DAMAGE_CAP_DEEP : LARVA_DAMAGE_CAP;
        this.fx.spot("spotanim.vfx_demonic_grub_player_impact01", this.player);
        this.hurt(Math.min(cap, LARVA_DAMAGE * potency + this.charges), "larva", { throughGrace: true });
        this.charges += potency;
        this.fx.message(`A larva reaches the Doom: it heals ${heal}. Demonic Charge: ${this.charges}.`, "ff3045");
    }

    /** Heals from larvae, for the boss's hitsplats. */
    readonly bossHeals: number[] = [];

    /**
     * A player's hit on a larva: nothing through the prayers it has up, 2 from demonbane or the Eye of Ayak, 1 from
     * anything else (multi-hit weapons hit per splat). Returns the damage.
     */
    larvaHit(larva: Larva, style: OrbStyle, demonbane: boolean): number {
        if (!larva.alive) return 0;
        if (LARVA_PRAYS[larva.kind].includes(style)) {
            this.fx.message("The demonic larva seems resistant to your attack.");
            return 0;
        }
        const dealt = Math.min(larva.npc.hp, demonbane ? 2 : 1);
        larva.npc.hp -= dealt;
        if (larva.npc.hp <= 0) this.explode(larva);
        return dealt;
    }

    /** A dead larva bursts the tick after: on the player in it, or a tick later on the Doom (5-10, or 100 off the shield) if the blast covers it. */
    private explode(larva: Larva) {
        larva.gone = true;
        this.world.playOn(larva.npc, "seq.npc_demonic_grub_death");
        const blast: Tile[] = [];
        for (let dx = -1; dx <= larva.size; dx++) for (let dz = -1; dz <= larva.size; dz++) blast.push(translate(larva.npc.tile, dx, dz));
        this.after(1, () => {
            for (const t of blast) this.fx.spot("spotanim.vfx_dom_burrowed_explosion_aoe", t);
            if (!this.present) return;
            if (blast.some((t) => this.underBoss(t))) {
                this.after(1, () => this.present && this.bossTyped(this.form === "shielded" ? LARVA_BLAST_SHIELD : this.fx.roll(LARVA_BLAST_BOSS)));
                return;
            }
            if (blast.some((t) => sameTile(t, this.player.tile))) this.hurt(this.fx.roll(LARVA_BLAST_PLAYER), "larva");
        });
    }

    underBoss(t: Tile): boolean {
        return t.x >= this.boss.tile.x && t.x < this.boss.tile.x + SIZE && t.z >= this.boss.tile.z && t.z < this.boss.tile.z + SIZE;
    }

    // ---------------------------------------------------------------- volatile earth and the shockwave

    private volatileEarth() {
        const spots = NODE_OFFSETS.map(([dx, dz]) => translate(BOSS_SW, dx, dz)).filter((t) => !this.underBoss(t) && this.world.walkable(t) && !this.rocks.has(tileKey(t)));
        const count = Math.min(this.fx.roll(NODE_COUNT), spots.length);
        this.nodes.length = 0;
        for (const t of this.fx.random.shuffle(spots).slice(0, count)) this.nodes.push(new EarthNode(new SimNpc("npc.dom_shockwave_path_node", t, 1)));
        this.earthDestination = null;
        this.shockwaveAt = this.ticks + SHOCKWAVE_CHARGE;
        this.fx.message("Volatile earth erupts from the ground!", "ff981f");
        this.after(SHOCKWAVE_CHARGE, () => this.shockwave());
    }

    private earthDestination: Tile | null = null;

    /** A player's hit on a volatile earth: it pops. The first picks where the shield goes, the second raises it. */
    nodeHit(node: EarthNode): number {
        if (node.popped || node.gone) return 0;
        node.popped = true;
        node.npc.hp = 0;
        this.world.playOn(node.npc, "seq.area_node_pop");
        if (this.earthShield) return 1;
        if (!this.earthDestination) {
            this.earthDestination = node.npc.tile;
            return 1;
        }
        const shieldCentre = node.npc.tile;
        this.earthShield = {
            tile: translate(shieldCentre, -1, -1),
            target: translate(this.earthDestination, -1, -1),
            stepEvery: this.delve.shieldCrawls ? 2 : 1,
            since: this.ticks + 1,
            dissolving: false,
        };
        const others = this.nodes.filter((n) => !n.popped && !n.gone);
        this.after(1, () => others.forEach((n) => this.world.playOn(n.npc, "seq.area_node_death")));
        this.after(3, () => others.forEach((n) => (n.gone = true)));
        return 1;
    }

    inEarthShield(t: Tile): boolean {
        const s = this.earthShield;
        return !!s && !s.dissolving && t.x >= s.tile.x && t.x < s.tile.x + 3 && t.z >= s.tile.z && t.z < s.tile.z + 3;
    }

    private earthShieldTick() {
        const s = this.earthShield;
        if (!s || s.dissolving || this.ticks <= s.since) return;
        this.clearAcid(translate(s.tile, 1, 1));
        if (sameTile(s.tile, s.target)) {
            this.dissolveShield();
            return;
        }
        if ((this.ticks - s.since) % s.stepEvery === 0) s.tile = translate(s.tile, Math.sign(s.target.x - s.tile.x), Math.sign(s.target.z - s.tile.z));
    }

    private dissolveShield() {
        const s = this.earthShield;
        if (!s || s.dissolving) return;
        s.dissolving = true;
        this.after(1, () => {
            if (this.earthShield === s) this.earthShield = null;
        });
    }

    private shockwave() {
        if (!this.present) return;
        this.slamming = true;
        this.fx.anim(this.boss, "seq.dom_area_charge");
        const slams = this.delve.slams;
        this.after(2, () => this.fx.anim(this.boss, "seq.dom_area_charge_loop"));
        for (let i = 0; i < slams; i++) {
            const at = 4 + i * 2;
            this.after(at, () => {
                this.fx.anim(this.boss, "seq.doom_area_slam");
                this.world.bossSpot("spotanim.vfx_doom_area_slam");
            });
            this.after(at + 2, () => this.slam());
        }
        const end = 4 + slams * 2;
        this.after(end, () => this.fx.anim(this.boss, "seq.doom_area_slam_return_idle"));
        this.after(end + 1, () => {
            this.slamming = false;
            this.shockwaveAt = -1;
            for (const node of this.nodes) if (!node.popped && !node.gone) this.world.playOn(node.npc, "seq.area_node_death");
            this.after(2, () => this.nodes.forEach((n) => (n.gone = true)));
            this.dissolveShield();
            this.step = this.level >= 5 ? "postShockwave" : "open";
            this.stepAttacks = 0;
            this.owesRock = false;
            this.nextAttack = this.ticks;
        });
    }

    private slam() {
        const c = this.centre;
        for (let x = FLOOR.minX; x <= FLOOR.maxX; x++)
            for (let z = FLOOR.minZ; z <= FLOOR.maxZ; z++) {
                const t = tile(x, z);
                if ((x + z) % 2 !== 0 || !this.world.walkable(t)) continue;
                this.fx.spot(this.fx.random.pick(RIPPLES), t, 0, Math.max(0, chebyshev(c, t) - 2) * 3);
            }
        this.fx.sound("synth.delve_boss_attack_slam_impact_01");
        if (this.ticks <= this.coveredUntil) return;
        this.hurt(this.fx.roll(SLAM_DAMAGE), "shockwave");
    }

    // ---------------------------------------------------------------- the car phase (delve 5+)

    /** It burrows: rocks fall round it, then it charges its beam underground and zooms at the player. */
    private burrow() {
        this.nextAttack = Number.MAX_SAFE_INTEGER;
        this.fx.anim(this.boss, "seq.dom_burrow");
        this.world.bossSpot("spotanim.vfx_dom_burrow");
        this.graceUntil = this.ticks + BURROW_TICKS;
        this.fx.sound("synth.delve_boss_burrow_rumble_01");
        const rocks = this.fallingRocks();
        for (const t of rocks) this.fx.spot("spotanim.dt2_guardian_rock_fall", t, 0, 20);
        this.after(BURROW_ROCKS_LAND, () => {
            this.fx.sound("synth.delve_boss_burrow_rock_impact_01");
            for (const t of rocks) this.placeRock(t, false);
        });
        this.after(BURROW_TICKS, () => {
            this.form = "burrowed";
            this.fx.anim(this.boss, "seq.dom_burrow_idle");
            this.charge = { kind: "burrow", startedAt: this.ticks, endsAt: this.ticks + BURROW_CHARGE };
            this.car = { rush: 0, destination: null };
            this.after(FIRST_TELEGRAPH, () => this.rush(1));
        });
    }

    private fallingRocks(): Tile[] {
        const c = this.centre;
        const clear = this.delve.centreRock ? 0 : 1;
        const candidates: Tile[] = [];
        for (let x = FLOOR.minX; x <= FLOOR.maxX; x++)
            for (let z = FLOOR.minZ; z <= FLOOR.maxZ; z++) {
                const t = tile(x, z);
                if (chebyshev(t, c) > clear && this.world.walkable(t) && !this.rocks.has(tileKey(t)) && !this.underBoss(t)) candidates.push(t);
            }
        const rocks: Tile[] = this.delve.centreRock ? [c] : [];
        const count = this.fx.roll(this.delve.burrowRocks) - rocks.length;
        for (let i = 0; i < count && candidates.length > 0; i++) {
            const weights = candidates.map((t) => 30 - Math.min(29, chebyshev(t, c)));
            let roll = this.fx.random.nextInt(weights.reduce((a, b) => a + b, 0));
            const index = weights.findIndex((w) => (roll -= w) < 0);
            rocks.push(candidates.splice(index, 1)[0]);
        }
        return rocks;
    }

    private rushes(): number {
        return this.delve.carSlams > 0 ? this.delve.carSlams : 2;
    }

    /** One zoom: an eye 4 tiles past the player, along whichever of 8 directions they are from it. */
    private rush(number: number) {
        if (this.form !== "burrowed" || !this.car) return;
        const destination = carDestination(this.centre, this.player.tile);
        this.car.rush = number;
        this.car.destination = destination;
        this.fx.spot("spotanim.vfx_doom_boss_burrowed_telegraph_spawn", destination);
        this.fx.spot("spotanim.vfx_doom_boss_burrowed_movement_telegraph", destination, 0, 60);
        const path = linePath(this.boss.tile, translate(destination, -2, -2));
        const chunks: Tile[][] = [];
        for (let i = 0; i < path.length; i += this.delve.rushSpeed) chunks.push(path.slice(i, i + this.delve.rushSpeed));
        const last = number === this.rushes();
        if (this.delve.carSlams === 0 && !last) this.after(RUSH_GAP, () => this.rush(number + 1));
        let trampled = false;
        const advance = (index: number) => {
            if (this.form !== "burrowed") return;
            if (this.delve.carSlams > 0 && (this.ticks - this.delveStartedAt) % 2 === 1) this.burrowShot();
            const chunk = chunks[index];
            if (!chunk) {
                this.arrive(number, last);
                return;
            }
            const swept = new Set<string>();
            for (const sw of [this.boss.tile, ...chunk]) for (let dx = 0; dx < SIZE; dx++) for (let dz = 0; dz < SIZE; dz++) swept.add(tileKey(translate(sw, dx, dz)));
            const landing = index === chunks.length - 1 ? tileKey(translate(chunk[chunk.length - 1], 2, 2)) : null;
            for (const key of swept) if (key !== landing && this.rocks.has(key)) this.destroyRock(this.rocks.get(key)!);
            if (!trampled && swept.has(tileKey(this.player.tile))) {
                trampled = true;
                const free = this.freeAround(this.player.tile, SIZE + 1, swept);
                if (free) this.fx.teleport(this.player, free);
                this.hurt(this.delve.trample, "car");
            }
            this.boss.tile = chunk[chunk.length - 1];
            this.fx.anim(this.boss, "seq.dom_burrowed_movement");
            this.world.bossSpot("spotanim.vfx_dom_burrowed_movement");
            this.after(1, () => advance(index + 1));
        };
        this.after(TELEGRAPH, () => advance(0));
    }

    private burrowShot() {
        const styles: OrbStyle[] = ["magic", "ranged", "melee"];
        this.orb(this.fx.random.pick(styles), this.centre, 0, 90, ORB_SHAPE, this.delve.burrowedMax);
    }

    private arrive(number: number, last: boolean) {
        if (this.delve.carSlams === 0) {
            if (last) this.after(EMERGE_DELAY, () => this.surface());
            return;
        }
        this.after(4, () => {
            this.fx.anim(this.boss, "seq.dom_burrowed_explosion");
            this.world.bossSpot("spotanim.vfx_dom_burrowed_explosion");
        });
        this.after(CAR_SLAM_DELAY, () => {
            this.carSlam();
            this.after(1, () => this.crumble());
            if (last) this.surface();
            else this.after(NEXT_RUSH, () => this.rush(number + 1));
        });
    }

    /** Tiles the car slam reaches: within ~15.8 tiles, not behind a rock, nothing at all when it sits on one. */
    slamTiles(): Set<string> {
        const c = this.centre;
        const out = new Set<string>();
        if (this.rocks.has(tileKey(c))) return out;
        for (let x = FLOOR.minX; x <= FLOOR.maxX; x++)
            for (let z = FLOOR.minZ; z <= FLOOR.maxZ; z++) {
                const t = tile(x, z);
                const dx = x - c.x;
                const dz = z - c.z;
                if (dx * dx + dz * dz > CAR_SLAM_RADIUS2 || this.rocks.has(tileKey(t)) || this.underBoss(t) || !this.world.walkable(t)) continue;
                if (this.shadowed(c, t)) continue;
                out.add(tileKey(t));
            }
        return out;
    }

    private shadowed(c: Tile, t: Tile): boolean {
        const path = linePath(c, t);
        return path.slice(0, -1).some((p) => this.rocks.has(tileKey(p)) && !this.underBoss(p));
    }

    private carSlam() {
        const c = this.centre;
        const slammed = this.slamTiles();
        for (const key of slammed) {
            const [x, z] = key.split(",").map(Number);
            if ((x + z) % 2 !== 0) continue;
            this.fx.spot(this.fx.random.pick(RIPPLES), tile(x, z), 0, Math.max(0, chebyshev(c, tile(x, z)) - 2) * 3);
        }
        this.fx.sound("synth.delve_boss_attack_slam_impact_01");
        if (slammed.has(tileKey(this.player.tile))) this.hurt(this.fx.roll(CAR_SLAM_DAMAGE), "car");
    }

    private crumble() {
        const c = this.centre;
        if (this.rocks.has(tileKey(c))) {
            this.destroyRock(c);
            return;
        }
        for (const t of [...this.rocks.values()]) if (chebyshev(c, t) <= CRUMBLE_RANGE && !this.underBoss(t) && !this.shadowed(c, t)) this.destroyRock(t);
    }

    private surface() {
        if (this.form !== "burrowed") return;
        this.form = "fight";
        this.charge = null;
        this.car = null;
        this.step = "volley";
        this.stepAttacks = 0;
        this.fx.anim(this.boss, "seq.dom_burrowed_emerge");
        this.world.bossSpot("spotanim.vfx_dom_burrowed_emerge");
        this.lastWasRock = false;
        this.owesRock = true;
        this.nextAttack = this.ticks + POST_EMERGE_ATTACK;
        this.after(POST_EMERGE_ATTACK + 1, () => this.present && this.volatileEarth());
    }

    // ---------------------------------------------------------------- acid blood

    private sprayAcid() {
        const spread = this.delve.acid;
        if (!spread) return;
        const c = this.centre;
        const [dx, dz] = this.acidDirection;
        const open = (t: Tile) => onFloor(t) && this.world.walkable(t) && !this.rocks.has(tileKey(t));
        let last = translate(c, dx * ACID_FIRST, dz * ACID_FIRST);
        for (let i = 0; i < spread.bleeds; i++) {
            if (i > 0) {
                const around = translate(last, dx, dz);
                const reach: Tile[] = [];
                for (let ax = -ACID_REACH; ax <= ACID_REACH; ax++)
                    for (let az = -ACID_REACH; az <= ACID_REACH; az++) {
                        const t = translate(around, ax, az);
                        if ((ax !== 0 || az !== 0) && open(t) && !sameTile(t, this.player.tile)) reach.push(t);
                    }
                if (reach.length === 0) return;
                last = this.fx.random.pick(reach);
            }
            const t = last;
            if (!open(t)) continue;
            const rotation = this.fx.random.nextInt(4);
            const travel = 15 + 3 * chebyshev(c, t);
            this.fx.projectile(c, t, "spotanim.vfx_doom_boss_blood_projectile", orbTicks(0, travel), { start: 100, end: 0, delay: 0, travel, angle: 0 });
            this.fx.spot(ACID_SPLATS[rotation], t, 0, travel);
            this.after(1, () => {
                if (!this.world.walkable(t)) return;
                if (!this.acid.has(tileKey(t))) this.acid.set(tileKey(t), { tile: t, rotation, hidden: this.rocks.has(tileKey(t)) });
            });
        }
    }

    private clearAcid(t: Tile) {
        this.acid.delete(tileKey(t));
    }

    private acidTick() {
        this.earthShieldTick();
        if (!this.present) return;
        const acid = this.acid.get(tileKey(this.player.tile));
        if (!acid || acid.hidden) return;
        if (this.ticks < this.graceUntil) return;
        this.world.envenom();
        this.hurt(this.fx.roll(ACID_BURN), "acid");
    }

    // ---------------------------------------------------------------- holy water

    private holyWater() {
        if (this.lastHolyAt === this.ticks) return;
        this.lastHolyAt = this.ticks;
        const c = this.centre;
        const tiles: Tile[] = [];
        let guard = 0;
        while (tiles.length < HOLY_DROPLETS && guard++ < 200) {
            const t = translate(c, this.fx.random.nextInt(HOLY_SPREAD * 2 + 1) - HOLY_SPREAD, this.fx.random.nextInt(HOLY_SPREAD * 2 + 1) - HOLY_SPREAD);
            if (onFloor(t) && !tiles.some((u) => sameTile(u, t))) tiles.push(t);
        }
        const share = (total: number, i: number) => Math.floor((total * (i + 1)) / tiles.length) - Math.floor((total * i) / tiles.length);
        tiles.forEach((t, i) => {
            const endTime = (i + 1) * 30;
            this.fx.projectile(c, t, "spotanim.holy_water_travel", i + 1, { start: 600, end: 0, delay: 0, travel: endTime, angle: 10 });
            this.fx.spot("spotanim.gargboss_debris_shadow_90", t, 0, Math.max(0, endTime - 60));
            this.jobs.push({
                at: this.ticks + i + 1,
                delve: this.level,
                run: () => {
                    this.fx.spot("spotanim.watersplash", t);
                    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) this.clearAcid(translate(t, dx, dz));
                    this.world.restore(share(HOLY_HEAL, i), share(HOLY_PRAYER, i), share(HOLY_SPEC, i));
                },
            });
        });
    }

    // ---------------------------------------------------------------- damage

    /** Lands this tick; nothing does while it digs in, except a larva it takes in ([throughGrace]). */
    private hurt(damage: number, source: keyof DoomFight["taken"], { throughGrace = false, need }: { throughGrace?: boolean; need?: Protection } = {}) {
        if (damage <= 0) return;
        if (this.ticks < this.graceUntil && !throughGrace) return;
        this.taken[source] += damage;
        this.fx.hazard(this.player, damage, 0, source, need);
    }

    /** Ticks until the shockwave's first slam lands, or null. */
    get slamIn(): number | null {
        return this.shockwaveAt < 0 ? null : Math.max(0, this.shockwaveAt + FIRST_WAVE - SHOCKWAVE_CHARGE - this.ticks);
    }
}

/** Chebyshev distance between two boxes' nearest tiles (0 when they overlap). */
export function edgeDistance(a: Tile, aSize: number, b: Tile, bSize = 1): number {
    const gap = (p: number, ps: number, q: number, qs: number) => Math.max(p - (q + qs - 1), q - (p + ps - 1), 0);
    return Math.max(gap(a.x, aSize, b.x, bSize), gap(a.z, aSize, b.z, bSize));
}

/** Where a car-phase zoom ends: 4 tiles past the player along their octant from the Doom's centre, inside the arena. */
export function carDestination(centre: Tile, player: Tile): Tile {
    const octant = Math.floor(normalise(bearing(centre, player) + 128) / 256);
    const [dx, dz] = OCTANTS[octant];
    const distance = chebyshev(centre, player) + 4;
    const clamp = (v: number, c: number) => Math.max(c - 10, Math.min(c + 10, v));
    return tile(clamp(centre.x + dx * distance, CENTRE.x), clamp(centre.z + dz * distance, CENTRE.z));
}

/** Bresenham's line from [from] (exclusive) to [to] (inclusive), as the server walks it. */
export function linePath(from: Tile, to: Tile): Tile[] {
    const tiles: Tile[] = [];
    let x = from.x;
    let z = from.z;
    const dx = Math.abs(to.x - x);
    const dz = Math.abs(to.z - z);
    const sx = Math.sign(to.x - x);
    const sz = Math.sign(to.z - z);
    let error = dx - dz;
    let guard = 0;
    while ((x !== to.x || z !== to.z) && guard++ < 200) {
        const doubled = error * 2;
        if (doubled > -dz) {
            error -= dz;
            x += sx;
        }
        if (doubled < dx) {
            error += dx;
            z += sz;
        }
        tiles.push(tile(x, z));
    }
    return tiles;
}

export function formatTicks(ticks: number): string {
    const s = ticks * 0.6;
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}
