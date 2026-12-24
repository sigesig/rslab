import type { Mob } from "osrs-sdk";

/** A mob flinches at a hit unless it is dying or still mid-swing. */
const SWING_TICKS = 2;

export function playDefend(mob: Mob, animation: number) {
  if (mob.dying >= 0 || mob.currentStats.hitpoint <= 0) return;
  if (mob.attackDelay > mob.attackSpeed - SWING_TICKS) return;
  mob.playAnimation(animation);
}
