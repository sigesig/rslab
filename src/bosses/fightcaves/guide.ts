import type { GuideStep } from "../../site/guide";

/** TzTok-Jad, step by step (OSRS Wiki: TzTok-Jad, TzHaar Fight Cave/Strategies). Shot ticks were found by playing each seed. */
const JAD = { x: 44, z: 41 };
const CAMERA = { yaw: 3.14, pitch: -0.5, distance: 12, after: 450 };

export const guide: GuideStep[] = [
    {
        see: "Jad rears up, fire in his mouth",
        act: "Protect from Magic",
        pray: "magic",
        note: "Switch as he rears up: it counts 3 ticks later.",
        shot: { query: "wave=63&rotation=5&seed=4", tick: 21, walk: JAD, ...CAMERA, after: 100 },
    },
    {
        see: "Jad slams his front legs down",
        act: "Protect from Missiles",
        pray: "ranged",
        note: "Rocks fall on you. Stay out of reach: up close he also bites.",
        shot: { query: "wave=63&rotation=5&seed=4", tick: 82, walk: JAD, ...CAMERA, after: 400 },
    },
    {
        see: "Healers come out at half health",
        act: "Hit each healer once",
        note: "Tagged healers chase you and stop healing Jad. Keep praying against Jad.",
        shot: { query: "wave=healers&rotation=5&seed=4", tick: 14, walk: JAD, ...CAMERA, ring: [58.8, 21.7, 5] },
    },
];
