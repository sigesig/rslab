import type { GuideStep } from "../../site/guide";

/** The Doom of Mokhaiotl, step by step (OSRS Wiki: Doom of Mokhaiotl/Strategies). Shot ticks were found by playing each seed. */
export const guide: GuideStep[] = [
    {
        see: "An orb flies at you",
        act: "Pray its colour as it lands",
        note: "Blue magic, green ranged, red melee (from delve 2). Prayer is checked when it hits, not when it's thrown.",
        shot: { query: "seed=1", tick: 23, after: 900 },
    },
    {
        see: "It throws a rock",
        act: "Step out as the rock dips",
        note: "Debris rains on your tile and round it, a rock lands where you stood and your overhead turns off: put it back on.",
        shot: { query: "seed=1", tick: 13, after: 100 },
    },
    {
        see: "Ranged and magic prayers up, beam charging",
        act: "Hit it with melee",
        note: "Only melee stops the charge, and every hitsplat adds a fifth of your strength bonus. Miss it and the beam hits 60-99.",
        shot: { query: "seed=1", tick: 70, after: 300 },
    },
    {
        see: "Volatile earth erupts round it",
        act: "Pop two, stand in the shield",
        note: "The first you pop picks where the earthen shield walks to, the second where it starts. The slams can't hit you inside it.",
        shot: { query: "seed=1", tick: 92, after: 300 },
    },
    {
        see: "Larvae drop and crawl to it",
        act: "Kill them close to the Doom",
        note: "Use a style they don't pray; demonbane kills in one hit. Each that arrives heals it and adds a Demonic Charge for good.",
        shot: { query: "seed=1", tick: 60, after: 300, ring: [51, 36, 4] },
    },
    {
        see: "Delve 3+: a blue shield",
        act: "Hit it with demonbane",
        note: "Only demonbane hurts the shield and resets its charge. Kill the larvae that stream in meanwhile.",
        shot: { query: "delve=5&seed=1", tick: 242, attack: true },
    },
    {
        see: "Delve 3+: acid blood",
        act: "Don't stand in it",
        note: "Every hit on the Doom sprays it one way. It burns and venoms, and stays between delves until delve 6.",
        shot: { query: "delve=5&seed=1", tick: 134, attack: true },
    },
    {
        see: "Delve 5+: it burrows",
        act: "Keep moving, hide behind a rock",
        note: "It zooms 4 tiles past you; from delve 6 it slams after each zoom, and only a rock between you and it blocks the slam.",
        shot: { query: "delve=5&seed=1", tick: 271, after: 300, at: 243, attack: true, script: "region.controller.fight.shieldPool = 0; region.controller.fight.breakShield()" },
    },
];
