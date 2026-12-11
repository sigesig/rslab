import { Rng } from "../../core/rng.js";
import { Tile } from "../../core/tile.js";

export type BrotherKey = "ahrim" | "dharok" | "guthan" | "karil" | "torag" | "verac";

export const BROTHER_KEYS: readonly BrotherKey[] = ["ahrim", "dharok", "guthan", "karil", "torag", "verac"];

export type BrotherStyle = "melee" | "ranged" | "magic";

/** A rectangle of tiles, south-west corner first (region-local, x east, z north). */
export interface Footprint {
    x: number;
    z: number;
    width: number;
    height: number;
}

export interface Brother {
    key: BrotherKey;
    name: string;
    /** The middle of his mound on the hills (region 14131); digging within MOUND_RADIUS tiles of it opens his crypt. */
    mound: Tile;
    level: number;
    hp: number;
    style: BrotherStyle;
    /** The weapon's melee type, for the engine's accuracy roll. */
    melee?: "stab" | "slash" | "crush";
    attackSpeed: number;
    maxHit: number;
    /** The prayer that blocks him. */
    protection: "melee" | "missiles" | "magic";
    stats: { attack: number; strength: number; defence: number; range: number; magic: number };
    bonuses: {
        attack: { stab: number; slash: number; crush: number; magic: number; range: number };
        defence: { stab: number; slash: number; crush: number; magic: number; range: number };
        strength: number;
        rangedStrength: number;
    };
    /** Region 14231 plane 3: where digging drops the player, the sarcophagus and the staircase up. */
    landing: Tile;
    /** Where the tunnel ladder comes up in his crypt (when his is the hidden tunnel). */
    bySarcophagus: Tile;
    sarcophagus: Footprint;
    stairs: Footprint;
    /** Set effect, as the wiki describes it. */
    effect: string;
}

const MELEE_DEF = (stab: number, slash: number, crush: number, magic: number, range: number) => ({ stab, slash, crush, magic, range });

/**
 * Infobox numbers (OSRS wiki, each brother's page), except the melee attack bonuses: the infoboxes say 0, the cache's
 * npc params give each weapon's (Dharok slash +103). Mound and crypt tiles from the server's BarrowsBrother and the cache map.
 */
