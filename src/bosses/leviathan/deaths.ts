import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    Orbs: { act: "Pray its colour as it lands", note: "Green ranged, blue magic, red melee." },
    Rocks: { act: "Step off your tile at every roar", note: "A rock lands where you stood.", pray: null },
    Bite: { act: "Stay out of its reach", note: "Protect from Melee stops it too.", pray: "melee" },
    Lightning: { act: "Walk ahead of the beam", note: "Go one way and don't turn back.", pray: null, lead: 12 },
    "Smoke blast": { act: "Hide behind the rubble", note: "Put a rock between you and it.", pray: null, lead: 12 },
    Tornado: { act: "Keep walking away from it", note: "It follows you until the end of the fight.", pray: null },
    "Roar (chip)": { act: "Nothing to dodge", chip: true },
};
