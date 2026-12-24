import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "Kree'arra/range": { act: "Protect from Missiles", note: "Up to 69 anywhere in the room.", pray: "missiles" },
    "Kree'arra/magic": { act: "Keep Protect from Missiles on", note: "The blue tornado only hits 21.", chip: true },
    "Kree'arra/melee": { act: "Keep him targeted", note: "He only claws you when nobody attacks him.", pray: null },
    // The prayer belongs to Kree'arra, so what his bodyguards land isn't a mistake.
    "Flight Kilisa": { act: "Kill him after Kree'arra", chip: true },
    "Wingman Skree": { act: "Kill him after Kree'arra", chip: true },
    "Flockleader Geerin": { act: "Kill him after Kree'arra", chip: true },
};
