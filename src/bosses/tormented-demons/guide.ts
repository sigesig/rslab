import type { GuideStep } from "../../site/guide";

/** Tormented Demons, step by step (OSRS Wiki: Tormented Demon/Strategies). Shot ticks were found by playing each seed. */
export const guide: GuideStep[] = [
    {
        see: "It attacks",
        act: "Pray its style",
        note: "It keeps one style for 10 attacks.",
        shot: { query: "demons=1&seed=1", tick: 10, after: 300, attack: true, place: { x: 56, z: 23 }, at: 7, yaw: 0, pitch: -0.8, distance: 8 },
    },
    {
        see: "The icon over its head",
        act: "Hit it with another style",
        note: "It changes after every 150 damage.",
        shot: { query: "demons=1&page=2&seed=1", tick: 24, after: 300, attack: true, place: { x: 56, z: 23 }, at: 7, yaw: 0, pitch: -0.6, distance: 11 },
    },
    {
        see: "Its fire shield drops",
        act: "One heavy hit now",
        note: "A slow crush, crossbow or spell hits much harder for that one blow.",
        shot: { query: "demons=1&page=2&seed=1", tick: 28, after: 300, yaw: 0, pitch: -0.8, distance: 8 },
    },
    {
        see: "Its flames go out",
        act: "Hit as much as you can",
        note: "You can't miss for about 30 ticks.",
        shot: { query: "demons=1&page=3&seed=1", tick: 22, after: 100, script: "const fight = region.controller.fight; fight.engage(fight.demons[0]); fight.demons[0].flamesOutAt = 0", place: { x: 56, z: 23 }, at: 17, yaw: 0, pitch: -0.8, distance: 8 },
    },
    {
        see: "You're bound and fire lands",
        act: "Walk off as soon as you can",
        note: "2 ticks. It changes attack style right after.",
        shot: { query: "demons=1&page=4&seed=1", tick: 22, after: 400, script: "const fight = region.controller.fight; fight.engage(fight.demons[0]); fight.bomb(fight.demons[0])", place: { x: 56, z: 23 }, at: 17, yaw: 0, pitch: -0.8, distance: 8 },
    },
];
