import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/**
 * Each Hydra npc's sequences, from its own phase only (the models differ per phase); pose index =
 * 2 + position. The transition npcs are the falling heads; the final one plays the whole death.
 */
export const HYDRA_NPC_SEQS = {
    "npc.hydraboss": [
        "seq.hydra_stage_1_ready",
        "seq.hydra_stage_1_walk",
        "seq.hydra_stage_1_attack_ranged",
        "seq.hydra_stage_1_attack_magic",
        "seq.hydra_stage_1_attack_special",
    ],
    "npc.hydraboss_p1_transition": ["seq.hydra_stage_1_death"],
    "npc.hydraboss_4": [
        "seq.hydra_stage_2_ready",
        "seq.hydra_stage_2_walk",
        "seq.hydra_stage_2_attack_ranged",
        "seq.hydra_stage_2_attack_magic",
        "seq.hydra_stage_2_attack_special",
        "seq.hydra_stage_2_spawn",
    ],
    "npc.hydraboss_p2_transition": ["seq.hydra_stage_2_death"],
    "npc.hydraboss_3": [
        "seq.hydra_stage_3_ready",
        "seq.hydra_stage_3_walk",
        "seq.hydra_stage_3_attack_ranged",
        "seq.hydra_stage_3_attack_magic",
        "seq.hydra_stage_3_attack_special",
        "seq.hydra_stage_3_spawn",
    ],
    "npc.hydraboss_p3_transition": ["seq.hydra_stage_3_death"],
    "npc.hydraboss_2": [
        "seq.hydra_stage_4_ready",
        "seq.hydra_stage_4_walk",
        "seq.hydra_stage_4_attack_ranged",
        "seq.hydra_stage_4_attack_magic",
        "seq.hydra_stage_4_spawn",
    ],
    "npc.hydraboss_finaldeath": ["seq.hydra_death"],
} as const satisfies Record<string, readonly Gameval[]>;

export type HydraNpc = keyof typeof HYDRA_NPC_SEQS;

/** The chemical vents: the map's own locs come out of the scene and are drawn as props that spray. */
export const VENT_LOCS = {
    red: "loc.karuulm_hydra_room_floor_vent_geyser_red",
    green: "loc.karuulm_hydra_room_floor_vent_geyser_green",
    blue: "loc.karuulm_hydra_room_floor_vent_geyser_blue",
} as const satisfies Record<string, Gameval>;

/** A vent's spray; loc pose index = 1 + position. */
export const VENT_SEQS = ["seq.hydra_geyser"] as const satisfies readonly Gameval[];

export const HYDRA_SPOTANIMS = [
    "spotanim.hydraboss_magic_proj",
    "spotanim.hydraboss_ranged_proj",
    "spotanim.hydraboss_pools_proj",
    "spotanim.hydraboss_pools_landed_0",
    "spotanim.hydraboss_pools_landed_45",
    "spotanim.hydraboss_pools_landed_90",
    "spotanim.hydraboss_pools_landed_135",
    "spotanim.hydraboss_pools_landed_180",
    "spotanim.hydraboss_pools_landed_225",
    "spotanim.hydraboss_pools_landed_270",
    "spotanim.hydraboss_pools_landed_315",
    "spotanim.hydraboss_lightning_caster",
    "spotanim.hydraboss_lightning_travel",
    "spotanim.hydraboss_shockwave",
    "spotanim.hydraboss_fire_travel",
    "spotanim.hydraboss_fire",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));

export const ASSETS = {
    rooms: {
        hydra: { ...ROOMS.hydra, swaps: Object.fromEntries(Object.values(VENT_LOCS).map((name) => [gv(name), -1])) },
    },
    npcs: Object.fromEntries(
        Object.entries(HYDRA_NPC_SEQS).map(([name, seqs]) => [name.slice("npc.".length), { id: gv(name as Gameval), animations: animationsOf(seqs) }]),
    ),
    locs: Object.fromEntries(Object.values(VENT_LOCS).map((name) => [name.slice("loc.".length), { id: gv(name), animations: animationsOf(VENT_SEQS) }])),
    spotAnims: Object.fromEntries(HYDRA_SPOTANIMS.map((name) => [name.slice("spotanim.".length), { id: gv(name) }])),
} as const satisfies CacheAssets;
