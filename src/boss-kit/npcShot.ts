import type { ProjectileOptions, Unit } from "osrs-sdk";
import { ClientFlight } from "./clientFlight";
import type { NpcShot } from "./shot.js";

const TARGET_HEIGHT = 0.5;

/**
 * Hit delay and flight of [shot] thrown now. The player resolves hits later in the same tick, other npcs from the
 * next one, so the engine's delay is one more for a hit on the player.
 */
export function npcShotOptions(shot: NpcShot, from: Unit, to: Unit): ProjectileOptions {
    return {
        setDelay: Math.max(1, to.isPlayer ? shot.hitTicks + 1 : shot.hitTicks),
        visuals: {
            startCycleOffset: shot.start,
            endCycleOffset: shot.end,
            verticalOffset: shot.heights[0] / 128 - from.height * 0.75,
            motionInterpolator: new ClientFlight(shot.angle, shot.progress, shot.heights[1] / 128 - to.height * TARGET_HEIGHT),
        },
    };
}
