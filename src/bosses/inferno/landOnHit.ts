const CYCLES_PER_TICK = 30;

export interface Flight {
    start: number;
    end: number;
}

/**
 * When an npc's projectile should fly (20 ms client cycles from launch) to arrive on the tick its hitsplat shows,
 * as the client draws it: upstream's flight length (so its speed) is kept and it launches earlier instead.
 * The engine lands the visual on the projectile's last delay tick, but a target that resolves its hits later in
 * the same tick (the player, when an npc attacks in the npc phase) counts the first delay tick at once, so the
 * hitsplat came a tick before the shot arrived; upstream's extra -1 tick on some shots made it two.
 * Null when the hit lands on the launch tick and there is nothing to move.
 */
export function landOnHit(flight: Flight, delay: number, targetResolvesLater: boolean): Flight | null {
    const hitTicks = delay - (targetResolvesLater ? 1 : 0);
    if (hitTicks <= 0) return null;
    const length = Math.max(1, flight.end - flight.start);
    const end = hitTicks * CYCLES_PER_TICK;
    return { start: Math.max(0, end - length), end };
}
