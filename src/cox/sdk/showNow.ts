import type { Mob, Region } from "osrs-sdk";

/**
 * Draws a mob added mid-tick from this tick on. The engine holds those until the next tick, which leaves a gap where
 * one thing takes another's place and cuts a short-lived thing's time on screen.
 */
export function showNow(region: Region, mob: Mob) {
    const waiting = region.newMobs.indexOf(mob);
    if (waiting < 0) return;
    region.newMobs.splice(waiting, 1);
    region.mobs.unshift(mob);
}
