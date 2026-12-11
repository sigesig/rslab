import type { GuideStep } from "../../site/guide";

/** The Corrupted Hunllef, step by step (OSRS Wiki: Corrupted Hunllef, Corrupted Gauntlet/Strategies). Shot ticks were found by playing seed 1. */
const CAMERA = { yaw: Math.PI / 2, pitch: -0.9, distance: 15 };

export const guide: GuideStep[] = [
    {
        see: "Fight starts: crystal spikes",
        act: "Protect from Missiles",
        pray: "ranged",
        note: "It always opens with ranged. Hit it with a style it isn't praying against.",
        shot: { query: "mode=corrupted&seed=1", tick: 6, ...CAMERA, after: 300, ring: [56.6, 41.9, 4] },
    },
    {
        see: "After 4 attacks it rears back",
        act: "Swap to the other prayer",
        pray: "magic",
        note: "4 ranged, 4 magic, and so on. Count its attacks.",
        shot: { query: "mode=corrupted&seed=1", tick: 21, ...CAMERA, after: 600 },
    },
    {
        see: "A purple orb",
        act: "Turn your prayer back on",
        pray: "magic",
        note: "It switches your prayers off when it lands. It has its own sound too.",
        shot: { query: "mode=corrupted&seed=1", tick: 70, ...CAMERA, after: 600, ring: [50.1, 41.1, 4] },
    },
    {
        see: "Tornadoes",
        act: "Run, keep away from them",
        note: "They chase you and hit hard. More come as it gets hurt.",
        shot: { query: "mode=corrupted&seed=1", tick: 58, ...CAMERA, after: 200, ring: [63.3, 27.7, 7] },
    },
    {
        see: "Floor tiles light up",
        act: "Step off before they turn orange",
        note: "They burn faster in each third of its health. Never stand under it.",
        shot: { query: "mode=corrupted&seed=1", tick: 12, ...CAMERA },
    },
    {
        see: "Its overhead prayer changes",
        act: "Switch weapon",
        note: "After 6 hits with one style it prays against that style.",
        shot: { query: "seed=1&mode=corrupted", tick: 33, attack: true, ...CAMERA, ring: [36.1, 30.5, 4] },
    },
];