export const BROTHERS: Record<BrotherKey, Brother> = {
    ahrim: {
        key: "ahrim",
        name: "Ahrim the Blighted",
        mound: { x: 45, z: 24 },
        level: 98,
        hp: 100,
        style: "magic",
        attackSpeed: 6,
        maxHit: 20,
        protection: "magic",
        stats: { attack: 1, strength: 1, defence: 100, range: 1, magic: 100 },
        bonuses: { attack: MELEE_DEF(12, -1, 65, 73, -19), defence: MELEE_DEF(103, 85, 117, 73, 0), strength: 68, rangedStrength: 0 },
        landing: { x: 37, z: 39 },
        bySarcophagus: { x: 37, z: 35 },
        sarcophagus: { x: 35, z: 34, width: 2, height: 3 },
        stairs: { x: 38, z: 39, width: 3, height: 1 },
        effect: "Blighted Aura: 20% of hits lower Strength by 5; Confuse, Weaken and Curse lower Attack, Strength and Defence.",
    },
    dharok: {
        key: "dharok",
        name: "Dharok the Wretched",
        mound: { x: 55, z: 34 },
        level: 115,
        hp: 100,
        style: "melee",
        melee: "slash",
        attackSpeed: 7,
        maxHit: 29,
        protection: "melee",
        stats: { attack: 100, strength: 100, defence: 100, range: 1, magic: 1 },
        bonuses: { attack: MELEE_DEF(-4, 103, 95, -58, -18), defence: MELEE_DEF(252, 250, 244, -11, 249), strength: 105, rangedStrength: 0 },
        landing: { x: 36, z: 54 },
        bySarcophagus: { x: 35, z: 52 },
        sarcophagus: { x: 34, z: 50, width: 3, height: 2 },
        stairs: { x: 37, z: 54, width: 3, height: 1 },
        effect: "Wretched Strength: the lower his hitpoints, the harder he hits (57 at 1 hitpoint).",
    },
    guthan: {
        key: "guthan",
        name: "Guthan the Infested",
        mound: { x: 57, z: 17 },
        level: 115,
        hp: 100,
        style: "melee",
        melee: "crush",
        attackSpeed: 5,
        maxHit: 24,
        protection: "melee",
        stats: { attack: 100, strength: 100, defence: 100, range: 1, magic: 1 },
        bonuses: { attack: MELEE_DEF(75, 75, 75, -50, -19), defence: MELEE_DEF(259, 257, 241, -11, 250), strength: 75, rangedStrength: 0 },
        landing: { x: 14, z: 40 },
        bySarcophagus: { x: 19, z: 41 },
        sarcophagus: { x: 18, z: 39, width: 3, height: 2 },
        stairs: { x: 14, z: 41, width: 1, height: 3 },
        effect: "Infestation: 25% of hits heal him by the damage dealt.",
    },
    karil: {
        key: "karil",
        name: "Karil the Tainted",
        mound: { x: 45, z: 11 },
        level: 98,
        hp: 100,
        style: "ranged",
        attackSpeed: 4,
        maxHit: 20,
        protection: "missiles",
        stats: { attack: 1, strength: 1, defence: 100, range: 100, magic: 1 },
        bonuses: { attack: MELEE_DEF(0, 0, 0, -26, 134), defence: MELEE_DEF(79, 71, 90, 106, 100), strength: 0, rangedStrength: 55 },
        landing: { x: 26, z: 20 },
        bySarcophagus: { x: 29, z: 19 },
        sarcophagus: { x: 30, z: 18, width: 2, height: 3 },
        stairs: { x: 26, z: 21, width: 1, height: 3 },
        effect: "Tainted Shot: 25% of hits lower Agility by 20%.",
    },
    torag: {
        key: "torag",
        name: "Torag the Corrupted",
        mound: { x: 33, z: 19 },
        level: 115,
        hp: 100,
        style: "melee",
        melee: "crush",
        attackSpeed: 5,
        maxHit: 23,
        protection: "melee",
        stats: { attack: 100, strength: 100, defence: 100, range: 1, magic: 1 },
        bonuses: { attack: MELEE_DEF(68, -2, 82, -33, -11), defence: MELEE_DEF(221, 235, 222, 0, 221), strength: 72, rangedStrength: 0 },
        landing: { x: 48, z: 19 },
        bySarcophagus: { x: 48, z: 22 },
        sarcophagus: { x: 49, z: 21, width: 2, height: 3 },
        stairs: { x: 45, z: 19, width: 3, height: 1 },
        effect: "Corruption: 25% of hits drain a fifth of your run energy.",
    },
    verac: {
        key: "verac",
        name: "Verac the Defiled",
        mound: { x: 36, z: 34 },
        level: 115,
        hp: 100,
        style: "melee",
        melee: "stab",
        attackSpeed: 5,
        maxHit: 23,
        protection: "melee",
        stats: { attack: 100, strength: 100, defence: 100, range: 1, magic: 1 },
        bonuses: { attack: MELEE_DEF(68, -2, 82, -42, -14), defence: MELEE_DEF(227, 230, 221, 0, 225), strength: 72, rangedStrength: 0 },
        landing: { x: 58, z: 42 },
        bySarcophagus: { x: 55, z: 42 },
        sarcophagus: { x: 53, z: 41, width: 2, height: 3 },
        stairs: { x: 58, z: 39, width: 1, height: 3 },
        effect: "Defiler: 25% of hits ignore your armour and go through Protect from Melee (max 15 through it).",
    },
};

/** Set effects fire on a quarter of attacks, Ahrim's aura on a fifth (wiki); the server's 3:1 weighting. */
export const EFFECT_ODDS = 4;
export const AHRIM_AURA_ODDS = 5;

/** Dharok's max hit by missing hitpoints (Mod Ash via the wiki: 29 at full, 57 at 1). */
export function dharokMax(hp: number, maxHp = 100, base = 29): number {
    const missing = Math.max(0, maxHp - hp);
    return Math.floor(base * (1 + (missing / 100) * (maxHp / 100)));
}

