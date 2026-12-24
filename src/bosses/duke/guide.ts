import type { GuideStep } from "../../site/guide";

/** Duke Sucellus, step by step (OSRS Wiki: Duke Sucellus/Strategies). Shot ticks were found by playing each seed. */
export const guide: GuideStep[] = [
    {
        see: "Mushrooms by the walls",
        act: "Pick 2 of each kind",
        note: "Below 80 Herblore take 3 or 4. Dodge the falling ice and stay out of the big eyes' sight.",
        shot: { query: "phase=prep&seed=1", tick: 10, after: 200, ring: [34, 46, 6], place: { x: 23, z: 51 }, at: 7, yaw: -0.3, pitch: -0.7, distance: 8 },
    },
    {
        see: "Steam from the vents",
        act: "Mine salt between the blasts",
        note: "The vents take turns. Then brew two poisons and feed him both.",
        shot: { query: "phase=prep&page=2&seed=1", tick: 35, after: 200, place: { x: 26, z: 47 }, at: 7, yaw: -0.5, pitch: -0.8, distance: 12 },
    },
    {
        see: "He raises his arms",
        act: "Hit him, then step away from him",
        pray: "melee",
        note: "The slam covers the row in front of him. Protect from Melee stays on.",
        shot: { query: "phase=fight&seed=1", tick: 15, after: 100, place: { x: 31, z: 51 }, at: 7, yaw: 0, pitch: -0.8, distance: 12 },
    },
    {
        see: "His eye opens",
        act: "Hide behind a pillar",
        note: "Every 5th attack. The pillar has to be between you and him.",
        shot: { query: "phase=fight&page=2&seed=1", tick: 37, after: 200, yaw: -0.6, pitch: -0.8, distance: 12 },
    },
    {
        see: "Gas comes up by the pillars",
        act: "Switch to the other side",
        shot: { query: "phase=fight&page=3&seed=1", tick: 58, after: 200, yaw: -0.4, pitch: -0.8, distance: 12 },
    },
    {
        see: "Enraged at a quarter health",
        act: "The same, but faster",
        note: "He attacks every 4 ticks instead of 5.",
        shot: { query: "phase=enrage&seed=1", tick: 20, after: 200, place: { x: 31, z: 51 }, at: 7, yaw: 0, pitch: -0.8, distance: 13 },
    },
];
