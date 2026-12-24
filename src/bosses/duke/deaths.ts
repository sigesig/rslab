import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "Vents (prep)": { act: "Step off the vent before it blows", pray: null },
    "Falling ice": { act: "Step out of the shadow", pray: null },
    Extremities: { act: "Walk past while they're asleep", note: "They hit whoever stands beside one that is awake.", pray: null },
    "Icicles (chip)": { act: "Protect from Melee", note: "It still lets a little through.", pray: "melee", chip: true },
    Slam: { act: "Step off the row in front of him", note: "Back in as soon as it lands.", pray: null },
    Magic: { act: "Stay beside him, or Protect from Magic", note: "He only casts when you're out of reach.", pray: "magic" },
    "Freezing Gaze": { act: "Get behind a pillar", note: "His eye opens every 5th attack.", pray: null, lead: 10 },
    "Gas flares": { act: "Move off the vents", note: "Gas rises where they glow.", pray: null },
    Bile: { act: "Step out of the pool", note: "It hurts every tick until it dries.", pray: null },
    Orbs: { act: "Step out of its row", note: "It hits you and drains your stats.", pray: null },
};
