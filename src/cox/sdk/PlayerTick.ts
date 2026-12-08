import type { Player } from "osrs-sdk";

/** Per-tick work on the player that lives outside any one room (raid supply effects). */
export const playerTickers = new Set<(player: Player) => void>();
