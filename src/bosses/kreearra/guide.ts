import type { GuideStep } from "../../site/guide";

/** Kree'arra, step by step (OSRS Wiki: Kree'arra, Kree'arra/Strategies). Shot ticks were found by playing each seed. */
export const guide: GuideStep[] = [
    {
        see: "Fight starts",
        act: "Protect from Missiles",
        pray: "ranged",
        note: "Grey tornadoes hit up to 69 anywhere in the room. Keep it on while he lives.",
        shot: { query: "seed=1", tick: 15, after: 200, attack: true },
    },
    {
        see: "Knocked back a tile",
        act: "Stand in a corner",
        note: "The grey tornado pushes you away from him. With a wall behind you, as here in the doorway, it can't.",
        shot: { query: "seed=1", tick: 18, after: 300, attack: true },
    },
    {
        see: "Blue tornado",
        act: "Keep Missiles on",
        pray: "ranged",
        note: "It only hits 21, and it rolls against your ranged defence.",
        shot: { query: "seed=1", tick: 10, attack: true },
    },
    {
        see: "Nobody targets him",
        act: "Keep him targeted",
        note: "Untargeted, he flies over and claws you. Click him again between your attacks.",
    },
    {
        see: "Kree'arra dead",
        act: "Pray per bodyguard",
        note: "Magic for Skree, Missiles for Geerin, Melee for Kilisa.",
    },
];
