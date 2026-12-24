import { Projanim, projanimEnd } from "../../core/projanims.js";

/** Client cycles (20 ms) in a game tick. */
export const CYCLES_PER_TICK = 30;

/**
 * When a projectile attack [distance] tiles away lands: the last whole tick its flight reaches, at least 1 (packet
 * captures by Scim.GG: floor(end / 30) for every npc shot measured, the wiki's Hit delay tables say the same). The
 * live client still draws up to 29 cycles of flight after that hitsplat; here the projectile is drawn a little
 * faster, so it arrives with its hit.
 */
export function shotTiming(type: Projanim, distance: number): { arrive: number; ticks: number } {
    const end = projanimEnd(type, distance);
    const ticks = Math.max(1, Math.floor(end / CYCLES_PER_TICK));
    return { arrive: Math.min(end, ticks * CYCLES_PER_TICK), ticks };
}