/** Verac's Defiler hits through Protect from Melee at two thirds (server; the wiki's 23 -> 15). */
export const VERAC_THROUGH_PRAYER = 0.67;

export type AhrimSpell = "wave" | "confuse" | "weaken" | "curse";

/** Ahrim mostly casts Fire Wave, now and then a curse (server weights 18:1:1:1). */
export function ahrimSpell(rng: Rng): AhrimSpell {
    const roll = rng.nextInt(21);
    return roll < 18 ? "wave" : roll === 18 ? "confuse" : roll === 19 ? "weaken" : "curse";
}

/** Curses lower their stat by 5% on a hit; the aura takes 5 Strength. */
export const CURSE_PERCENT = 5;
export const AURA_STRENGTH = 5;

/** Crypt prayer drain (wiki): every 18 seconds, 8 points plus one per brother killed. */
export const CRYPT_DRAIN_TICKS = 30;
export const cryptDrain = (slain: number) => 8 + slain;

export type CryptMonster = "skeleton" | "bloodworm" | "rat" | "giantRat" | "spider" | "giantSpider";

/** Monster levels (wiki); reward potential is the sum of what you kill, plus 2 per brother, capped at 1,012. */
export const MONSTER_LEVELS: Record<CryptMonster, number> = { skeleton: 77, bloodworm: 52, rat: 43, giantRat: 76, spider: 56, giantSpider: 79 };
export const MAX_POTENTIAL = 1000;
export const MAX_REWARD_POTENTIAL = 1012;

/** What a door spawns (wiki): 12/128 a brother still alive, 52 skeleton, 32 bloodworm, 32 crypt rat; nothing past 11 in the room. */
export const DOOR_ROLL = 128;
export const DOOR_BROTHER = 12;
export const DOOR_SKELETON = 52;
export const DOOR_BLOODWORM = 32;
export const MAX_ROOM_ENEMIES = 11;

/** The monsters a door can let out; the rest only stand in their own rooms. */
export type DoorMonster = Extract<CryptMonster, "skeleton" | "bloodworm" | "rat">;

export type DoorSpawn = { brother: BrotherKey } | { monster: DoorMonster } | null;

export function doorSpawn(rng: Rng, alive: readonly BrotherKey[], brotherOut: boolean, looted: boolean, roomEnemies: number): DoorSpawn {
    if (roomEnemies >= MAX_ROOM_ENEMIES) return null;
    const brotherRoll = looted || rng.nextInt(DOOR_ROLL) < DOOR_BROTHER;
    if (brotherRoll && alive.length > 0 && !brotherOut) return { brother: rng.pick(alive) };
    const roll = rng.nextInt(DOOR_SKELETON + DOOR_BLOODWORM * 2);
    return { monster: roll < DOOR_SKELETON ? "skeleton" : roll < DOOR_SKELETON + DOOR_BLOODWORM ? "bloodworm" : "rat" };
}

export type Corner = "SW" | "NW" | "NE" | "SE";

export const CORNERS: readonly Corner[] = ["SW", "NW", "NE", "SE"];

/** Tunnel doorways (cache varbits barrows_door_a..p), each a passage with a door leaf pair at both ends. */
export type Doorway = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "I" | "J" | "K" | "L" | "M" | "N" | "O" | "P";

export const CENTRE_DOORWAYS: readonly Doorway[] = ["J", "L", "I", "E"];

/** The doorways around each corner room, from the server's port (one of them is left open per run). */
export const CORNER_DOORWAYS: Record<Corner, readonly Doorway[]> = {
    SW: ["B", "P", "K", "N"],
    NW: ["A", "B", "C", "D"],
    NE: ["A", "H", "G", "F"],
    SE: ["P", "H", "O", "M"],
};

/** Where each corner's ladder up stands, region 14231 plane 0. */
export const CORNER_LADDERS: Record<Corner, Tile> = {
    SW: { x: 14, z: 14 },
    NW: { x: 14, z: 48 },
    NE: { x: 48, z: 48 },
    SE: { x: 48, z: 14 },
};

