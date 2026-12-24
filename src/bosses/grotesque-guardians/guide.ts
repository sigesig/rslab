import type { GuideStep } from "../../site/guide";

/** Grotesque Guardians, step by step (OSRS Wiki: Grotesque Guardians/Strategies). Shot ticks were found by playing seed 1. */
const CAMERA = { yaw: Math.PI, pitch: -0.8, distance: 15 };

export const guide: GuideStep[] = [
    {
        see: "Dawn and Dusk wake",
        act: "Hit Dawn, pray Melee",
        pray: "melee",
        note: "Dawn takes ranged, magic and halberds only. Dusk can't be hurt yet, but his slashes hit hard.",
        shot: { query: "seed=1&phase=dawn", tick: 15, after: 300, ...CAMERA },
    },
    {
        see: "A stone ball flies at you",
        act: "Step out of the 3x3",
        note: "It freezes you and hits up to 15. Step off the tile it was thrown at.",
        shot: { query: "seed=1&phase=dawn", tick: 22, after: 300, ...CAMERA },
    },
    {
        see: "Shadows on the roof",
        act: "Leave the shadows",
        note: "Rocks hit 3x3 for up to 22, and stun you for 6 seconds on a direct hit.",
        shot: { query: "seed=1&phase=dusk", tick: 11, after: 100, ring: [43, 24, 6], ...CAMERA, distance: 12 },
    },
    {
        see: "Dusk's wing glows",
        act: "Step one tile away",
        pray: "melee",
        note: "Melee only on Dusk. Come back once his wings cover his face.",
        shot: { query: "seed=1&phase=dusk", tick: 18, after: 600, ...CAMERA },
    },
    {
        see: "Both fly up: lightning",
        act: "Keep walking ahead of it",
        note: "Bolts follow your tile: keep moving until it ends.",
        shot: { query: "seed=1&phase=lightning", tick: 10, ...CAMERA },
    },
    {
        see: "Energy spheres roll to Dawn",
        act: "Absorb them",
        pray: "melee",
        note: "Each sphere that reaches her heals 90. Click it to step on it.",
        shot: { query: "seed=1&phase=lightning", tick: 47, ...CAMERA, after: 300 },
    },
    {
        see: "Dusk drags you into flames",
        act: "Run out of the gap",
        note: "5 ticks to get out, or take up to 65 that heals him. Then pray what he last used.",
        shot: { query: "seed=1&phase=enraged", tick: 20, ...CAMERA },
    },
];
