/** Ring of recoil (wiki): 40 damage in all before it shatters. */
export const RECOIL_CHARGES = 40;

/**
 * Damage a recoil ring sends back for [damage] taken: floor(damage / 10) + 1, capped by the [charges] left.
 * Pass Infinity for a ring of suffering, which never runs out.
 */
export function recoilOf(damage: number, charges: number): number {
    if (damage <= 0 || charges <= 0) return 0;
    return Math.min(Math.floor(damage / 10) + 1, charges);
}
