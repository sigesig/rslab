import type { GuideStep } from "../../site/guide";

/** Zulrah, step by step (OSRS Wiki: Zulrah, Zulrah/Strategies). Shot ticks were found by playing rotation 1. */
export const guide: GuideStep[] = [
    {
        see: "Green Zulrah",
        act: "Protect from Missiles",
        pray: "ranged",
        note: "Hit it with magic.",
        shot: { query: "rotation=1&seed=3", tick: 10 },
    },
    {
        see: "Red Zulrah stares at you",
        act: "Step off that tile",
        note: "Its tail lands there and stuns you. Hit it after.",
        shot: { query: "rotation=1&seed=3", tick: 36, after: 300 },
    },
    {
        see: "Blue Zulrah",
        act: "Protect from Magic",
        pray: "magic",
        note: "Hit it with ranged. It mixes in a few ranged shots.",
        shot: { query: "rotation=1&seed=3", tick: 60, after: 300 },
    },
    {
        see: "Clouds and snakelings",
        act: "Stay off the clouds",
        note: "They venom you. Snakelings are weak: ignore or one-shot them.",
        shot: { query: "rotation=1&seed=3", tick: 112, after: 300 },
    },
    {
        see: "Green again, late in the rotation",
        act: "Swap prayer every attack",
        note: "The Jad phase: ranged, magic, ranged... (or magic first). Switch as each attack starts.",
        shot: { query: "rotation=1&seed=3", tick: 240, yaw: 0.5, pitch: -0.75, distance: 11, after: 300 },
    },
];
