import type { GuideStep } from "../../site/guide";

/** Cerberus, step by step (OSRS Wiki: Cerberus/Strategies). Shot ticks were found by playing seed 1 (and its practice starts). */
const CAMERA = { yaw: -0.6, pitch: -0.6, distance: 13 };
const IN = { x: 24, z: 31 };
const WEST = { x: 19, z: 37 };

export const guide: GuideStep[] = [
    {
        see: "Her first attack, then every 10th: magic, ranged, bite",
        act: "Magic, then Missiles, then Melee",
        pray: "magic",
        note: "Two ticks apart. The bite hits wherever you stand. Count from here: this is attack 1.",
        shot: { query: "seed=1", tick: 17, walk: IN, at: 4, after: 440, ...CAMERA },
    },
    {
        see: "Grey ball or spiky ball",
        act: "Protect from Magic",
        pray: "magic",
        note: "Under 400 hitpoints, keep counting: attack 7 is the souls, below 200 every 5th is lava.",
        shot: { query: "seed=1&page=2", tick: 27, walk: IN, at: 4, after: 440, ...CAMERA },
    },
    {
        see: "\"Aaarrrooooooo\" and three souls in front of the skull",
        act: "Pray each soul's style, west to east",
        pray: "magic",
        note: "Red melee, green ranged, blue magic. The first throws 12 ticks after the howl. A prayed soul drains 30 prayer (15 with a spectral shield), an unprayed one hits 30.",
        shot: { query: "seed=1&phase=souls", tick: 28, walk: WEST, after: 300, ...CAMERA, pitch: -0.7, distance: 14 },
    },
    {
        see: "\"Grrrrrrrrrrrrrr\" and fire flying",
        act: "Step off your tile",
        note: "One pool lands on you, two elsewhere: 10 on landing, 15 every 2 ticks you stand in one.",
        shot: { query: "seed=1&phase=lava", tick: 16, walk: IN, after: 300, ...CAMERA },
    },
    {
        see: "Attack 14 souls, then 15 lava",
        act: "Souls first, then move",
        note: "The pools land while the souls throw. Keep flicking and step to a clear tile.",
        shot: { query: "seed=1&phase=combo", tick: 27, walk: WEST, after: 300, ...CAMERA, pitch: -0.7, distance: 14 },
    },
    {
        see: "Bad start?",
        act: "Walk back over the flames",
        note: "She sits down with full hitpoints and the count starts over (5 damage each way).",
    },
];