/** The chest in the middle room, region 14231 plane 0. */
export const CHEST: Footprint = { x: 31, z: 31, width: 2, height: 2 };

/** The puzzle door tiles into the chest room (server port). */
export const PUZZLE_DOOR_TILES: readonly Tile[] = [
    { x: 31, z: 19 },
    { x: 32, z: 19 },
    { x: 20, z: 31 },
    { x: 20, z: 30 },
    { x: 32, z: 42 },
    { x: 31, z: 42 },
    { x: 43, z: 30 },
    { x: 43, z: 31 },
];

/** A tunnel door leaf: its doorway, tile and wall side (cache angle: 0 west, 1 north, 2 east, 3 south edge). */
export interface DoorLeaf {
    doorway: Doorway;
    tile: Tile;
    angle: number;
}

/** Every door leaf in the tunnels (region 14231 plane 0, cache map locs barrows_door_*_r/_l). */
export const DOOR_LEAVES: readonly DoorLeaf[] = (
    [
    ["A", 14, 54, 3],
    ["A", 15, 54, 3],
    ["A", 48, 54, 3],
    ["A", 49, 54, 3],
    ["B", 8, 13, 2],
    ["B", 8, 14, 2],
    ["B", 8, 47, 2],
    ["B", 8, 48, 2],
    ["C", 14, 37, 3],
    ["C", 14, 41, 1],
    ["C", 15, 37, 3],
    ["C", 15, 41, 1],
    ["D", 21, 47, 0],
    ["D", 21, 48, 0],
    ["D", 25, 47, 2],
    ["D", 25, 48, 2],
    ["E", 31, 37, 3],
    ["E", 31, 41, 1],
    ["E", 32, 37, 3],
    ["E", 32, 41, 1],
    ["F", 38, 47, 0],
    ["F", 38, 48, 0],
    ["F", 42, 47, 2],
    ["F", 42, 48, 2],
    ["G", 48, 37, 3],
    ["G", 48, 41, 1],
    ["G", 49, 37, 3],
    ["G", 49, 41, 1],
    ["H", 55, 13, 0],
    ["H", 55, 14, 0],
    ["H", 55, 47, 0],
    ["H", 55, 48, 0],
    ["I", 21, 30, 0],
    ["I", 21, 31, 0],
    ["I", 25, 30, 2],
    ["I", 25, 31, 2],
    ["J", 38, 30, 0],
    ["J", 38, 31, 0],
    ["J", 42, 30, 2],
    ["J", 42, 31, 2],
    ["K", 14, 20, 3],
    ["K", 14, 24, 1],
    ["K", 15, 20, 3],
    ["K", 15, 24, 1],
    ["L", 31, 20, 3],
    ["L", 31, 24, 1],
    ["L", 32, 20, 3],
    ["L", 32, 24, 1],
    ["M", 48, 20, 3],
    ["M", 48, 24, 1],
    ["M", 49, 20, 3],
    ["M", 49, 24, 1],
    ["N", 21, 13, 0],
    ["N", 21, 14, 0],
    ["N", 25, 13, 2],
    ["N", 25, 14, 2],
    ["O", 38, 13, 0],
    ["O", 38, 14, 0],
    ["O", 42, 13, 2],
    ["O", 42, 14, 2],
    ["P", 14, 7, 1],
    ["P", 15, 7, 1],
    ["P", 48, 7, 1],
    ["P", 49, 7, 1]
    ] as const
).map(([doorway, x, z, angle]) => ({ doorway, tile: { x, z }, angle }));

/** The tile on [from]'s side of [leaf]'s wall, where it is opened from. */
export function doorSide(leaf: DoorLeaf, from: Tile): Tile {
    const { x, z } = leaf.tile;
    switch (leaf.angle) {
        case 0:
            return from.x < x ? { x: x - 1, z } : { x, z };
        case 2:
            return from.x <= x ? { x, z } : { x: x + 1, z };
        case 1:
            return from.z <= z ? { x, z } : { x, z: z + 1 };
        default:
            return from.z < z ? { x, z: z - 1 } : { x, z };
    }
}

