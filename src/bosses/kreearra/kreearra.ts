import type { Rng } from "../../core/rng.js";
import { Tile, tile } from "../../core/tile.js";

/**
 * Kree'arra's fight rules, engine-neutral (OSRS Wiki: Kree'arra, Kree'arra/Strategies, the three bodyguards' pages).
 * Coordinates are region-local cache tiles (x east, z north) of region 11346, plane 2.
 */

export const KREE_SIZE = 5;
/** Infobox attack speed: one attack every 3 ticks. */
export const KREE_ATTACK_SPEED = 3;
/** Infobox max hits; the claw is "up to 26" on the strategy page, 25 in the infobox: the page's number is used. */
export const KREE_MAX = { ranged: 69, magic: 21, melee: 26 } as const;
/** Share of his distance attacks that are the blue (magic) tornado; the wiki gives no split. Guess (Kronos: 4 in 10). */
export const MAGIC_SHARE = 0.4;
/** Wiki LocLines (instance spawns on the server agree): Kree'arra and his bodyguards' south-west tiles. */
export const SPAWNS = {
    kree: tile(16, 54),
    geerin: tile(12, 51),
    kilisa: tile(17, 49),
    skree: tile(24, 55),
} as const;

/** Where you come in: the tile inside the chamber's south door. */
export const PLAYER_START = tile(23, 48);

/** The chamber's floor (the door's tile included): x 8-25, z 48-60. */
export const FLOOR = { minX: 8, maxX: 25, minZ: 48, maxZ: 60 } as const;

export type KreeAttack = "ranged" | "magic" | "claw";

/**
 * His attack this turn. Both tornadoes hit everyone in the room; the claw needs him beside you and happens only
 * while nobody is targeting him (then he flies to his target to swipe at it).
 */
export function pickAttack(rng: Rng, opts: { adjacent: boolean; targeted: boolean }): KreeAttack {
    if (!opts.targeted && opts.adjacent) return "claw";
    return rng.next() < MAGIC_SHARE ? "magic" : "ranged";
}

/** -1, 0 or 1. */
const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);

/**
 * Where his ranged tornado throws [player]: one tile straight away from the closest of his tiles, diagonal when
 * you're off a corner. Null when you're under him, or the tile behind you is a wall: in a corner of the chamber
 * he can't push you anywhere (the strategy page's tip). [canStep] says whether a single step between two
 * neighbouring tiles is open.
 */
export function knockback(player: Tile, kree: Tile, size: number, canStep: (from: Tile, to: Tile) => boolean): Tile | null {
    const closestX = Math.max(kree.x, Math.min(player.x, kree.x + size - 1));
    const closestZ = Math.max(kree.z, Math.min(player.z, kree.z + size - 1));
    const dx = sign(player.x - closestX);
    const dz = sign(player.z - closestZ);
    if (dx === 0 && dz === 0) return null;
    const to = tile(player.x + dx, player.z + dz);
    return canStep(player, to) ? to : null;
}

/** The bodyguards (infoboxes): every one attacks every 5 ticks; ranged and magic ones from up to 10 tiles away (captured on Graardor's sergeants; the other rooms are assumed to match). */
export const BODYGUARD_ATTACK_SPEED = 5;
export const BODYGUARD_REACH = 10;

export const BODYGUARDS = {
    kilisa: { name: "Flight Kilisa", style: "melee", max: 15 },
    skree: { name: "Wingman Skree", style: "magic", max: 16 },
    geerin: { name: "Flockleader Geerin", style: "ranged", max: 25 },
} as const;
