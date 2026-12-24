import type { GuideStep } from "../../site/guide";

/** The Whisperer, step by step (OSRS Wiki: The Whisperer/Strategies). Shot ticks were found by playing each seed. */
export const guide: GuideStep[] = [
    {
        see: "Three shots in a row",
        act: "Pray each as it lands",
        note: "Blue orbs Magic, grey barbs Missiles.",
        shot: { query: "phase=fight&seed=1", tick: 17, after: 400, place: { x: 33, z: 39 }, at: 7, yaw: 3.14, pitch: -0.8, distance: 9 },
    },
    {
        see: "Tentacles in a cross",
        act: "Move like a knight in chess",
        note: "2 tiles one way, 1 the other. Stay 5 tiles away from her.",
        shot: { query: "phase=fight&page=2&seed=1", tick: 14, after: 100, place: { x: 33, z: 39 }, at: 7, yaw: 3.14, pitch: -0.8, distance: 10 },
    },
    {
        see: "Leeches on the floor",
        act: "Step on the light green ones",
        note: "Go into the Shadow Realm to see which are safe.",
        shot: { query: "phase=fight&page=3&seed=1", tick: 22, after: 200, script: "const fight = region.controller.fight; fight.rotation[0] = 'seeds'; fight.startSpecial()", place: { x: 33, z: 39 }, at: 11, yaw: 3.14, pitch: -0.8, distance: 12 },
    },
    {
        see: "She screams",
        act: "Hide behind a pillar",
        note: "Three screams, each breaks your pillar. The Shadow Realm shows their health: save the 60 for last.",
        shot: { query: "phase=fight&page=4&seed=1", tick: 31, after: 200, script: "const fight = region.controller.fight; fight.rotation[0] = 'screech'; fight.startSpecial()", place: { x: 33, z: 39 }, at: 11, yaw: 3.14, pitch: -0.8, distance: 14 },
    },
    {
        see: "Souls chant in the Shadow Realm",
        act: "Kill the ones saying the same word",
        note: "Vita heals you, Oratio gives prayer, Sanitas sanity, Mors hurts her.",
        shot: { query: "phase=fight&page=5&seed=1", tick: 20, after: 200, script: "const fight = region.controller.fight; fight.rotation[0] = 'siphon'; fight.startSpecial()", place: { x: 33, z: 39 }, at: 11, yaw: 3.14, pitch: -0.8, distance: 14 },
    },
    {
        see: "She binds you and walks up",
        act: "Keep 10 tiles away",
        note: "Or freeze her.",
        shot: { query: "phase=fight&page=6&seed=1", tick: 16, after: 200, script: "const fight = region.controller.fight; fight.bind()", place: { x: 33, z: 40 }, at: 11, yaw: 3.14, pitch: -0.8, distance: 10 },
    },
    {
        see: "She comes back enraged",
        act: "Swap prayer every 2 shots",
        note: "Ranged first. Keep moving.",
        shot: { query: "phase=enrage&seed=1", tick: 28, after: 400, script: "const fight = region.controller.fight; fight.beginEnrage()", place: { x: 33, z: 34 }, at: 11, yaw: 3.14, pitch: -0.8, distance: 13 },
    },
];
