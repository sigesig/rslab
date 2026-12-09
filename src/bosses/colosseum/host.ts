import type { Location, Mob, Region } from "osrs-sdk";
import type { ModifierLevels } from "./modifiers";

/** What the Colosseum's enemies ask of the arena they fight in. */
export interface ColosseumHost {
    levels(): ModifierLevels;
    /** A sky javelin came down on [tile] (Reentry leaves sand there). */
    javelinLanded(tile: Location): void;
    /** Enemies a minotaur may heal. */
    enemies(): Mob[];
}

export function hostOf(region: Region): ColosseumHost | null {
    return "javelinLanded" in region ? (region as unknown as ColosseumHost) : null;
}
