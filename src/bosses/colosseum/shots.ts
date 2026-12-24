import type { NpcShot } from "../../boss-kit/shot.js";

/**
 * The Colosseum's projectiles as recorded in the game (Scim.GG, MIT: docs/encounters/fortis-colosseum-facts-spec.md
 * and sol-heredit-facts-spec.md). Distances are from the attacker's centre tile to its target's tile.
 */

/** Lands three ticks after the cast up to 8 tiles off, four at 9 and 10. */
export function shamanShot(distance: number): NpcShot {
    return { start: 67, end: Math.max(80, 67 + 4 * distance), hitTicks: distance <= 8 ? 3 : 4, heights: [172, 146], angle: 14, progress: 32 };
}

export const JAVELIN_SHOT: NpcShot = { start: 58, end: 90, hitTicks: 3, heights: [200, 138], angle: 16, progress: 0 };

export function shockwaveShot(distance: number): NpcShot {
    const end = 76 + 8 * distance;
    return { start: 50, end, hitTicks: Math.floor(end / 30), heights: [158, 100], angle: 0, progress: 40 };
}

export const ARCHER_SHOT: NpcShot = { start: 10, end: 30, hitTicks: 1, heights: [163, 146], angle: 15, progress: 64 };
export const SEER_SHOT: NpcShot = { start: 10, end: 30, hitTicks: 1, heights: [172, 124], angle: 16, progress: 64 };

/** Manticore orbs in the order they leave: each lands a tick after its throw. */
export const ORB_HEIGHTS = [300, 400, 500] as const;
export function orbShot(index: number): NpcShot {
    return { start: 0, end: 30, hitTicks: 1, heights: [ORB_HEIGHTS[index], 50], angle: 0, progress: index === 0 ? 50 : 0 };
}

export const TOTEM_SHOT: NpcShot = { start: 90, end: 180, hitTicks: 6, heights: [220, 138], angle: 0, progress: 0 };
