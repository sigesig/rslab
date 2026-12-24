import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    Orbs: { act: "Pray its colour as it lands", note: "Blue magic, green ranged, red melee." },
    "Tongue (melee)": { act: "Step away from its sides", note: "Protect from Melee only halves it.", pray: null },
    "Rock throw": { act: "Step out as the rock dips", note: "Your overhead turns off: put it back on.", pray: null },
    "Special Beam Cannon": { act: "Hit it with melee while it charges", note: "Only melee stops the beam.", pray: null, lead: 12 },
    Shockwave: { act: "Stand inside the earthen shield", note: "Pop two volatile earths to place it.", pray: null, lead: 16 },
    Larvae: { act: "Kill them before they reach it", note: "Use a style they don't pray.", pray: null, lead: 14 },
    "Acid blood": { act: "Step out of the acid", note: "Every hit on the Doom sprays it one way.", pray: null },
    "Car phase": { act: "Hide behind a rock", note: "It zooms past, then slams. Only a rock blocks the slam.", pray: null, lead: 12 },
};
