/*
 * Sol Heredit's attack choice and crystal timings, as measured in Scim.GG's packet captures
 * (github.com/scimgg/scimgg, docs/encounters/sol-heredit-facts-spec.md; their code is MIT).
 * Phase ids: 0 above 90% hitpoints, 1 from 90%, 2 from 75%, 3 from 50%, 4 from 25%, 5 (enraged) from 10%.
 */

/** Spear and shield hits: the higher of two 0..44 rolls, no accuracy roll. */
export const REGULAR_MAX_HIT = 44;
/** A special needs this many regular attacks since the last one: 4 above 50%, 3 from 50% to 25%, 2 below. */
export const SPECIAL_MIN_REGULARS = [4, 4, 4, 3, 2, 2] as const;
/** At the minimum spacing a special comes 18% of the time, 5% more per further regular, at most 32%. */
export const SPECIAL_BASE_CHANCE = 0.18;
export const SPECIAL_CHANCE_STEP = 0.05;
export const SPECIAL_CHANCE_CAP = 0.32;
/** Crystals are ready to fire again 22-29 ticks after firing, 5 once Sol is enraged. */
export const LASER_READY_MIN = 22;
export const LASER_READY_MAX = 29;
export const LASER_READY_ENRAGED = 5;

export type SolSpecial = "triple" | "grapple";

export const regularDamage = (random: () => number) =>
    Math.max(Math.floor(random() * (REGULAR_MAX_HIT + 1)), Math.floor(random() * (REGULAR_MAX_HIT + 1)));

/** The chance that Sol's next attack is a special, after [regulars] regular attacks since the last one. */
export function specialChance(phaseId: number, regulars: number): number {
    if (phaseId < 1) return 0;
    const min = SPECIAL_MIN_REGULARS[Math.min(phaseId, SPECIAL_MIN_REGULARS.length - 1)];
    if (regulars < min) return 0;
    return Math.min(SPECIAL_CHANCE_CAP, SPECIAL_BASE_CHANCE + SPECIAL_CHANCE_STEP * (regulars - min));
}

/** Which special: only the triple from 90% to 75%, then grapple or triple evenly. */
export function pickSpecial(phaseId: number, random: () => number): SolSpecial {
    return phaseId < 2 || random() < 0.5 ? "triple" : "grapple";
}

export const laserReadyTicks = (enraged: boolean, random: () => number) =>
    enraged ? LASER_READY_ENRAGED : LASER_READY_MIN + Math.floor(random() * (LASER_READY_MAX - LASER_READY_MIN + 1));
