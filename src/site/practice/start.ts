import type { Region } from "osrs-sdk";
import { addTakeoverSlot } from "../replay/takeover";

/**
 * Runs [apply] after every tick of [region] until it returns true, then again after each reset: how a
 * sim moves its fight to a later phase once the fight exists (e.g. sets the boss's hitpoints).
 */
export function applyEachFight(region: Region, apply: () => boolean) {
    let done = false;
    addTakeoverSlot({ get: () => done, set: (value) => (done = value as boolean) });
    const initialise = region.initialiseRegion.bind(region);
    region.initialiseRegion = () => {
        done = false;
        return initialise();
    };
    const postTick = region.postTick.bind(region);
    region.postTick = () => {
        postTick();
        if (!done) done = apply();
    };
}
