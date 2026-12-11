import { Projanim, projanimEnd } from "../../core/projanims.js";

/** Client cycles (20 ms) in a game tick. */
export const CYCLES_PER_TICK = 30;

/**
 * When a projectile attack [distance] tiles away lands: the client cycle its projanim arrives on, and the tick its
 * hit lands (the first tick at or after the arrival, at least 1), so the hitsplat never shows before the projectile.
 */
export function shotTiming(type: Projanim, distance: number): { arrive: number; ticks: number } {
    const arrive = projanimEnd(type, distance);
    return { arrive, ticks: Math.max(1, Math.ceil(arrive / CYCLES_PER_TICK)) };
}
