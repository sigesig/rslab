import type { GuideStep } from "../../site/guide";

/** The Leviathan, step by step (OSRS Wiki: The Leviathan/Strategies). Shot ticks were found by playing each seed. */
export const guide: GuideStep[] = [
    {
        see: "Orbs fly at you",
        act: "Pray each one as it lands",
        note: "Blue Magic, green Missiles, red Melee. They come faster each volley.",
        shot: { query: "phase=start&seed=1", tick: 20, after: 300, place: { x: 24, z: 36 }, at: 7, yaw: -1.57, pitch: -0.8, distance: 9 },
    },
    {
        see: "Rocks fall after its roar",
        act: "Step off your tile",
        note: "The rock on your tile stays all fight. Drop it where it won't block you: it also hides you later.",
        shot: { query: "phase=start&page=2&seed=1", tick: 31, after: 300, place: { x: 24, z: 36 }, at: 7, yaw: -1.57, pitch: -0.8, distance: 12 },
    },
    {
        see: "It's stunned",
        act: "Run round and hit its back",
        note: "A Shadow spell stuns it. The wound on its back takes extra damage.",
        shot: { query: "phase=start&page=3&seed=1", tick: 28, after: 100, script: "const fight = region.controller.fight; fight.shadowSpell()", place: { x: 24, z: 36 }, at: 23, yaw: -1.57, pitch: -0.8, distance: 9 },
    },
    {
        see: "Lightning along the platform",
        act: "Run ahead of it",
        shot: { query: "phase=start&page=4&seed=1", tick: 40, after: 500, script: "const fight = region.controller.fight; fight.nextSpecial = 'lightning'; fight.weakSpot(false)", place: { x: 24, z: 36 }, at: 26, yaw: -1.57, pitch: -0.8, distance: 12 },
    },
    {
        see: "Boulders at your feet, then smoke",
        act: "Keep moving, then hide behind a rock",
        note: "Ten rocks, then the blast. Behind a rock it can't touch you.",
        shot: { query: "phase=start&page=5&seed=1", tick: 46, after: 300, script: "const fight = region.controller.fight; fight.nextSpecial = 'smoke'; fight.weakSpot(false)", place: { x: 24, z: 36 }, at: 26, yaw: -1.57, pitch: -0.8, distance: 14 },
    },
    {
        see: "Last fifth: the pathfinder comes",
        act: "Stay close to them",
        note: "Orbs every 2 ticks and darkness everywhere else.",
        shot: { query: "phase=enrage&seed=1", tick: 24, after: 300, ring: [43, 20, 6], script: "const fight = region.controller.fight; fight.interrupt(); fight.enrage(false)", place: { x: 26, z: 38 }, at: 11, yaw: -1.57, pitch: -0.8, distance: 12 },
    },
];
