import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "Zulrah/magic": { act: "Protect from Magic", note: "Blue form. The Jad phase swaps every attack.", pray: "magic" },
    "Zulrah/range": { act: "Protect from Missiles", note: "Green form. The Jad phase swaps every attack.", pray: "missiles" },
    "Tail whip": { act: "Step off the tile it stares at", note: "Red form. Two steps to the side is enough.", pray: null, lead: 7 },
    "Venom clouds": { act: "Stay off the clouds", pray: null },
    Snakeling: { act: "Kill it or walk away from it", chip: true },
};