/** Where opening [leaf] from [from] puts the player: straight through, on the far side (server crossingTile). */
export function doorCrossing(leaf: DoorLeaf, from: Tile): Tile {
    const { x, z } = leaf.tile;
    switch (leaf.angle) {
        case 0:
            return { x: from.x < x ? x : x - 1, z: from.z };
        case 2:
            return { x: from.x <= x ? x + 1 : x, z: from.z };
        case 1:
            return { x: from.x, z: from.z <= z ? z + 1 : z };
        default:
            return { x: from.x, z: from.z < z ? z : z - 1 };
    }
}

export interface CryptMonsterSpec {
    name: string;
    hp: number;
    maxHit: number;
    style: "stab" | "slash" | "crush";
    stats: { attack: number; strength: number; defence: number };
    defence: { stab: number; slash: number; crush: number; magic: number; range: number };
    size?: number;
}

/** Tunnel monsters (wiki infoboxes; all attack every 4 ticks). Armed skeletons slash, unarmed crush. */
export const CRYPT_MONSTERS: Record<CryptMonster, CryptMonsterSpec> = {
    skeleton: {
        name: "Skeleton",
        hp: 51,
        maxHit: 10,
        style: "crush",
        stats: { attack: 72, strength: 72, defence: 72 },
        defence: { stab: 5, slash: 5, crush: -5, magic: 0, range: 0 },
    },
    bloodworm: {
        name: "Bloodworm",
        hp: 45,
        maxHit: 3,
        style: "stab",
        stats: { attack: 80, strength: 20, defence: 35 },
        defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    },
    rat: {
        name: "Crypt rat",
        hp: 35,
        maxHit: 3,
        style: "stab",
        stats: { attack: 70, strength: 20, defence: 20 },
        defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    },
    giantRat: {
        name: "Giant crypt rat",
        hp: 70,
        maxHit: 6,
        style: "stab",
        stats: { attack: 80, strength: 50, defence: 65 },
        defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
        size: 2,
    },
    spider: {
        name: "Crypt spider",
        hp: 60,
        maxHit: 6,
        style: "stab",
        stats: { attack: 45, strength: 47, defence: 45 },
        defence: { stab: 20, slash: 20, crush: 10, magic: 17, range: 20 },
    },
    giantSpider: {
        name: "Giant crypt spider",
        hp: 80,
        maxHit: 8,
        style: "stab",
        stats: { attack: 65, strength: 67, defence: 65 },
        defence: { stab: 20, slash: 20, crush: 10, magic: 17, range: 20 },
    },
};

export const CRYPT_MONSTER_SPEED = 4;

/** A tunnel monster that always stands in the tunnels (not let out by a door), on its spawn tile. */
export interface TunnelSpawn {
    monster: CryptMonster;
    /** Which of the cache's look-alike npcs it is (the giant crypt rats come in three). */
    variant: number;
    tile: Tile;
}

/**
 * The tunnels' own monsters (cache map spawns, region 14231 plane 0; the wiki's location pins agree): giant crypt
 * rats and crypt rats in the west room, crypt spiders and giant ones in the east, bloodworms in the south and
 * skeletons in the north. Door spawns come on top of these.
 */
export const TUNNEL_SPAWNS: readonly TunnelSpawn[] = (
    [
        ["bloodworm", 0, 28, 11], ["bloodworm", 0, 29, 15], ["bloodworm", 0, 31, 12], ["bloodworm", 0, 32, 15],
        ["bloodworm", 0, 32, 18], ["bloodworm", 0, 35, 11], ["bloodworm", 0, 35, 15],
        ["giantRat", 0, 13, 28], ["giantRat", 0, 16, 33], ["giantRat", 1, 12, 32], ["giantRat", 2, 17, 30],
        ["rat", 0, 11, 30], ["rat", 0, 14, 26], ["rat", 0, 14, 34], ["rat", 0, 15, 31], ["rat", 0, 17, 28], ["rat", 0, 19, 31],
        ["giantSpider", 0, 46, 31], ["giantSpider", 0, 47, 27], ["giantSpider", 0, 47, 33],
        ["giantSpider", 0, 50, 33], ["giantSpider", 0, 51, 28], ["giantSpider", 0, 52, 30],
        ["spider", 0, 46, 29], ["spider", 0, 47, 34], ["spider", 0, 49, 31], ["spider", 0, 50, 27], ["spider", 0, 52, 33],
        ["skeleton", 1, 28, 45], ["skeleton", 0, 29, 49], ["skeleton", 2, 31, 50],
        ["skeleton", 0, 33, 43], ["skeleton", 3, 34, 49], ["skeleton", 2, 35, 45],
    ] as const
).map(([monster, variant, x, z]) => ({ monster, variant, tile: { x, z } }));

