import type { GuideStep } from "../../site/guide";

/** Alchemical Hydra, step by step (OSRS Wiki: Alchemical Hydra/Strategies). Shot ticks were found by playing each seed. */
export const guide: GuideStep[] = [
    {
        see: "Green: poison",
        act: "Lure it over the red vent",
        note: "It takes a quarter of your damage until the right vent sprays it.",
        shot: { query: "phase=1&seed=1", tick: 12, after: 200, place: { x: 22, z: 19 }, at: 7, yaw: 0, pitch: -0.8, distance: 13 },
    },
    {
        see: "Pools of poison",
        act: "Walk out of them",
        shot: { query: "phase=1&page=2&seed=1", tick: 27, after: 200, yaw: -0.4, pitch: -0.8, distance: 9 },
    },
    {
        see: "It changes attack",
        act: "Swap prayer every 3 attacks",
        note: "Ranged and magic take turns.",
        shot: { query: "phase=1&page=3&seed=1", tick: 35, after: 300, place: { x: 20, z: 20 }, at: 29, yaw: 0, pitch: -0.8, distance: 10 },
    },
    {
        see: "Blue: lightning",
        act: "Lure it over the green vent",
        note: "Four currents crawl to you: keep walking along the wall.",
        shot: { query: "phase=2&seed=1", tick: 40, after: 100, place: { x: 20, z: 20 }, at: 7, yaw: 0, pitch: -0.8, distance: 10 },
    },
    {
        see: "Red: fire walls",
        act: "Lure it over the blue vent",
        note: "It stuns you, then a fire trail follows you: walk away in a line. Running only speeds it up.",
        shot: { query: "phase=3&seed=1", tick: 38, after: 200, place: { x: 20, z: 20 }, at: 7, yaw: 0, pitch: -0.8, distance: 13 },
    },
    {
        see: "Grey: enraged",
        act: "Swap prayer after every attack",
        note: "No more vents. Poison comes after 3 attacks, then every 9.",
        shot: { query: "phase=4&seed=1", tick: 18, after: 400, place: { x: 20, z: 20 }, at: 7, yaw: 0, pitch: -0.8, distance: 12 },
    },
];
