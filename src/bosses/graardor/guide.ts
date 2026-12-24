import type { GuideStep } from "../../site/guide";

/** General Graardor, step by step (OSRS Wiki: General Graardor/Strategies). Shot ticks were found by playing seed 1. */
const CAMERA = { yaw: -Math.PI / 2, pitch: -0.5, distance: 11 };

export const guide: GuideStep[] = [
    {
        see: "You come in, he walks at you",
        act: "Protect from Missiles, shoot him",
        pray: "ranged",
        note: "Solo ranged: he only attacks from beside you, so keep a tile between you.",
        shot: { query: "seed=1", tick: 6, yaw: -Math.PI / 2, pitch: -0.6, distance: 16 },
    },
    {
        see: "Graardor beside you",
        act: "Protect from Melee or step away",
        pray: "melee",
        note: "His melee hits up to 60 every 6 ticks.",
        shot: { query: "seed=1", tick: 15, after: 300, walk: { x: 54, z: 45 }, ...CAMERA },
    },
    {
        see: "He slams the ground, rocks fly",
        act: "Protect from Missiles blocks it",
        pray: "ranged",
        note: "1 in 3 of his attacks: 15-35 to everyone in the room.",
        shot: { query: "seed=1", tick: 45, after: 600, walk: { x: 54, z: 45 }, ...CAMERA },
    },
    {
        see: "Altar-door method",
        act: "Shoot, then click the altar or door",
        note: "With a 4-tick weapon he never gets a swing. Turn on the Altar-door tile pack.",
        shot: { query: "finish=room&seed=1", tick: 8, hidePlayer: true, yaw: 0, pitch: -1.0, distance: 22 },
    },
    {
        see: "Graardor dies, the sergeants come",
        act: "Steelwill, then Grimspike, then Strongstack",
        pray: "magic",
        note: "Protect from Magic for Steelwill first. Everything is back about 1:35 after Graardor falls.",
    },
];