/** Ticks before a killed tunnel monster stands on its spawn again (wiki infobox respawn). */
export const TUNNEL_RESPAWN_TICKS = 50;

/**
 * An ordinary npc's ranges (the cache's npc type defaults, as the server reads them): it wanders up to 5 tiles from
 * its spawn, notices a player 5 tiles away, and gives up a chase once its target is more than max range plus its
 * reach (7 + 1) from the spawn.
 */
export const WANDER_RANGE = 5;
export const HUNT_RANGE = 5;
export const CHASE_RANGE = 7 + 1;
/** Each idle tick there's a 1 in 8 chance it sets off for a random tile in its wander range (server NpcWanderModeProcessor). */
export const WANDER_ODDS = 8;

const chebyshevTiles = (a: Tile, b: Tile) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));

/** A tile a tunnel monster idling round [home] sets off for this tick, or null when it stays put. */
export function wanderTarget(rng: Rng, home: Tile): Tile | null {
    if (rng.nextInt(WANDER_ODDS) !== 0) return null;
    return { x: home.x - WANDER_RANGE + rng.nextInt(WANDER_RANGE * 2 + 1), z: home.z - WANDER_RANGE + rng.nextInt(WANDER_RANGE * 2 + 1) };
}

/** Whether a tunnel monster at [at] notices a player at [player] (it also needs a clear line of sight). */
export const notices = (at: Tile, player: Tile) => chebyshevTiles(at, player) <= HUNT_RANGE;

/** Whether a tunnel monster at [at] has strayed past its wander range (after a chase) and walks straight home. */
export const strayed = (home: Tile, at: Tile) => chebyshevTiles(home, at) > WANDER_RANGE;

/** Whether a tunnel monster keeps chasing a player at [player], or turns back to [home]. */
export const keepsChasing = (home: Tile, player: Tile) => chebyshevTiles(home, player) <= CHASE_RANGE;

export type PuzzleType = "arrows" | "squares" | "offset" | "shapes";

/** Barrows puzzle models (if3 interface 25): the three shown, then the three choices with the answer first. */
export const PUZZLES: Record<PuzzleType, { shown: readonly number[]; choices: readonly number[] }> = {
    arrows: { shown: [6716, 6717, 6718], choices: [6713, 6714, 6715] },
    squares: { shown: [6722, 6723, 6724], choices: [6719, 6720, 6721] },
    offset: { shown: [6728, 6729, 6730], choices: [6725, 6726, 6727] },
    shapes: { shown: [6734, 6735, 6736], choices: [6731, 6732, 6733] },
};

export interface Puzzle {
    type: PuzzleType;
    /** The choices in the order shown; [answer] is the right one. */
    choices: number[];
    answer: number;
}

export function rollPuzzle(rng: Rng): Puzzle {
    const type = rng.pick(Object.keys(PUZZLES) as PuzzleType[]);
    const choices = rng.shuffle(PUZZLES[type].choices);
    return { type, choices, answer: PUZZLES[type].choices[0] };
}

/**
 * One trip to the Barrows: which crypt hides the tunnel, who is slain, reward potential, the tunnel layout
 * (ladder corner and open doorways) and the chest. Engine-neutral port of the server's BarrowsState.
 */
