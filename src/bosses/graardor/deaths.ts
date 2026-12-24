import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "General Graardor/melee": { act: "Protect from Melee or step away", note: "He swings every 6 ticks, only from beside you.", pray: "melee" },
    "General Graardor/range": { act: "Protect from Missiles", note: "The slam hits everyone in the room.", pray: "missiles" },
    // The prayer belongs to Graardor, so what his sergeants land isn't a mistake.
    "Sergeant Strongstack": { act: "Kill him after Graardor", chip: true },
    "Sergeant Steelwill": { act: "Kill him first after Graardor", note: "Protect from Magic once Graardor is down.", chip: true },
    "Sergeant Grimspike": { act: "Kill him after Graardor", chip: true },
};
