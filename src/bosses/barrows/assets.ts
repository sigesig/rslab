import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** Barrows npcs and their sequences (attack, defend and death anims from the server's npc params); pose index = 2 + position. */
export const BARROWS_NPCS = {
    ahrim: {
        npc: "npc.barrows_ahrim",
        seqs: [
            "seq.human_staffready",
            "seq.human_halberdwalk_f",
            "seq.human_death",
            "seq.human_castwave",
            "seq.human_castconfuse",
            "seq.human_castweaken",
            "seq.human_castcurse",
            "seq.barrows_quarterstaff_defend",
        ],
    },
    dharok: {
        npc: "npc.barrows_dharok",
        seqs: ["seq.barrow_dharok_ready", "seq.barrow_dharok_walk", "seq.human_death", "seq.barrow_dharok_crush", "seq.human_unarmedblock"],
    },
    guthan: {
        npc: "npc.barrows_guthan",
        seqs: ["seq.human_staffready", "seq.human_halberdwalk_f", "seq.human_death", "seq.barrows_war_spear_stab", "seq.barrow_guthan_defend"],
    },
    karil: {
        npc: "npc.barrows_karil",
        seqs: ["seq.human_ready", "seq.human_walk_f", "seq.human_death", "seq.barrows_repeating_crossbow_fire", "seq.human_unarmedblock"],
    },
    torag: {
        npc: "npc.barrows_torag",
        seqs: ["seq.human_ready", "seq.human_walk_f", "seq.human_death", "seq.barrow_torag_crush", "seq.human_unarmedblock"],
    },
    verac: {
        npc: "npc.barrows_verac",
        seqs: ["seq.barrow_guthan_ready", "seq.barrow_guthan_walk", "seq.human_death", "seq.barrow_guthan_crush", "seq.human_unarmedblock"],
    },
    bloodworm: {
        npc: "npc.barrows_bloodworm",
        seqs: ["seq.bloodworm_ready", "seq.bloodworm_walk", "seq.bloodworm_death", "seq.bloodworm_attack", "seq.bloodworm_block"],
    },
    rat: {
        npc: "npc.barrows_rat",
        seqs: ["seq.rat_ready", "seq.rat_walk", "seq.rat_death", "seq.rat_attack"],
    },
    giantRat: {
        npc: "npc.barrows_giantrat",
        seqs: ["seq.giant_rat_update_ready", "seq.giant_rat_update_walk", "seq.giant_rat_update_death", "seq.giant_rat_update_attack", "seq.giant_rat_update_defend"],
    },
    giantRat2: {
        npc: "npc.barrows_giantrat2",
        seqs: ["seq.giant_rat_update_ready", "seq.giant_rat_update_walk", "seq.giant_rat_update_death", "seq.giant_rat_update_attack", "seq.giant_rat_update_defend"],
    },
    giantRat3: {
        npc: "npc.barrows_giantrat3",
        seqs: ["seq.giant_rat_update_ready", "seq.giant_rat_update_walk", "seq.giant_rat_update_death", "seq.giant_rat_update_attack", "seq.giant_rat_update_defend"],
    },
    spider: {
        npc: "npc.barrows_spider",
        seqs: ["seq.small_spider_update_ready", "seq.small_spider_update_walk", "seq.small_spider_update_death", "seq.small_spider_update_attack", "seq.small_spider_update_defend"],
    },
    giantSpider: {
        npc: "npc.barrows_giantspider",
        seqs: ["seq.spider_update_ready", "seq.spider_update_walk", "seq.spider_update_death", "seq.spider_update_attack", "seq.spider_update_defend"],
    },
    skeleton: {
        npc: "npc.barrows_skeleton_unarmed",
        seqs: ["seq.skeleton_update_ready", "seq.skeleton_update_walk_shield", "seq.skeleton_update_death", "seq.skeleton_update_attack_weapon", "seq.skeleton_update_defend"],
    },
    skeleton2: {
        npc: "npc.barrows_skeleton_unarmed2",
        seqs: ["seq.skeleton_update_ready", "seq.skeleton_update_walk_shield", "seq.skeleton_update_death", "seq.skeleton_update_attack_weapon", "seq.skeleton_update_defend"],
    },
    skeletonArmed: {
        npc: "npc.barrows_skeleton_armed",
        seqs: ["seq.skeleton_update_ready", "seq.skeleton_update_walk_shield", "seq.skeleton_update_death", "seq.skeleton_update_attack_sword", "seq.skeleton_update_defend"],
    },
    skeletonArmed2: {
        npc: "npc.barrows_skeleton_armed2",
        seqs: ["seq.skeleton_update_ready", "seq.skeleton_update_walk_shield", "seq.skeleton_update_death", "seq.skeleton_update_attack_sword", "seq.skeleton_update_defend"],
    },
} as const satisfies Record<string, { npc: Gameval; seqs: readonly Gameval[] }>;

export type BarrowsNpcKey = keyof typeof BARROWS_NPCS;

export const BARROWS_SPOTANIMS = [
    "spotanim.firewave_casting",
    "spotanim.firewave_travel",
    "spotanim.firewave_impact",
    "spotanim.confuse_casting",
    "spotanim.confuse_travel",
    "spotanim.confuse_impact",
    "spotanim.weaken_casting",
    "spotanim.weaken_travel",
    "spotanim.weaken_impact",
    "spotanim.curse_casting",
    "spotanim.curse_travel",
    "spotanim.curse_impact",
    "spotanim.failedspell_impact",
    "spotanim.barrows_ahirm_blighted_aura",
    "spotanim.barrows_guthan_effect",
    "spotanim.barrows_torag_effect",
    "spotanim.barrows_karil_tainted_shot",
    "spotanim.barrows_verac_desolation",
    "spotanim.crossbowbolt_travel",
    "spotanim.rockfall",
] as const satisfies readonly Gameval[];

/** Tunnel doors in the map are multilocs; the scene shows each leaf as its closed door. */
const DOOR_LEAVES: readonly [Gameval, Gameval][] = [
    ["loc.barrows_door_a_r", "loc.barrows_door_a_l"],
    ["loc.barrows_door_b_r", "loc.barrows_door_b_l"],
    ["loc.barrows_door_c_r", "loc.barrows_door_c_l"],
    ["loc.barrows_door_d_r", "loc.barrows_door_d_l"],
    ["loc.barrows_door_e_r", "loc.barrows_door_e_l"],
    ["loc.barrows_door_f_r", "loc.barrows_door_f_l"],
    ["loc.barrows_door_g_r", "loc.barrows_door_g_l"],
    ["loc.barrows_door_h_r", "loc.barrows_door_h_l"],
    ["loc.barrows_door_i_r", "loc.barrows_door_i_l"],
    ["loc.barrows_door_j_r", "loc.barrows_door_j_l"],
    ["loc.barrows_door_k_r", "loc.barrows_door_k_l"],
    ["loc.barrows_door_l_r", "loc.barrows_door_l_l"],
    ["loc.barrows_door_m_r", "loc.barrows_door_m_l"],
    ["loc.barrows_door_n_r", "loc.barrows_door_n_l"],
    ["loc.barrows_door_o_r", "loc.barrows_door_o_l"],
    ["loc.barrows_door_p_r", "loc.barrows_door_p_l"],
];

const LADDERS: readonly Gameval[] = ["loc.barrows_ladder_a", "loc.barrows_ladder_c", "loc.barrows_ladder_g", "loc.barrows_ladder_i"];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));

