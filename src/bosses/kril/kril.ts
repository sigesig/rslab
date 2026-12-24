import type { Rng } from "../../core/rng.js";
import { tile } from "../../core/tile.js";

/**
 * K'ril Tsutsaroth's fight rules, engine-neutral (OSRS Wiki: K'ril Tsutsaroth, K'ril Tsutsaroth/Strategies and the
 * three bodyguards' pages). Coordinates are region-local cache tiles (x east, z north) of region 11603, plane 2.
 */

export const KRIL_SIZE = 5;
/** Infobox attack speed: one attack every 6 ticks. */
export const KRIL_ATTACK_SPEED = 6;
export const KRIL_MELEE_MAX = 46;
/** Mod Ash: the shock wave hits 10-30 when it hits. */
export const KRIL_MAGIC = { min: 10, max: 30 } as const;
/** Mod Ash: the prayer smash deals 35-49, evenly spread, through prayer and defence. */
export const KRIL_SMASH = { min: 35, max: 49 } as const;
/** The melee hit poisons from 16, even through Protect from Melee. */
export const KRIL_POISON = 16;
/** How often a melee swing poisons; the wiki says only "a chance". Guess (Kronos: 1 in 8). */
export const POISON_CHANCE = 1 / 8;
/** Mod Ash: 2/3 of his attacks are melee, 1/3 the shock wave. */
export const MAGIC_SHARE = 1 / 3;
/** Wiki: "1 in every 9 hits instead of a melee attack", only while his target prays Protect from Melee. */
export const SMASH_SHARE = 1 / 9;
export const SMASH_YELL = "YARRRRRRR!";

/** Wiki LocLines (the server's instance spawns agree): K'ril and his bodyguards' south-west tiles. */
export const SPAWNS = {
    kril: tile(45, 10),
    balfrug: tile(41, 7),
    tstanon: tile(52, 16),
    zakln: tile(39, 15),
} as const;

/** Where you come in: the tile inside the chamber's north door. */
export const PLAYER_START = tile(45, 19);

/** The chamber's floor: x 38-56, z 6-19. */
export const FLOOR = { minX: 38, maxX: 56, minZ: 6, maxZ: 19 } as const;

export type KrilAttack = "melee" | "magic" | "smash";

/**
 * His attack this turn, or null while he can't reach you: both his attacks need you in melee range (the strategy
 * page: "his magic attack can only be used against players in melee range"), so out of reach he walks.
 */
export function pickAttack(rng: Rng, opts: { inMelee: boolean; prayingMelee: boolean }): KrilAttack | null {
    if (!opts.inMelee) return null;
    if (rng.next() < MAGIC_SHARE) return "magic";
    if (opts.prayingMelee && rng.next() < SMASH_SHARE) return "smash";
    return "melee";
}

/** Prayer points the smash drains: half of what's left, rounded down; a spectral spirit shield halves that again. */
export function smashDrain(prayer: number, spectral: boolean): number {
    return Math.floor(prayer / (spectral ? 4 : 2));
}

/** The bodyguards (infoboxes): every one attacks every 5 ticks; ranged and magic ones from up to 10 tiles away (captured on Graardor's sergeants; the other rooms are assumed to match). */
export const BODYGUARD_ATTACK_SPEED = 5;
export const BODYGUARD_REACH = 10;

export const BODYGUARDS = {
    tstanon: { name: "Tstanon Karlak", style: "melee", max: 15 },
    balfrug: { name: "Balfrug Kreeyath", style: "magic", max: 16 },
    zakln: { name: "Zakl'n Gritch", style: "ranged", max: 21 },
} as const;
