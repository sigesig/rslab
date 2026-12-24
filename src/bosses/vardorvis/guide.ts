import type { GuideStep } from "../../site/guide";

/** Vardorvis, step by step (OSRS Wiki: Vardorvis/Strategies). Shot ticks were found by playing each seed. */
export const guide: GuideStep[] = [
    {
        see: "He slashes",
        act: "Protect from Melee",
        pray: "melee",
        note: "Use a slash weapon.",
        shot: { query: "phase=start&seed=1", tick: 14, after: 300, attack: true, place: { x: 40, z: 22 }, at: 7, yaw: 0, pitch: -0.8, distance: 8 },
    },
    {
        see: "Tendrils at the edge",
        act: "Step out of the axes' path",
        note: "The axes fly 3 ticks later. Take the safe tile and step back.",
        shot: { query: "phase=start&page=2&seed=1", tick: 15, after: 400, ring: [85, 37, 8], script: "const fight = region.controller.fight; fight.started = true; fight.throwAxes()", place: { x: 40, z: 22 }, at: 13, yaw: 0, pitch: -0.8, distance: 13 },
    },
    {
        see: "The ground cracks under you",
        act: "Step off",
        note: "Spikes come up 3 ticks later.",
        shot: { query: "phase=start&page=3&seed=1", tick: 16, after: 100, script: "const fight = region.controller.fight; fight.started = true; fight.throwSpike()", place: { x: 40, z: 22 }, at: 13, yaw: 0, pitch: -0.8, distance: 8 },
    },
    {
        see: "A head with a green orb",
        act: "Protect from Missiles, then back",
        pray: "ranged",
        note: "If it hits it drains your prayer too.",
        shot: { query: "phase=start&page=4&seed=1", tick: 15, after: 100, script: "const fight = region.controller.fight; fight.gaze('ranged', 0)", place: { x: 40, z: 20 }, at: 11, yaw: 0, pitch: -0.8, distance: 9 },
    },
    {
        see: "You're strangled",
        act: "Click every spore in time",
        shot: { query: "phase=start&page=5&seed=1", tick: 16, after: 200, script: "const fight = region.controller.fight; fight.beginStrangle()", place: { x: 40, z: 22 }, at: 11, yaw: 0, pitch: -0.8, distance: 10 },
    },
    {
        see: "Enraged at 33%",
        act: "The same, but faster",
        note: "More axes and heads at once.",
        shot: { query: "phase=enrage&seed=1", tick: 30, after: 300, attack: true, place: { x: 40, z: 22 }, at: 7, yaw: 0, pitch: -0.8, distance: 12 },
    },
];
