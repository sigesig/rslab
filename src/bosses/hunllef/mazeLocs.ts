/**
 * Locs of the Gauntlet's room templates that the sim takes out of the room scenes and draws itself,
 * because they change or can be used: the corridor lights (unlit until a node is lit, server
 * GauntletLighting.LIT) and the start and boss rooms' furniture. scripts/gen-gauntlet.mjs dumps where
 * each one stands in each template. Plain data: the generator imports this file.
 */
export const LIGHTS = {
    "loc.prif_gauntlet_door_wall_unlit_01": "loc.prif_gauntlet_door_wall_lit_01",
    "loc.prif_gauntlet_door_wall_unlit_02": "loc.prif_gauntlet_door_wall_lit_02",
    "loc.prif_gauntlet_door_wall_unlit_01_hm": "loc.prif_gauntlet_door_wall_lit_01_hm",
    "loc.prif_gauntlet_door_wall_unlit_02_hm": "loc.prif_gauntlet_door_wall_lit_02_hm",
    "loc.prif_gauntlet_wall_arch_blue_unlit": "loc.prif_gauntlet_wall_arch_blue_lit",
    "loc.prif_gauntlet_wall_arch_red_unlit_hm": "loc.prif_gauntlet_wall_arch_red_lit_hm",
} as const;

/** The nodes a crystal sceptre lights (op "Light"). */
export const NODE_LOCS = [
    "loc.prif_gauntlet_door_wall_unlit_01",
    "loc.prif_gauntlet_door_wall_unlit_02",
    "loc.prif_gauntlet_door_wall_unlit_01_hm",
    "loc.prif_gauntlet_door_wall_unlit_02_hm",
] as const;

/** The start room's stations and the boss room's barriers, normal then Corrupted. */
export const FURNITURE = {
    normal: {
        bowl: "loc.gauntlet_singing_bowl",
        tools: "loc.gauntlet_tools",
        recipes: "loc.gauntlet_book",
        egniol: "loc.gauntlet_book_2",
        range: "loc.gauntlet_range",
        pump: "loc.gauntlet_sink",
        exit: "loc.gauntlet_exit",
        barrier: "loc.gauntlet_blockade",
    },
    corrupted: {
        bowl: "loc.gauntlet_singing_bowl_hm",
        tools: "loc.gauntlet_tools_hm",
        recipes: "loc.gauntlet_book_hm",
        egniol: "loc.gauntlet_book_2_hm",
        range: "loc.gauntlet_range_hm",
        pump: "loc.gauntlet_sink_hm",
        exit: "loc.gauntlet_exit_hm",
        barrier: "loc.gauntlet_blockade_hm",
    },
} as const;

export type Furniture = keyof (typeof FURNITURE)["normal"];

/** The map's barrier is a multiloc with no model of its own; the sim draws the passable form it turns into. */
export const BARRIER_MODEL = { normal: "loc.gauntlet_blockade_enter", corrupted: "loc.gauntlet_blockade_enter_hm" } as const;

/** Every loc the generator dumps and the room scenes leave out. */
export const DRAWN_LOCS: readonly string[] = [
    ...Object.keys(LIGHTS),
    ...Object.values(FURNITURE.normal),
    ...Object.values(FURNITURE.corrupted),
];