export class BarrowsRun {
    hidden: BrotherKey;
    corner: Corner;
    openCorner = 0;
    openCentre = 0;
    puzzleSolved = false;
    looted = false;
    chestOpen = false;
    monsterPotential = 0;
    readonly slain = new Set<BrotherKey>();

    constructor(private readonly rng: Rng) {
        this.hidden = rng.pick(BROTHER_KEYS);
        this.corner = rng.pick(CORNERS);
        this.shiftDoorways();
    }

    shiftDoorways() {
        this.openCorner = this.rng.nextInt(CORNER_DOORWAYS[this.corner].length);
        this.openCentre = this.rng.nextInt(CENTRE_DOORWAYS.length);
    }

    /** Doorways that won't open this run: all but one round the ladder's corner and all but one into the middle. */
    get shut(): Set<Doorway> {
        const corner = CORNER_DOORWAYS[this.corner];
        return new Set([...corner.filter((_, i) => i !== this.openCorner), ...CENTRE_DOORWAYS.filter((_, i) => i !== this.openCentre)]);
    }

    get alive(): BrotherKey[] {
        return BROTHER_KEYS.filter((key) => !this.slain.has(key));
    }

    get potential(): number {
        return Math.min(this.monsterPotential, MAX_POTENTIAL) + this.slain.size * 2;
    }

    kill(target: BrotherKey | CryptMonster) {
        if (this.looted) return;
        if (target in BROTHERS) {
            const key = target as BrotherKey;
            if (this.slain.has(key)) return;
            this.slain.add(key);
            this.monsterPotential = Math.min(MAX_POTENTIAL, this.monsterPotential + BROTHERS[key].level);
            return;
        }
        this.monsterPotential = Math.min(MAX_POTENTIAL, this.monsterPotential + MONSTER_LEVELS[target as CryptMonster]);
    }

    /** A wrong answer moves the ladder and reshuffles which doors open (wiki). */
    answer(puzzle: Puzzle, choice: number): boolean {
        if (choice === puzzle.answer) {
            this.puzzleSolved = true;
            return true;
        }
        this.corner = this.rng.pick(CORNERS.filter((c) => c !== this.corner));
        this.shiftDoorways();
        return false;
    }

    loot(): LootItem[] {
        if (this.looted) return [];
        const stacked = new Map<string, LootItem>();
        for (const item of rollChest(this.rng, [...this.slain], this.potential)) {
            const same = stacked.get(item.obj);
            if (same) same.count += item.count;
            else stacked.set(item.obj, { ...item });
        }
        this.looted = true;
        return [...stacked.values()];
    }
}

export interface LootItem {
    /** Item name, as the wiki writes it. */
    name: string;
    /** Its gameval, for the reward window's icon. */
    obj: string;
    count: number;
}

const piece = (name: string, obj: string) => ({ name, obj });

/** Each brother's four pieces (wiki item names). */
export const BROTHER_ITEMS: Record<BrotherKey, readonly { name: string; obj: string }[]> = {
    ahrim: [
        piece("Ahrim's hood", "obj.barrows_ahrim_head"),
        piece("Ahrim's staff", "obj.barrows_ahrim_weapon"),
        piece("Ahrim's robetop", "obj.barrows_ahrim_body"),
        piece("Ahrim's robeskirt", "obj.barrows_ahrim_legs"),
    ],
    dharok: [
        piece("Dharok's helm", "obj.barrows_dharok_head"),
        piece("Dharok's greataxe", "obj.barrows_dharok_weapon"),
        piece("Dharok's platebody", "obj.barrows_dharok_body"),
        piece("Dharok's platelegs", "obj.barrows_dharok_legs"),
    ],
    guthan: [
        piece("Guthan's helm", "obj.barrows_guthan_head"),
        piece("Guthan's warspear", "obj.barrows_guthan_weapon"),
        piece("Guthan's platebody", "obj.barrows_guthan_body"),
        piece("Guthan's chainskirt", "obj.barrows_guthan_legs"),
    ],
    karil: [
        piece("Karil's coif", "obj.barrows_karil_head"),
        piece("Karil's crossbow", "obj.barrows_karil_weapon"),
        piece("Karil's leathertop", "obj.barrows_karil_body"),
        piece("Karil's leatherskirt", "obj.barrows_karil_legs"),
    ],
    torag: [
        piece("Torag's helm", "obj.barrows_torag_head"),
        piece("Torag's hammers", "obj.barrows_torag_weapon"),
        piece("Torag's platebody", "obj.barrows_torag_body"),
        piece("Torag's platelegs", "obj.barrows_torag_legs"),
    ],
    verac: [
        piece("Verac's helm", "obj.barrows_verac_head"),
        piece("Verac's flail", "obj.barrows_verac_weapon"),
        piece("Verac's brassard", "obj.barrows_verac_body"),
        piece("Verac's plateskirt", "obj.barrows_verac_legs"),
    ],
};

