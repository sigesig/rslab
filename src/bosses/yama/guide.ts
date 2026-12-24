import type { GuideStep } from "../../site/guide";

/** Yama, step by step (OSRS Wiki: Yama/Strategies). Shot ticks were found by playing seed 1. */
const CAMERA = { yaw: Math.PI, pitch: -0.8, distance: 18 };

export const guide: GuideStep[] = [
    {
        see: "Red glyphs by the throne",
        act: "Protect from Missiles",
        pray: "ranged",
        note: "Red by the throne: ranged first. Blue (shadow) by the throne: magic first.",
        shot: { query: "seed=1&glyphs=fire", tick: 8, ...CAMERA },
    },
    {
        see: "Fire special: \"...infernus\"",
        act: "Stand on a red glyph",
        note: "Its centre tile, before it lands. 10 ticks of immunity to fire and his magic; costs a few hitpoints.",
        shot: { query: "seed=1&glyphs=fire", tick: 14, walk: { x: 26, z: 37 }, ...CAMERA },
    },
    {
        see: "Shadow special, wall of shadow",
        act: "Stand on a blue glyph",
        note: "Blocks shadow and his ranged; costs prayer. Skip over the wall as it sweeps across.",
        shot: { query: "seed=1&glyphs=fire", tick: 47, walk: { x: 24, z: 30 }, ...CAMERA },
    },
    {
        see: "Two void flares",
        act: "Kill both with magic",
        note: "Magic always max hits them. Before the yellow bar fills, or they blow up and heal him.",
        shot: { query: "seed=1&glyphs=fire", tick: 114, ...CAMERA, after: 300 },
    },
    {
        see: "Phase 2: meteor shadow under you",
        act: "Run 4 tiles away, or a red glyph",
        note: "1 tile or less from its centre is death, 2 is 80 damage, 3 is 40. Run is off till it lands.",
        shot: { query: "seed=1&glyphs=fire&phase=p2", tick: 18, ...CAMERA, after: 300 },
    },
    {
        see: "At 2/3 and 1/3: the judge",
        act: "Hop the stones, then magic and melee",
        note: "Dodge the fire on the stones. It prays against your last style: swap every hit.",
        shot: { query: "seed=1&phase=judge1", tick: 23, yaw: 0, pitch: -0.7, distance: 13, after: 300 },
    },
    {
        see: "Phase 3: fireball lines",
        act: "Step 1 tile sideways",
        note: "Three lines: straight, diagonal, straight. Keep praying: he alternates ranged and magic.",
        pray: "ranged",
        shot: { query: "seed=1&phase=p3", tick: 14, after: 300, ...CAMERA },
    },
];
