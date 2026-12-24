import type { GuideStep } from "../../site/guide";

/** Barrows, step by step (OSRS Wiki: Barrows/Strategies). Shot ticks were found by playing each seed. */
export const guide: GuideStep[] = [
    {
        see: "Six mounds",
        act: "Dig on top of one",
        note: "Take a spade. Any order works.",
        shot: { query: "seed=1", tick: 9, after: 200, place: { x: 45, z: 20 }, at: 7, yaw: 0, pitch: -0.7, distance: 12 },
    },
    {
        see: "The brother climbs out",
        act: "Pray his style",
        note: "Magic for Ahrim, Missiles for Karil, Melee for the other four. Verac hits through it.",
        shot: { query: "at=ahrim&seed=1", tick: 8, after: 200, yaw: 3.14, pitch: -0.8, distance: 7 },
    },
    {
        see: "One coffin is a tunnel",
        act: "Leave that brother for last",
        note: "Remember which crypt it was and go back there when the other five are dead.",
        shot: { query: "at=dharok&page=2&seed=1", tick: 8, after: 200, yaw: 0, pitch: -0.8, distance: 8 },
    },
    {
        see: "Tunnel doors",
        act: "Work your way to the middle",
        note: "Monsters you kill on the way make the chest better.",
        shot: { query: "at=tunnels&seed=1", tick: 9, after: 200, yaw: 0, pitch: -0.8, distance: 11 },
    },
    {
        see: "The last door is a puzzle",
        act: "Pick the shape that comes next",
        shot: { query: "at=tunnels&page=2&seed=1", tick: 10, after: 200, script: "region.controller.openDoor({})", place: { x: 31, z: 19 }, at: 7, yaw: 0, pitch: -0.8, distance: 9 },
    },
    {
        see: "The chest",
        act: "Open it, beat the last brother, loot",
        note: "Then leave: rocks start to fall on you.",
        shot: { query: "at=tunnels&page=3&seed=1", tick: 12, after: 200, script: "region.controller.openChest()", place: { x: 31, z: 30 }, at: 7, yaw: 0, pitch: -0.8, distance: 8 },
    },
];
