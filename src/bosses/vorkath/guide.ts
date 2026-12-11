import type { GuideStep } from "../../site/guide";

/** Vorkath, step by step (OSRS Wiki: Vorkath, Vorkath/Strategies). Shot ticks were found by playing each seed. */
export const guide: GuideStep[] = [
    {
        see: "Fight starts",
        act: "Protect from Missiles",
        pray: "ranged",
        note: "Drink an antifire and anti-venom before you poke him. Keep the prayer on.",
        shot: { query: "seed=7&poke=1", tick: 10 },
    },
    {
        see: "Orange ball, high arc",
        act: "Step 2 tiles away",
        note: "It lands where you stood, 5 ticks later.",
        shot: { query: "seed=7&poke=1", tick: 14, ring: [60.8, 36.7, 5] },
    },
    {
        see: "Pink fireball",
        act: "Turn your prayer back on",
        pray: "ranged",
        note: "It switches every prayer off.",
        shot: { query: "seed=2&poke=1", tick: 24, ring: [60.8, 42.8, 6] },
    },
    {
        see: "Green pools, fireballs",
        act: "Walk on clean tiles",
        note: "Keep moving till the fireballs stop. Step, attack, step back.",
        shot: { query: "seed=7&poke=1", tick: 45 },
    },
    {
        see: "Frozen, spawn crawls",
        act: "Crumble Undead the spawn",
        note: "One cast kills it. He can't be hurt while it lives.",
        shot: { query: "seed=7&poke=1", tick: 113, ring: [56.5, 30, 5] },
    },
];
