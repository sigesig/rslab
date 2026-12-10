import type { Unit } from "osrs-sdk";

/** Drops every hit still on its way to [player]: once a fight is won, nothing left over may land. */
export function dropIncomingHits(player: Unit) {
    player.incomingProjectiles = [];
}
