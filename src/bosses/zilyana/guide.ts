import type { GuideStep } from "../../site/guide";

/** Commander Zilyana, step by step (OSRS Wiki: Commander Zilyana/Strategies). Shot ticks were found by playing seed 1. */
const CAMERA = { yaw: 0.4, pitch: -0.45, distance: 8 };

export const guide: GuideStep[] = [
    {
        see: "You come in, all four run at you",
        act: "Protect from Magic, start running",
        pray: "magic",
        note: "Range her while you kite. The only hits you should take are Bree's arrows.",
        shot: { query: "seed=1", tick: 6, yaw: Math.PI / 2, pitch: -0.6, distance: 15 },
    },
    {
        see: "Zilyana beside you",
        act: "Shoot once, then step away",
        note: "She only hits from beside you, every 2 ticks. Keep her a tile behind you.",
        shot: { query: "seed=1", tick: 12, walk: { x: 21, z: 20 }, ...CAMERA },
    },
    {
        see: "Blue lightning on you",
        act: "Keep Protect from Magic on",
        note: "Her magic hits 10-20 and only comes from beside you. The prayer blocks it.",
        shot: { query: "seed=1", tick: 14, after: 300, walk: { x: 21, z: 20 }, ...CAMERA },
    },
    {
        see: "Zilyana dies",
        act: "Kill the guards, or leave them",
        note: "Everything comes back about 1:35 after she falls. Growler first if he is on you.",
    },
    {
        see: "Low on prayer",
        act: "Pray at the altar (west)",
        note: "Full prayer, once every 10 minutes, and only when out of combat.",
        shot: { query: "finish=room&seed=1", tick: 16, walk: { x: 11, z: 19 }, hidePlayer: true, yaw: Math.PI / 2, pitch: -0.7, distance: 12 },
    },
];