export const ASSETS = {
    rooms: {
        barrows_surface: ROOMS.barrows_surface,
        barrows_crypts: ROOMS.barrows_crypts,
        barrows_tunnels: {
            ...ROOMS.barrows_tunnels,
            swaps: {
                ...Object.fromEntries(DOOR_LEAVES.flatMap(([r, l]) => [[gv(r), gv("loc.barrows_door_unlocked_r")], [gv(l), gv("loc.barrows_door_unlocked_l")]])),
                ...Object.fromEntries(LADDERS.map((ladder) => [gv(ladder), -1])),
                [gv("loc.barrows_stone_chest")]: -1,
            },
        },
    },
    npcs: Object.fromEntries(Object.entries(BARROWS_NPCS).map(([key, { npc, seqs }]) => [`barrows_${key}`, { id: gv(npc), animations: animationsOf(seqs) }])),
    spotAnims: Object.fromEntries(BARROWS_SPOTANIMS.map((name) => [name.slice("spotanim.".length), { id: gv(name) }])),
    playerAnimations: { human_dig: { id: gv("seq.human_dig") } },
    locs: {
        barrowsLadder: { id: gv("loc.barrows_ladder") },
        barrowsChestClosed: { id: gv("loc.barrows_stone_chest_closed") },
        barrowsChestOpen: { id: gv("loc.barrows_stone_chest_open") },
    },
} as const satisfies CacheAssets;