const MAIN_TABLE: readonly { name: string; obj: string; upTo: number; divisor: number }[] = [
    { name: "Coins", obj: "obj.coins", upTo: 380, divisor: 0.5 },
    { name: "Mind rune", obj: "obj.mindrune", upTo: 505, divisor: 1.5 },
    { name: "Chaos rune", obj: "obj.chaosrune", upTo: 630, divisor: 4.5 },
    { name: "Death rune", obj: "obj.deathrune", upTo: 755, divisor: 9 },
    { name: "Blood rune", obj: "obj.bloodrune", upTo: 880, divisor: 20 },
    { name: "Bolt rack", obj: "obj.barrows_karil_ammo", upTo: 1005, divisor: 25 },
];

/**
 * The chest (wiki, Chest (Barrows); server BarrowsLoot): one roll plus one per brother killed; each roll is a
 * piece of a killed brother's set at 1/(450 - 58 x brothers), otherwise the main table up to the reward potential.
 * Clue scrolls are left out.
 */
export function rollChest(rng: Rng, slain: readonly BrotherKey[], potential: number): LootItem[] {
    if (potential <= 0) return [];
    const pieces = slain.flatMap((key) => BROTHER_ITEMS[key]);
    const denominator = Math.max(1, 450 - 58 * slain.length);
    const loot: LootItem[] = [];
    for (let i = 0; i < 1 + slain.length; i++) {
        if (pieces.length > 0 && rng.nextInt(denominator) === 0) {
            loot.push({ ...pieces.splice(rng.nextInt(pieces.length), 1)[0], count: 1 });
            continue;
        }
        const roll = 1 + rng.nextInt(Math.min(potential, MAX_REWARD_POTENTIAL));
        if (roll >= 1006 && roll <= 1008) loot.push({ name: "Loop half of key", obj: "obj.keyhalf2", count: 1 });
        else if (roll >= 1009 && roll <= 1011) loot.push({ name: "Tooth half of key", obj: "obj.keyhalf1", count: 1 });
        else if (roll === MAX_REWARD_POTENTIAL) loot.push({ name: "Dragon med helm", obj: "obj.dragon_med_helm", count: 1 });
        else {
            const entry = MAIN_TABLE.find((e) => roll <= e.upTo)!;
            loot.push({ name: entry.name, obj: entry.obj, count: Math.floor(roll / entry.divisor) });
        }
    }
    return loot;
}

/** Rocks fall on the way out once the chest is looted (server: 0-6 every crypt tick). */
export const ROCKFALL_MAX = 6;

/**
 * Digging within this many tiles of a mound's middle breaks into its crypt. The OSRS Wiki's dig spots (the tile pack)
 * sit up to 4 tiles out on Ahrim's and Karil's mounds, where the cache terrain is still the mound's slope.
 */
export const MOUND_RADIUS = 4;

/** The brother whose mound [at] (a surface tile) stands on, if any. */
export function moundAt(at: Tile): BrotherKey | null {
    return BROTHER_KEYS.find((key) => Math.abs(at.x - BROTHERS[key].mound.x) <= MOUND_RADIUS && Math.abs(at.z - BROTHERS[key].mound.z) <= MOUND_RADIUS) ?? null;
}

/** A brother or crypt monster this far from the player (or on another floor) goes away (server LEASH_DISTANCE). */
export const LEASH_DISTANCE = 15;
