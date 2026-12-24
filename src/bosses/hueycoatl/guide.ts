import type { GuideStep } from "../../site/guide";

/** The Hueycoatl, step by step (OSRS Wiki: The Hueycoatl/Strategies). Shot ticks were found by playing each seed. */
export const guide: GuideStep[] = [
    {
        see: "Its body over the mountain",
        act: "Kill all five parts",
        note: "The parts don't fight back, but her glowing tiles already come.",
        shot: { query: "phase=body&seed=1", tick: 9, after: 200, place: { x: 53, z: 10 }, at: 7, yaw: 0, pitch: -0.8, distance: 11 },
    },
    {
        see: "Glowing tiles",
        act: "Step 1 tile over",
        note: "They light up like a checkerboard and hit 4 ticks later.",
        shot: { query: "phase=head&seed=1", tick: 16, after: 200, yaw: 0, pitch: -0.8, distance: 12 },
    },
    {
        see: "Feathers rain down",
        act: "Pray their colour",
        note: "You have 5 ticks before they land.",
        shot: { query: "phase=head&page=2&seed=1", tick: 24, after: 300, yaw: 0, pitch: -0.8, distance: 11 },
    },
    {
        see: "Half health: it shields itself",
        act: "Hit the tail with crush",
        note: "The tail swaps sides now and then. Break the shield to go on.",
        shot: { query: "phase=tail&seed=1", tick: 10, after: 200, place: { x: 36, z: 20 }, at: 7, yaw: 0.3, pitch: -0.8, distance: 13 },
    },
    {
        see: "The tail slams",
        act: "Run through the wave",
        note: "Cut through it diagonally so it touches you as short as possible.",
        shot: { query: "phase=tail&page=2&seed=1", tick: 43, after: 0, ring: [68, 82, 12], yaw: 0, pitch: -0.8, distance: 8 },
    },
    {
        see: "Last phase: the big wave",
        act: "Go to the far left or right tile",
        note: "Two tiles on each side are safe. It comes every 25 ticks.",
        shot: { query: "phase=final&seed=1", tick: 38, after: 0, place: { x: 43, z: 25 }, at: 7, yaw: 0, pitch: -0.8, distance: 11 },
    },
];
