import type { GuideStep } from "../../site/guide";

/** Araxxor, step by step (OSRS Wiki: Araxxor/Strategies). Shot ticks were found by playing seed 1. */
const CAMERA = { yaw: Math.PI / 2, pitch: -0.55, distance: 14 };

export const guide: GuideStep[] = [
    {
        see: "Fight starts",
        act: "Protect from Melee",
        pray: "melee",
        note: "Fight him up close with crush. Bring anti-venom: every hit can venom.",
        shot: { query: "seed=1&special=ball", tick: 20, ...CAMERA },
    },
    {
        see: "An egg hatches",
        act: "Kill the spider",
        note: "Red ones run at you and explode, white ones reflect damage, green ones spit.",
        shot: { query: "seed=1&special=ball", tick: 31, yaw: Math.PI / 2, pitch: -1.1, distance: 20, ring: [24.7, 42.8, 5] },
    },
    {
        see: "Green acid ball rolls at you",
        act: "Step out of its line",
        note: "It is 3 tiles wide and bursts on the wall. Don't stand in the pools.",
        shot: { query: "seed=1&special=ball", tick: 49, ...CAMERA, ring: [51.8, 37.9, 4] },
    },
    {
        see: "Acid blobs rain around you",
        act: "Step to a clean tile",
        note: "Pools hurt more the longer you stand in them.",
        shot: { query: "seed=1&special=spray", tick: 51, ...CAMERA },
    },
    {
        see: "Acid drips on you",
        act: "Keep moving, stay beside him",
        note: "You drop a pool on every tile for 6 ticks. Step, attack, step.",
        shot: { query: "seed=1&special=drip", tick: 53, ...CAMERA },
    },
    {
        see: "Below 25%: \"Skree!\"",
        act: "Keep Melee on, finish him",
        pray: "melee",
        note: "Every 4 ticks he cleaves a 1x3 area at you. Step 2 tiles aside when he shouts.",
        shot: { query: "seed=1&phase=enrage", tick: 29, attack: true, ...CAMERA },
    },
];
