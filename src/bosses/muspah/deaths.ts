import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "Phantom Muspah/range": { act: "Protect from Missiles", note: "Its ranged form. Flick Magic for the orb.", pray: "missiles" },
    "Phantom Muspah/magic": { act: "Protect from Magic for the orb", note: "Then straight back to Missiles.", pray: "magic" },
    "Phantom Muspah/melee": { act: "Keep moving, or step away", note: "It hits harder the longer it stands still.", pray: null },
    Spikes: { act: "Step off the marked tile", note: "A shadow shows where the next one rises.", pray: null },
    Clouds: { act: "Keep off the clouds' paths", pray: null },
    Shockwave: { act: "Stand behind a spike", note: "Only spikes stop it. It comes 3 ticks after it returns to the middle.", pray: null, lead: 7 },
};
