import type { Loadout } from "osrs-sdk";
import { olmLoadout } from "../../cox/sdk/CoxLoadout";

/** What a chained solo ToA raid starts with: the rooms' own max kit (tools come from the rooms). */
export const toaRaidLoadout: Loadout = { ...olmLoadout, name: "ToA solo raid / Max" };
