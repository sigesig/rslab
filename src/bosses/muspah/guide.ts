import type { GuideStep } from "../../site/guide";

/** Phantom Muspah, step by step (OSRS Wiki: Phantom Muspah/Strategies). Shot ticks were found by playing each seed. */
export const guide: GuideStep[] = [
    {
        see: "Ranged form",
        act: "Protect from Missiles",
        pray: "ranged",
        note: "Hit it with ranged.",
        shot: { query: "form=ranged&seed=1", tick: 9, after: 100, place: { x: 31, z: 27 }, at: 7, yaw: 0, pitch: -0.8, distance: 9 },
    },
    {
        see: "It rears up with a purple orb",
        act: "Protect from Magic, then back",
        pray: "magic",
        note: "It counts when it lands.",
        shot: { query: "form=ranged&seed=1", tick: 15, after: 400, yaw: 0, pitch: -0.8, distance: 9 },
    },
    {
        see: "Melee form",
        act: "Keep your distance, use magic",
        note: "Freeze it or walk away from it: up close it hits hard.",
        shot: { query: "form=melee&seed=1", tick: 12, after: 200, place: { x: 31, z: 26 }, at: 7, yaw: 0, pitch: -0.8, distance: 10 },
    },
    {
        see: "Spikes when it changes",
        act: "Step off your tile",
        note: "They stay there and block your way.",
        shot: { query: "form=ranged&page=2&seed=1", tick: 18, after: 200, script: "const fight = region.controller.fight; fight.slam(fight.scatter())", place: { x: 31, z: 26 }, at: 15, yaw: 0, pitch: -0.8, distance: 12 },
    },
    {
        see: "Clouds or spikes follow you",
        act: "Keep walking",
        note: "At 75% and 50% health. The spikes that stay stop the ones chasing you.",
        shot: { query: "form=ranged&page=3&seed=1", tick: 18, after: 200, script: "const fight = region.controller.fight; fight.lightningClouds()", place: { x: 31, z: 27 }, at: 11, yaw: 0, pitch: -0.8, distance: 13 },
    },
    {
        see: "It turns green: a shield",
        act: "Hide behind a spike, then Smite it",
        note: "Its blast hits up to 80 just before. Sapphire bolts break the shield fast too.",
        shot: { query: "form=ranged&page=4&seed=1", tick: 30, after: 200, script: "const fight = region.controller.fight; fight.skipToShield(); fight.hitBoss(5)", place: { x: 31, z: 27 }, at: 11, yaw: 0, pitch: -0.8, distance: 10 },
    },
];
