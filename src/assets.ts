import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { GAMEVALS, Gameval } from "./generated/gamevals";
import { NPC_LEVELS, NPC_TURN, NPC_TURN_DEFAULT } from "./generated/npc-levels";
import { ROOMS } from "./cox/data/rooms";
import { GEAR_SEQS } from "./site/gearLooks";

export const gv = (name: Gameval): number => GAMEVALS[name];

/** The npc's combat level in the cache, 0 for npcs without one (hover text then shows none). */
export const npcLevel = (name: Gameval): number => NPC_LEVELS[name] ?? 0;

/** The npc's cache turn speed in radians per 20 ms client cycle (2048 JAU a circle); 0 for npcs that never turn. */
export const npcTurnRate = (name: Gameval): number => ((NPC_TURN[name] ?? NPC_TURN_DEFAULT) * Math.PI * 2) / 2048;

/** Every Olm head sequence; the index in this list is the pose index the renderer plays. */
export const OLM_HEAD_SEQS = [
    "seq.olm_head_idle_front",
    "seq.olm_head_idle_left",
    "seq.olm_head_idle_right",
    "seq.olm_head_idle_front_enraged",
    "seq.olm_head_idle_left_enraged",
    "seq.olm_head_idle_right_enraged",
    "seq.olm_head_attack_acid_front",
    "seq.olm_head_attack_acid_left",
    "seq.olm_head_attack_acid_right",
    "seq.olm_head_attack_front_enraged",
    "seq.olm_head_attack_left_enraged",
    "seq.olm_head_attack_right_enraged",
    "seq.olm_head_turn_left",
    "seq.olm_head_turn_left_reverse",
    "seq.olm_head_turn_right",
    "seq.olm_head_turn_right_reverse",
    "seq.olm_head_turn_left_right",
    "seq.olm_head_turn_right_left",
    "seq.olm_head_rotate_left_enraged",
    "seq.olm_head_rotate_left_reversed_enraged",
    "seq.olm_head_rotate_right_enraged",
    "seq.olm_head_rotate_right_reversed_enraged",
    "seq.olm_head_rotate_left_right_enraged",
    "seq.olm_head_rotate_right_left_enraged",
    "seq.olm_head_spawn",
    "seq.olm_head_spawn_enraged",
    "seq.olm_head_death_front",
    "seq.olm_head_initial",
] as const satisfies readonly Gameval[];

export const OLM_LEFT_SEQS = [
    "seq.olm_hand_left_idle",
    "seq.olm_hand_left_stunned_idle",
    "seq.olm_hand_left_spawn",
    "seq.olm_hand_left_death",
    "seq.olm_hand_left_cast_stun",
    "seq.olm_hand_left_cast_earthshock",
    "seq.olm_hand_left_cast_earthquake",
    "seq.olm_hand_left_cast_heal",
    "seq.olm_hand_left_stunned",
    "seq.olm_hand_left_unstunned",
    "seq.olm_hand_left_initial",
    "seq.olm_hand_left_gripping_spawn1",
    "seq.olm_hand_left_gripping_spawn2",
    "seq.olm_hand_left_gripping_idle",
    "seq.olm_hand_left_gripping_attack_stun",
    "seq.olm_hand_left_gripping_attack_heal",
    "seq.olm_hand_left_gripping_attack_earthshock",
    "seq.olm_hand_left_gripping_attack_earthquake",
] as const satisfies readonly Gameval[];

export const OLM_RIGHT_SEQS = [
    "seq.olm_hand_right_idle",
    "seq.olm_hand_right_spawn",
    "seq.olm_hand_right_death",
    "seq.olm_hand_right_initial",
] as const satisfies readonly Gameval[];

/** A room's scene asset: its rectangle, without the sim-only collision options. */
const roomAsset = ({ id, plane, x, y, width, height }: { id: number; plane: number; x: number; y: number; width: number; height: number }) => ({ id, plane, x, y, width, height });

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));

export const OLM_SPOTANIMS = [
    "spotanim.olm_firebreath_travel",
    "spotanim.olm_generic_range_proj",
    "spotanim.olm_weak_mage_impact",
    "spotanim.olm_weak_range_impact",
    "spotanim.olm_weak_melee_impact",
    "spotanim.olm_firewall_travel_2",
    "spotanim.olm_weak_mage_proj",
    "spotanim.olm_weak_range_proj",
    "spotanim.olm_weak_melee_proj",
    "spotanim.olm_acid_spit",
    "spotanim.olm_burnwithme_travel",
    "spotanim.raids_olm_shattercrystal",
    "spotanim.olm_crystalrock_falling",
    "spotanim.olm_crystal_explode",
    "spotanim.olm_crystal_bomb_travel",
    "spotanim.olm_crystal_bomb_explode",
    "spotanim.olm_firewall_travel",
    "spotanim.waterstrike_impact",
    "spotanim.olm_shockwave",
    "spotanim.olm_playerswap_0",
    "spotanim.olm_playerswap_1",
    "spotanim.olm_playerswap_2",
    "spotanim.olm_playerswap_3",
    "spotanim.olm_healme_spit",
    "spotanim.olm_healme_spotanim",
    "spotanim.olm_burnwithme_pl_spot",
    "spotanim.olm_crystalwave_shatter",
    "spotanim.raids_olm_central_shattercrystal",
    "spotanim.gargboss_debris_shadow_120",
    "spotanim.sp_attackglow_red",
    "spotanim.failedspell_impact",
    "spotanim.crumbleundead_impact",
] as const satisfies readonly Gameval[];

export const OLM_ROOM_REGION = 12889;

/** Tekton's sequences; pose index = 2 + position (0 and 1 are the npc's own stand and walk). */
export const TEKTON_SEQS = [
    "seq.tekton_spawn",
    "seq.tekton_avil_transition_to_idle",
    "seq.tekton_idle_transition_to_anvil",
    "seq.tekton_idle",
    "seq.tekton_walk",
    "seq.tekton_ready",
    "seq.tekton_ready_defend",
    "seq.tekton_attack_stab",
    "seq.tekton_slash",
    "seq.tekton_hammer_crush",
    "seq.tekton_idle_enraged",
    "seq.tekton_walk_enraged",
    "seq.tekton_avil_transition_to_idle_enraged",
    "seq.tekton_ready_enraged",
    "seq.tekton_ready_defend_enraged",
    "seq.tekton_hammer_crush_enraged",
    "seq.tekton_attack_stab_enraged",
    "seq.tekton_slash_enraged",
    "seq.tekton_death",
] as const satisfies readonly Gameval[];

export const VASA_SEQS = [
    "seq.vasa_dormant",
    "seq.vasa_spawn",
    "seq.vasa_stun_spawn",
    "seq.vasa_attack",
    "seq.vasa_walk",
    "seq.vasa_heal_spawn",
    "seq.vasa_heal_idle",
    "seq.vasa_healed",
    "seq.vasa_death",
    "seq.vasa_idle",
] as const satisfies readonly Gameval[];

export const VANGUARD_SEQS = [
    "seq.vanguard_dormant",
    "seq.vanguard_spawn",
    "seq.vanguard_walk",
    "seq.vanguard_idle_basic",
    "seq.vanguard_heal",
    "seq.vanguard_death",
    "seq.vanguard_idle_basic_idle_magic_transition",
    "seq.vanguard_idle_magic",
    "seq.vanguard_defend_magic",
    "seq.vanguard_attack_magic",
    "seq.vanguard_idle_magic_idle_basic_transition",
    "seq.vanguard_idle_basic_idle_melee_transition",
    "seq.vanguard_idle_melee",
    "seq.vanguard_defend_melee",
    "seq.vanguard_attack_melee",
    "seq.vanguard_idle_melee_idle_basic_transition",
    "seq.vanguard_idle_basic_idle_ranged_transition",
    "seq.vanguard_idle_ranged",
    "seq.vanguard_defend_ranged",
    "seq.vanguard_attack_ranged",
    "seq.vanguard_idle_ranged_idle_basic_transition",
] as const satisfies readonly Gameval[];

export const VESPULA_SEQS = [
    "seq.vespula_walk",
    "seq.vespula_idle",
    "seq.vespula_attack_ranged",
    "seq.vespula_defend",
    "seq.vespula_takeoff",
    "seq.vespula_flying",
    "seq.vespula_attack_melee_flying",
    "seq.vespula_attack_ranged_flying",
    "seq.vespula_defend_flying",
    "seq.vespula_landing",
    "seq.vespula_death_walking",
    "seq.vespula_death_flying",
] as const satisfies readonly Gameval[];

export const GRUB_SEQS = [
    "seq.luxgrub_idle_healthy",
    "seq.luxgrub_idle_sickly",
    "seq.luxgrub_idle_infected",
    "seq.luxgrub_death",
    "seq.luxgrub_dead",
] as const satisfies readonly Gameval[];

export const SOLDIER_SEQS = [
    "seq.vespula_idle",
    "seq.vespine_walk",
    "seq.vespine_hatch",
    "seq.vespine_explode",
    "seq.vespula_flying",
    "seq.vespula_attack_melee_flying",
    "seq.vespula_landing",
] as const satisfies readonly Gameval[];

export const MUTTADILE_SEQS = [
    "seq.dohgadyle_idle",
    "seq.dohgadyle_defend",
    "seq.dohgadyle_walk",
    "seq.dohgadyle_bite",
    "seq.dohgadyle_bark",
    "seq.dohgadyle_lazor",
    "seq.dohgadyle_emerge",
    "seq.dohgadyle_slam",
    "seq.dohgadyle_idle_water",
    "seq.dohgadyle_death",
] as const satisfies readonly Gameval[];

export const GUARDIAN_SEQS = [
    "seq.human_staffready_statue",
    "seq.human_staff_pound",
    "seq.human_staff_pummel",
    "seq.human_staff_spike",
] as const satisfies readonly Gameval[];

export const MYSTIC_SEQS = [
    "seq.skeleton_update_ready",
    "seq.skeleton_update_walk",
    "seq.skeleton_update_attack_sword",
    "seq.skeleton_update_mage_casting",
    "seq.skeleton_update_death",
] as const satisfies readonly Gameval[];

export const SHAMAN_SEQS = [
    "seq.shay_lizard_warrior_ready",
    "seq.shay_lizard_warrior_walk",
    "seq.shay_lizard_warrior_death",
    "seq.shayzien_lizard_boss_hands_to_head",
    "seq.shayzien_lizard_boss_tail_swipe",
    "seq.shayzien_lizard_boss_jump",
    "seq.shayzien_lizard_boss_land",
    "seq.shayzien_lizard_boss_minion_summon",
] as const satisfies readonly Gameval[];

export const SPAWN_SEQS = ["seq.shay_lizard_warrior_ready", "seq.shay_lizard_warrior_walk", "seq.shay_lizard_warrior_death"] as const satisfies readonly Gameval[];

export const DEATHLY_RANGER_SEQS = ["seq.human_ready", "seq.human_walk_f", "seq.human_bow", "seq.human_death"] as const satisfies readonly Gameval[];
export const DEATHLY_MAGE_SEQS = ["seq.human_staffready", "seq.human_halberdwalk_f", "seq.human_caststrike_staff", "seq.human_death"] as const satisfies readonly Gameval[];
export const BARRIER_SEQS = ["seq.castlewars_portalglow"] as const satisfies readonly Gameval[];

export const CRAB_SEQS = ["seq.horror_crab_ready", "seq.horror_crab_walk", "seq.horror_crab_attack", "seq.horror_crab_hide"] as const satisfies readonly Gameval[];
export const ENERGY_SEQS = ["seq.stoneglow"] as const satisfies readonly Gameval[];

export const SCAVENGER_SEQS = ["seq.skavid_ready", "seq.raids_thievingchests_eat", "seq.raids_thievingchests_sleeping"] as const satisfies readonly Gameval[];

export const ICE_DEMON_SEQS = ["seq.demon_ready", "seq.demon_walk", "seq.demon_attack", "seq.demon_casting", "seq.demon_death"] as const satisfies readonly Gameval[];

export const AKKHA_SEQS = [
    "seq.npc_akkha_idle_spear",
    "seq.npc_akkha_walk_02_spear",
    "seq.npc_akkha_attack_melee_spear",
    "seq.npc_akkha_attack_ranged_spear",
    "seq.npc_akkha_attack_magic_spear",
    "seq.npc_akkha_attack_magic_01_spear",
    "seq.npc_akkha_attack_magic_02_spear",
    "seq.npc_akkha_attack_magic_03_spear",
    "seq.npc_akkha_attack_magic_04_spear",
    "seq.npc_akkha_teleport_disappear_spear",
    "seq.npc_akkha_teleport_appear_spear",
    "seq.npc_akkha_spawn_spear",
    "seq.npc_akkha_death_spear",
] as const satisfies readonly Gameval[];
export const ORB_SEQS = ["seq.fx_orb_dust_idle"] as const satisfies readonly Gameval[];
export const GLOW_SEQS = ["seq.fx_symbol_floor_glow01"] as const satisfies readonly Gameval[];

/** The hourglass pillar by each Akkha shadow corner, in its three states (base, dead, alive, full). */
export const AKKHA_PILLARS = {
    NE: ["loc.akkha_arena_outer_lvl2_23", "loc.akkha_arena_outer_lvl2_23_empty01", "loc.akkha_arena_outer_lvl2_23_empty02", "loc.akkha_arena_outer_lvl2_23_full01"],
    SE: ["loc.akkha_arena_outer_lvl2_58", "loc.akkha_arena_outer_lvl2_58_empty01", "loc.akkha_arena_outer_lvl2_58_empty02", "loc.akkha_arena_outer_lvl2_58_full01"],
    SW: ["loc.akkha_arena_outer_lvl2_57", "loc.akkha_arena_outer_lvl2_57_empty01", "loc.akkha_arena_outer_lvl2_57_empty02", "loc.akkha_arena_outer_lvl2_57_full01"],
    NW: ["loc.akkha_arena_outer_lvl2_22", "loc.akkha_arena_outer_lvl2_22_empty01", "loc.akkha_arena_outer_lvl2_22_empty02", "loc.akkha_arena_outer_lvl2_22_full01"],
} as const satisfies Record<string, readonly Gameval[]>;

export const AKKHA_GLOWS = {
    NE: "loc.akkha_symbol_glow_darkness",
    SE: "loc.akkha_symbol_glow_lightning",
    SW: "loc.akkha_symbol_glow_freeze",
    NW: "loc.akkha_symbol_glow_burn",
} as const satisfies Record<string, Gameval>;

export const TOA_SPOTANIMS = [
    "spotanim.akkha_ranged_travel",
    "spotanim.akkha_magic_travel",
    "spotanim.akkha_magic_impact",
    "spotanim.akkha_darkness",
    "spotanim.akkha_lightning",
    "spotanim.akkha_freeze",
    "spotanim.akkha_burn",
    "spotanim.akkha_enrage_orb_impact",
    "spotanim.firebolt_impact",
] as const satisfies readonly Gameval[];

/** Path of Het: board pieces the room places and lifts, as locs. */
export const HET_LOCS = [
    "loc.toa_het_mirror",
    "loc.toa_het_mirror_fixed",
    "loc.toa_het_mirror_dirty",
    "loc.toa_het_barrier_internal",
    "loc.toa_het_barrier_internal_rising",
    "loc.toa_het_barrier_end",
    "loc.toa_het_barrier_end_rising",
    "loc.toa_het_barrier_destructable_internal",
    "loc.toa_het_barrier_destructable_internal_rising",
    "loc.toa_het_barrier_destructable_end",
    "loc.toa_het_barrier_destructable_end_rising",
    "loc.toa_het_barrier_destroyed",
    "loc.toa_het_source",
    "loc.toa_het_target",
    "loc.toa_het_goal_dead",
] as const satisfies readonly Gameval[];

export const HET_SPOTANIMS = [
    "spotanim.fx_beam_attack01",
    "spotanim.fx_beam_attack03",
    "spotanim.fx_beam_attack05",
    "spotanim.fx_beam_attack06",
    "spotanim.fx_beam_attack07",
    "spotanim.fx_beam_attack08",
    "spotanim.fx_beam_impact01",
    "spotanim.shadow_burst_impact",
    "spotanim.shadow_rush_impact",
    "spotanim.fx_obelisk01_glow01",
    "spotanim.fx_obelisk01_glow02",
] as const satisfies readonly Gameval[];

export const HET_ORB_SEQS = ["seq.toa_het_orb_walk01"] as const satisfies readonly Gameval[];

export const SCARAB_SEQS = [
    "seq.npc_scarab_idle",
    "seq.npc_scarab_walk",
    "seq.npc_scarab_ranged_attack",
    "seq.npc_scarab_death",
    "seq.npc_scarab_spawn",
] as const satisfies readonly Gameval[];

export const KEPHRI_SEQS = [
    "seq.npc_kephri_idle",
    "seq.npc_kephri_walk01",
    "seq.npc_kephri_attack_magic_radial",
    "seq.npc_kephri_attack_special_eggs",
    "seq.npc_kephri_stunned",
    "seq.npc_kephri_stunned_idle",
    "seq.npc_kephri_stunned_wakeup",
    "seq.npc_kephri_death",
    "seq.npc_kephri_dead",
] as const satisfies readonly Gameval[];

/** Kephri's guardians and agile scarabs: ground and flying scarab poses. */
export const KEPHRI_SCARAB_SEQS = [
    "seq.npc_scarab_idle",
    "seq.npc_scarab_walk",
    "seq.npc_scarab_attack",
    "seq.npc_scarab_ranged_attack",
    "seq.npc_scarab_spawn",
    "seq.npc_scarab_death",
    "seq.npc_scarab_flying_idle",
    "seq.npc_scarab_flying_attack",
    "seq.npc_scarab_flying_spawn",
    "seq.npc_scarab_flying_death",
    "seq.npc_scarab_flying_death02",
] as const satisfies readonly Gameval[];

export const SWARM_SEQS = [
    "seq.npc_swarm01_scarab01_idle01",
    "seq.npc_swarm01_scarab01_spawn01",
    "seq.npc_swarm01_scarab01_integrate01",
    "seq.npc_swarm01_scarab01_death01",
] as const satisfies readonly Gameval[];

/** Apmeken's baboons share one mandrill rig. */
export const BABOON_SEQS = [
    "seq.npc_mandrill_idle",
    "seq.npc_mandrill_walk02",
    "seq.npc_mandrill_attack_melee",
    "seq.npc_mandrill_attack_ranged_02",
    "seq.npc_mandrill_attack_magic",
    "seq.npc_mandrill_attack_magic_02",
    "seq.npc_mandrill_explode",
    "seq.npc_mandrill_despawn02",
] as const satisfies readonly Gameval[];

export const BABA_SEQS = [
    "seq.npc_mandrill_idle",
    "seq.npc_mandrill_walk01",
    "seq.npc_baba_attack_melee",
    "seq.npc_mandrill_spawn01",
    "seq.npc_mandrill_despawn01",
    "seq.npc_mandrill_attack_special_jump01",
    "seq.npc_mandrill_attack_special_ranged01",
    "seq.npc_mandrill_attack_special_idle01",
    "seq.npc_mandrill_attack_special_end01",
    "seq.npc_mandrill_attack_ranged_01",
    "seq.npc_mandrill_attack_magic",
] as const satisfies readonly Gameval[];

export const BABA_BABOON_SEQS = [
    "seq.npc_mandrill_idle",
    "seq.npc_mandrill_walk02",
    "seq.npc_mandrill_attack_melee",
    "seq.npc_mandrill_attack_ranged_02",
    "seq.npc_mandrill_despawn02",
] as const satisfies readonly Gameval[];

export const BOULDER_SEQS = ["seq.toa_boulder_rolling"] as const satisfies readonly Gameval[];

export const BABA_LOCS = ["loc.toa_baba_coffin_closed", "loc.toa_baba_coffin_open", "loc.toa_baba_banana_peel"] as const satisfies readonly Gameval[];

export const BABA_SPOTANIMS = [
    "spotanim.toa_baba_balls_travel",
    "spotanim.toa_baba_ranged_travel",
    "spotanim.toa_baba_skull_proj",
    "spotanim.toa_baba_rock_fall",
    "spotanim.toa_baba_rock_fall_faster",
    "spotanim.toa_baba_rock_fall_fastest",
    "spotanim.darkbow_smoke_arrow_impact",
    "spotanim.gargboss_debris_shadow_150",
] as const satisfies readonly Gameval[];

export const APMEKEN_BABOONS = [
    "npc.toa_path_apmeken_baboon_melee_1",
    "npc.toa_path_apmeken_baboon_melee_2",
    "npc.toa_path_apmeken_baboon_ranged_1",
    "npc.toa_path_apmeken_baboon_ranged_2",
    "npc.toa_path_apmeken_baboon_magic_1",
    "npc.toa_path_apmeken_baboon_magic_2",
    "npc.toa_path_apmeken_baboon_shaman",
    "npc.toa_path_apmeken_baboon_zombie",
    "npc.toa_path_apmeken_baboon_cursed",
    "npc.toa_path_apmeken_baboon_thrall",
] as const satisfies readonly Gameval[];

export const APMEKEN_LOCS = [
    "loc.toa_path_apmeken_pillar",
    "loc.toa_path_apmeken_pillar_shaking",
    "loc.toa_path_apmeken_hammers",
    "loc.toa_path_apmeken_potions",
    "loc.toa_path_apmeken_venom_pool",
    "loc.toa_path_barrier",
] as const satisfies readonly Gameval[];

export const CROC_SEQS = ["seq.croc_ready", "seq.croc_walk", "seq.croc_attack_merge", "seq.croc_death"] as const satisfies readonly Gameval[];

export const CRONDIS_PALMS = [
    "npc.toa_crondis_tree_1",
    "npc.toa_crondis_tree_2",
    "npc.toa_crondis_tree_3",
    "npc.toa_crondis_tree_4",
    "npc.toa_crondis_tree_5",
] as const satisfies readonly Gameval[];

export const CRONDIS_LOCS = [
    "loc.toa_crondis_water_source",
    "loc.toa_crondis_water_source_empty",
    "loc.toa_crondis_column_trap",
    "loc.toa_crondis_orb",
    "loc.toa_wall02_crocodiles04",
] as const satisfies readonly Gameval[];

/** The ground model of the Path of Crondis water container (its item's inventory model). */
export const WATER_CONTAINER_MODEL = 46070;

export const ZEBAK_SEQS = [
    "seq.npc_zebak01_idle",
    "seq.npc_zebak01_attack_melee",
    "seq.npc_zebak01_attack_melee_enraged",
    "seq.npc_zebak01_attack_ranged",
    "seq.npc_zebak01_attack_ranged_enraged",
    "seq.npc_zebak01_attack_roar",
    "seq.npc_zebak01_attack_tail",
    "seq.npc_zebak01_death",
] as const satisfies readonly Gameval[];

export const ZEBAK_TAIL_SEQS = [
    "seq.npc_zebak02_idle",
    "seq.npc_zebak02_attack_melee",
    "seq.npc_zebak02_attack_melee_enraged",
    "seq.npc_zebak02_attack_ranged",
    "seq.npc_zebak02_attack_ranged_enraged",
    "seq.npc_zebak02_attack_roar",
    "seq.npc_zebak02_attack_tail",
    "seq.npc_zebak02_death",
] as const satisfies readonly Gameval[];

export const WAVE_SEQS = ["seq.ds2_tidal_proj", "seq.ds2_tidal_despawn"] as const satisfies readonly Gameval[];
export const WATER_CROC_SEQS = ["seq.swampbubs"] as const satisfies readonly Gameval[];
export const BLOOD_CLOUD_SEQS = ["seq.tob_blood_spawn_idle", "seq.tob_blood_spawn_walk", "seq.tob_blood_spawn_death"] as const satisfies readonly Gameval[];

export const ZEBAK_LOCS = [
    "loc.toa_zebak_vomit01",
    "loc.toa_zebak_vomit02",
    "loc.toa_zebak_vomit03",
    "loc.toa_zebak_vomit04",
    "loc.toa_zebak_vomit05",
    "loc.toa_zebak_vomit06",
    "loc.toa_zebak_vomit07",
    "loc.bloodsplatter1",
    "loc.bloodsplatter2",
    "loc.bloodsplatter3",
] as const satisfies readonly Gameval[];

export const ZEBAK_SPOTANIMS = [
    "spotanim.zebak_mage_projanim_initial",
    "spotanim.zebak_range_projanim_initial",
    "spotanim.zebak_mage_projanim_initial_enraged",
    "spotanim.zebak_range_projanim_initial_enraged",
    "spotanim.zebak_mage_split",
    "spotanim.zebak_ranged_split",
    "spotanim.zebak_mage_projanim_split",
    "spotanim.zebak_ranged_fragment01",
    "spotanim.zebak_ranged_fragment02",
    "spotanim.zebak_ranged_fragment03",
    "spotanim.zebak_ranged_fragment04",
    "spotanim.fireblast_impact",
    "spotanim.darkbow_smoke_arrow_impact",
    "spotanim.spell_blood_barrage_impact",
    "spotanim.zebak_vomit_projectile0",
    "spotanim.tob_xarpus_acidspit",
    "spotanim.zebak_safespot_travel",
    "spotanim.zebak_waterjug_travel",
    "spotanim.zebak_roar_wave_dust",
    "spotanim.zebak_waterjug_break",
    "spotanim.zebak_waterjug_splash_travel",
    "spotanim.waterstrike_impact",
    "spotanim.watersplash",
    "spotanim.zebak_rock_fall",
] as const satisfies readonly Gameval[];

/** Every warden form shares one rig: phase-one dormant and active, phase two, phase three. */
export const WARDEN_SEQS = [
    "seq.npc_wardens_dormant01",
    "seq.npc_wardens_walk01",
    "seq.npc_wardens_idle01",
    "seq.npc_wardens_idle02",
    "seq.npc_wardens_idle05",
    "seq.npc_wardens_kneeling01",
    "seq.npc_wardens_charging01",
    "seq.npc_wardens_impact01",
    "seq.npc_wardens_melee01",
    "seq.npc_wardens_ranged01",
    "seq.npc_wardens_magic01",
    "seq.npc_wardens_explosion01",
    "seq.npc_wardens_wake01",
    "seq.npc_wardens_wake02",
    "seq.npc_wardens_kneel01",
    "seq.npc_wardens_standup01",
    "seq.npc_wardens_attackleft01",
    "seq.npc_wardens_attackleft02",
    "seq.npc_wardens_attackright01",
    "seq.npc_wardens_attackright02",
    "seq.npc_wardens_attackcenter01",
    "seq.npc_wardens_attackcenter02",
    "seq.npc_wardens_stagger01",
    "seq.npc_wardens_release01",
    "seq.npc_wardens_charge01",
    "seq.npc_wardens_enraging01",
    "seq.npc_wardens_enraged01",
    "seq.npc_wardens_death01",
] as const satisfies readonly Gameval[];

export const WARDEN_NPCS = [
    "npc.toa_warden_elidinis_phase1_inactive",
    "npc.toa_warden_elidinis_phase1",
    "npc.toa_warden_elidinis_phase2_mage",
    "npc.toa_warden_elidinis_phase2_range",
    "npc.toa_warden_elidinis_phase2_exposed",
    "npc.toa_warden_elidinis_phase3_inactive",
    "npc.toa_warden_elidinis_phase3",
    "npc.toa_warden_elidinis_phase3_charging",
    "npc.toa_warden_tumeken_phase1_inactive",
    "npc.toa_warden_tumeken_phase1",
    "npc.toa_warden_tumeken_phase2_mage",
    "npc.toa_warden_tumeken_phase2_range",
    "npc.toa_warden_tumeken_phase2_exposed",
    "npc.toa_warden_tumeken_phase3_inactive",
    "npc.toa_warden_tumeken_phase3",
    "npc.toa_warden_tumeken_phase3_charging",
] as const satisfies readonly Gameval[];

export const OBELISK_SEQS = [
    "seq.fx_obelisk_wardens_phase01_idle01",
    "seq.fx_obelisk_wardens01_cast",
    "seq.fx_obelisk_wardens01_charge",
    "seq.fx_obelisk_wardens01_charge_part1",
    "seq.fx_obelisk_wardens01_charge_part2",
    "seq.fx_obelisk_wardens01_charge_part3",
    "seq.fx_obelisk_wardens02_open",
    "seq.fx_obelisk_wardens02_close",
    "seq.fx_obelisk_wardens02_bomb",
    "seq.fx_obelisk_wardens02_beam",
    "seq.fx_obelisk_wardens02_sweep",
    "seq.fx_obelisk_wardens02_death",
] as const satisfies readonly Gameval[];

export const OBELISK_NPCS = ["npc.toa_wardens_p1_obelisk_npc_inactive", "npc.toa_wardens_p1_obelisk_npc", "npc.toa_wardens_p2_obelisk_npc"] as const satisfies readonly Gameval[];
export const WARDENS_ENERGY_SEQS = ["seq.zuk_proj", "seq.fx_wardens_energy_death01"] as const satisfies readonly Gameval[];
export const CORE_SEQS = ["seq.spotanim_wardens01_core01_beat01"] as const satisfies readonly Gameval[];
export const SIPHON_SEQS = ["seq.fx_wardens_energy_grounded01"] as const satisfies readonly Gameval[];
export const OSMUMTEN_SEQS = ["seq.ghost_update_normal_ready", "seq.ghost_update_normal_walk", "seq.ghost_update_normal_despawn"] as const satisfies readonly Gameval[];
export const AMASCUT_SEQS = ["seq.npc_amascut_giant01_idle01", "seq.npc_amascut_giant01_suck01", "seq.npc_amascut_giant01_enrage01"] as const satisfies readonly Gameval[];
export const PHANTOM_SEQS = {
    zebak: ["seq.npc_zebak01_idle", "seq.npc_zebak01_attack_ranged_enraged"],
    baba: ["seq.npc_mandrill_idle", "seq.npc_mandrill_walk01", "seq.npc_baba_attack_melee"],
    kephri: ["seq.npc_kephri_idle", "seq.npc_kephri_attack_magic_radial"],
    akkha: ["seq.npc_akkha_idle_spear", "seq.npc_akkha_walk_02_spear", "seq.npc_akkha_attack_ranged_spear", "seq.npc_akkha_attack_magic_spear", "seq.npc_akkha_attack_magic_02_spear"],
} as const satisfies Record<string, readonly Gameval[]>;

export const PYRAMID_SEQS = ["seq.toa_wardens01_pyarmid_appear", "seq.toa_wardens01_pyramid_load", "seq.toa_wardens01_pyramid_attack", "seq.toa_wardens01_pyarmid_leave"] as const satisfies readonly Gameval[];
export const PYRAMID_LOCS = ["loc.toa_wardens_pyramid01", "loc.toa_wardens_pyramid02", "loc.toa_wardens_pyramid01_load", "loc.toa_wardens_pyramid02_load"] as const satisfies readonly Gameval[];

/** The charge ring on each warden's platform, a step every 5 charge. */
export const CHARGE_PLATFORMS = [
    "loc.toa_wardens_default_charging_platform_0",
    "loc.toa_wardens_default_charging_platform_1",
    "loc.toa_wardens_default_charging_platform_2",
    "loc.toa_wardens_default_charging_platform_3",
    "loc.toa_wardens_default_charging_platform_4",
    "loc.toa_wardens_default_charging_platform_5",
    "loc.toa_wardens_default_charging_platform_6",
    "loc.toa_wardens_default_charging_platform_7",
    "loc.toa_wardens_default_charging_platform_8",
    "loc.toa_wardens_default_charging_platform_9",
    "loc.toa_wardens_default_charging_platform_10",
    "loc.toa_wardens_default_charging_platform_11",
    "loc.toa_wardens_default_charging_platform_12",
    "loc.toa_wardens_default_charging_platform_13",
    "loc.toa_wardens_default_charging_platform_14",
    "loc.toa_wardens_default_charging_platform_15",
    "loc.toa_wardens_default_charging_platform_16",
    "loc.toa_wardens_default_charging_platform_17",
    "loc.toa_wardens_default_charging_platform_18",
    "loc.toa_wardens_default_charging_platform_19",
    "loc.toa_wardens_default_charging_platform_20",
] as const satisfies readonly Gameval[];

/** The enrage collapse's broken floor pieces (src/generated/wardens.ts). */
export const BROKEN_TILES = [
    "loc.toa_wardens_p3_brokentile01",
    "loc.toa_wardens_p3_brokentile01b",
    "loc.toa_wardens_p3_brokentile01c",
    "loc.toa_wardens_p3_brokentile02b",
    "loc.toa_wardens_p3_brokentile03b",
    "loc.toa_wardens_p3_brokentile03b_mirror",
    "loc.toa_wardens_p3_brokentile04",
    "loc.toa_wardens_p3_brokentile04b",
    "loc.toa_wardens_p3_brokentile04c",
    "loc.toa_wardens_p3_brokentile04b_mirror",
    "loc.toa_wardens_p3_brokentile05",
] as const satisfies readonly Gameval[];

export const WARDENS_SPOTANIMS = [
    "spotanim.fx_wardens_bomb01",
    "spotanim.fx_wardens_bomb02",
    "spotanim.fx_wardens_bomb03",
    "spotanim.fx_wardens_charging01",
    "spotanim.gargboss_debris_shadow_120",
    "spotanim.gargboss_debris_shadow_90",
    "spotanim.obelisk_explode_energy",
    "spotanim.projectile_warden_elidinis_core",
    "spotanim.projectile_warden_ranged01",
    "spotanim.projectile_warden_tumeken_core",
    "spotanim.spotanim_amascut01_strike01",
    "spotanim.spotanim_amascut01_sucking01",
    "spotanim.spotanim_amascut01_sucking01_enraged01",
    "spotanim.spotanim_amascut01_sucking01_flash01",
    "spotanim.spotanim_wardens01_idle05",
    "spotanim.zebak_ranged_fragment02",
    "spotanim.zebak_ranged_fragment03",
    "spotanim.zebak_ranged_fragment04",
    "spotanim.spotanim_amascut01_strike01_highlight01",
    "spotanim.spotanim_wardens01_dronestrike01_fire01",
    "spotanim.spotanim_wardens01_explosion01_explode01",
    "spotanim.spotanim_wardens01_magic01_activate01",
    "spotanim.spotanim_wardens01_magic02_activate01",
    "spotanim.spotanim_wardens01_undertile01_explode01",
    "spotanim.spotanim_wardens01_undertile01_explode02",
    "spotanim.spotanim_wardens01_undertile01_explode03",
    "spotanim.spotanim_wardens01_undertile01_explode04",
    "spotanim.spotanim_wardens_phase01_ball01",
    "spotanim.spotanim_wardens_phase01_ball02",
    "spotanim.spotanim_wardens_tiles01",
    "spotanim.toa_baba_rock_fall",
    "spotanim.toa_baba_rock_fall_faster",
    "spotanim.toa_baba_rock_fall_fastest",
    "spotanim.toa_wardens_entomb_end",
    "spotanim.toa_wardens_entomb_miss",
    "spotanim.toa_wardens_entomb_travel",
    "spotanim.toa_wardens_prayer_magic_impact",
    "spotanim.toa_wardens_prayer_magic_travel",
    "spotanim.toa_wardens_prayer_melee_impact",
    "spotanim.toa_wardens_prayer_melee_travel",
    "spotanim.toa_wardens_prayer_ranged_impact",
    "spotanim.toa_wardens_prayer_ranged_travel",
    "spotanim.vfx_scarab_explosion01",
    "spotanim.vfx_scarab_explosion02",
    "spotanim.vfx_scarab_explosion03",
    "spotanim.vfx_scarab_explosion04",
    "spotanim.vorkath_area_travel",
    "spotanim.vorkath_area_travel_small",
    "spotanim.wardens_burn_warn",
    "spotanim.wardens_darkness_warn",
    "spotanim.wardens_lightning",
    "spotanim.wardens_lightning_warn",
    "spotanim.akkha_magic_travel",
    "spotanim.akkha_ranged_travel",
] as const satisfies readonly Gameval[];

export const CRONDIS_SPOTANIMS = ["spotanim.crondis_column_trap_anim"] as const satisfies readonly Gameval[];

export const APMEKEN_SPOTANIMS = [
    "spotanim.toa_path_apmeken_gain_sight",
    "spotanim.toa_path_apmeken_sight_warning",
    "spotanim.toa_path_apmeken_sight_warning02",
    "spotanim.toa_path_apmeken_gas",
    "spotanim.toa_path_apmeken_rubble",
    "spotanim.toa_baboon_ranged_travel_1",
    "spotanim.toa_baboon_ranged_travel_2",
    "spotanim.toa_baboon_magic_travel_1",
    "spotanim.nex_summon",
    "spotanim.spotanim_mandrill_explode",
    "spotanim.fireblast_impact",
] as const satisfies readonly Gameval[];

export const EGG_SEQS = ["seq.nightmare_infection_spotanim_spawn"] as const satisfies readonly Gameval[];

export const KEPHRI_SPOTANIMS = [
    "spotanim.vorkath_area_travel",
    "spotanim.vorkath_area_travel_small",
    "spotanim.gargboss_debris_shadow_120",
    "spotanim.gargboss_debris_shadow_90",
    "spotanim.gargboss_debris_shadow_60",
    "spotanim.vfx_scarab_explosion01",
    "spotanim.vfx_scarab_explosion02",
    "spotanim.vfx_scarab_explosion03",
    "spotanim.vfx_scarab_explosion04",
    "spotanim.kephri_kamikaze_scarab",
    "spotanim.kephri_kamikaze_scarab_explode",
    "spotanim.kephri_indicate_player_for_dung",
    "spotanim.kephri_dung_drop",
    "spotanim.kephri_shield_death",
    "spotanim.kephri_shield_reform",
    "spotanim.projectile_dungball01",
    "spotanim.projectile_dungball02",
    "spotanim.spotanim_dungball_explosion01",
    "spotanim.toa_kephri_melee_heal",
    "spotanim.toa_kephri_mage_charge",
    "spotanim.stunned_thieving",
] as const satisfies readonly Gameval[];

/** Path of Scabaras: plates, buttons and glows the room lays down. */
export const SCABARAS_LOCS = [
    "loc.toa_scabaras_simonsays_button",
    "loc.toa_scabaras_simonsays_tile_up",
    "loc.toa_scabaras_simonsays_tile_down",
    "loc.toa_scabaras_simonsays_tile_down_player",
    "loc.toa_scabaras_totaltiles_tablet",
    "loc.toa_scabaras_lightsout_tile_off",
    "loc.toa_scabaras_stepping_stone",
    "loc.toa_scabaras_spawn_hole",
    "loc.toa_scabaras_totaltiles_tile1",
    "loc.toa_scabaras_totaltiles_tile2",
    "loc.toa_scabaras_totaltiles_tile3",
    "loc.toa_scabaras_totaltiles_tile4",
    "loc.toa_scabaras_totaltiles_tile5",
    "loc.toa_scabaras_totaltiles_tile6",
    "loc.toa_scabaras_totaltiles_tile7",
    "loc.toa_scabaras_totaltiles_tile8",
    "loc.toa_scabaras_totaltiles_tile9",
    "loc.toa_scabaras_memorygame_button1",
    "loc.toa_scabaras_memorygame_button2",
    "loc.toa_scabaras_memorygame_button3",
    "loc.toa_scabaras_memorygame_button4",
    "loc.toa_scabaras_memorygame_button5",
    "loc.toa_scabaras_memorygame_button6",
    "loc.toa_scabaras_memorygame_button7",
    "loc.toa_scabaras_memorygame_button8",
    "loc.toa_scabaras_memorygame_button9",
    "loc.toa_scabaras_memorygame_tile1",
    "loc.toa_scabaras_memorygame_tile2",
    "loc.toa_scabaras_memorygame_tile3",
    "loc.toa_scabaras_memorygame_tile4",
    "loc.toa_scabaras_memorygame_tile5",
    "loc.toa_scabaras_memorygame_tile6",
    "loc.toa_scabaras_memorygame_tile7",
    "loc.toa_scabaras_memorygame_tile8",
    "loc.toa_scabaras_memorygame_tile9",
] as const satisfies readonly Gameval[];

/** Glow overlays (animated). */
export const SCABARAS_GLOWS = [
    "loc.toa_scabaras_fx01",
    "loc.toa_scabaras_fx03",
    "loc.toa_scabaras_fx04",
    "loc.toa_scabaras_fx05",
    "loc.toa_scabaras_fx06",
    "loc.toa_scabaras_fx07",
    "loc.toa_scabaras_fx08",
    "loc.toa_scabaras_fx09",
    "loc.toa_scabaras_fx10",
    "loc.toa_scabaras_fx11",
    "loc.toa_scabaras_fx12",
] as const satisfies readonly Gameval[];

export const SCABARAS_SPOTANIMS = [
    "spotanim.ga_beast_rock_fall",
    "spotanim.mm_roofcollapse",
    "spotanim.toa_scarab_ranged_projectile01",
] as const satisfies readonly Gameval[];

/** Player sequences rooms play (picking, chopping); the SDK's own poses stay as they are. */
export const PLAYER_SEQS = [
    "seq.human_pickuptable",
    "seq.human_caststrike_staff",
    "seq.human_woodcutting_dragon_axe",
    "seq.human_blunt_spike",
    "seq.human_blunt_pound",
    "seq.human_createfire",
    "seq.human_walk_logbalance",
    "seq.human_rockhammer_hit",
    "seq.human_mining_het_dragon_pickaxe",
    "seq.human_pickupfloor",
    "seq.human_longcrawl",
    "seq.human_spot_jump",
    "seq.toa_flip_tile",
    "seq.human_pickpocket",
    "seq.human_troll_flyback_merge",
    "seq.human_poh_build",
    "seq.farming_ingredient_sprinkle",
    "seq.human_knockdown",
    "seq.agilityarena_player_spikedback",
    "seq.human_swim",
    "seq.human_swim_ready",
    "seq.toa_wardens_entomb",
    "seq.toa_wardens_entomb_loop",
    "seq.toa_wardens_entomb_end",
] as const satisfies readonly Gameval[];

export const ROOM_SPOTANIMS = [
    "spotanim.xeric_teleport_spotanim",
    "spotanim.raids_vasanistirio_magic_travel",
    "spotanim.raids_vasanistirio_magic_impact",
    "spotanim.raids_vasanistirio_range_travel",
    "spotanim.raids_vasanistirio_range_impact",
    "spotanim.wild_falloff_meteor_flying",
    "spotanim.wild_falloff_meteor_blast",
    "spotanim.raids_vanguard_range_0",
    "spotanim.raids_vanguard_magic",
    "spotanim.raids_vanguard_swirl_high_health_spotanim",
    "spotanim.raids_vanguard_swirl_low_health_spotanim",
    "spotanim.raids_vespula_poison",
    "spotanim.raids_vespula_vespine_hatch",
    "spotanim.raids_vespula_portal_attack",
    "spotanim.raids_vespula_vespine_explode",
    "spotanim.lizardman_spit",
    "spotanim.snakeboss_fireball",
    "spotanim.rockfall",
    "spotanim.fireblast_travel",
    "spotanim.fireblast_impact",
    "spotanim.vulnerability_travel",
    "spotanim.vulnerability_impact",
    "spotanim.lizardshaman_spit_acid",
    "spotanim.lizardshaman_acid_splash",
    "spotanim.lizardshaman_spawn_explode",
    "spotanim.raids_icedemon_iceball_travel",
    "spotanim.raids_icedemon_iceball_hit",
    "spotanim.ice_burst_travel",
    "spotanim.ice_burst_impact",
    "spotanim.rune_arrow_travel",
    "spotanim.waterblast_travel",
    "spotanim.waterblast_impact",
    "spotanim.raids_lasercrabs_shattercrystal",
] as const satisfies readonly Gameval[];

export const COX_ASSETS = {
    regions: {
        olmRoom: { id: OLM_ROOM_REGION },
    },
    rooms: {
        tekton: ROOMS.tekton,
        vasa: ROOMS.vasa,
        vanguards: ROOMS.vanguards,
        muttadiles: roomAsset(ROOMS.muttadiles),
        guardians: ROOMS.guardians,
        mystics: ROOMS.mystics,
        shamans: ROOMS.shamans,
        iceDemon: { ...ROOMS.iceDemon, swaps: { [gv("loc.raids_icedemon_brazier_unlit")]: -1, [gv("loc.raids_woodsource_roots")]: -1 } },
        crabs: {
            ...ROOMS.crabs,
            swaps: {
                [gv("loc.raids_lasercrabs_smallcrystal_black")]: -1,
                [gv("loc.raids_lasercrabs_smallcrystal_cyan")]: -1,
                [gv("loc.raids_lasercrabs_smallcrystal_magenta")]: -1,
                [gv("loc.raids_lasercrabs_smallcrystal_yellow")]: -1,
                [gv("loc.raids_lasercrabs_hammer")]: -1,
            },
        },
        thieving: { ...ROOMS.thieving, swaps: { [gv("loc.raids_thievingchest_closed")]: -1, [gv("loc.raids_thievingchest_creaturekeeper")]: -1 } },
        tightrope: { ...ROOMS.tightrope, swaps: { [gv("loc.raids_tightrope_keystone_loc")]: -1 } },
        vespula: { ...ROOMS.vespula, swaps: { [gv("loc.raids_vespula_herb_empty")]: -1 } },
        akkha: { ...ROOMS.akkha, swaps: Object.fromEntries(Object.values(AKKHA_PILLARS).map(([, dead]) => [gv(dead), -1])) },
        scabaras: {
            ...ROOMS.scabaras,
            swaps: {
                [gv("loc.toa_path_barrier")]: -1,
                [gv("loc.toa_scabaras_spawn_hole")]: -1,
                [gv("loc.toa_scabaras_stepping_stone")]: -1,
            },
        },
        kephri: ROOMS.kephri,
        apmeken: {
            ...ROOMS.apmeken,
            swaps: {
                [gv("loc.toa_path_apmeken_pillar")]: -1,
                [gv("loc.toa_path_apmeken_hammers")]: -1,
                [gv("loc.toa_path_apmeken_potions")]: -1,
                [gv("loc.toa_path_barrier")]: -1,
            },
        },
        baba: { ...ROOMS.baba, swaps: { [gv("loc.toa_baba_coffin_closed")]: -1 } },
        crondis: {
            ...ROOMS.crondis,
            swaps: {
                [gv("loc.toa_path_barrier")]: -1,
                [gv("loc.toa_crondis_row_trap")]: -1,
                [gv("loc.toa_crondis_row_trap_fire")]: -1,
            },
        },
        zebak: ROOMS.zebak,
        wardens: ROOMS.wardens,
        wardensFinal: ROOMS.wardensFinal,
        het: { ...ROOMS.het, swaps: { [gv("loc.toa_het_statue_parent")]: gv("loc.toa_het_statue_pickaxe_dragon01") } },
    },
    npcs: {
        olmFirewall: { id: gv("npc.olm_firewall_npc") },
        tekton: { id: gv("npc.raids_tekton_fighting_standard"), animations: animationsOf(TEKTON_SEQS) },
        vasa: { id: gv("npc.raids_vasanistirio_walking"), animations: animationsOf(VASA_SEQS) },
        vasaCrystal: { id: gv("npc.raids_vasanistirio_crystal") },
        vanguard: { id: gv("npc.raids_vanguard_walking"), animations: animationsOf(VANGUARD_SEQS) },
        vespula: { id: gv("npc.raids_vespula_flying"), animations: animationsOf(VESPULA_SEQS) },
        vespulaEnraged: { id: gv("npc.raids_vespula_enraged"), animations: animationsOf(VESPULA_SEQS) },
        vespulaGrounded: { id: gv("npc.raids_vespula_walking"), animations: animationsOf(VESPULA_SEQS) },
        vespulaPortal: { id: gv("npc.raids_vespula_portal") },
        luxGrub: { id: gv("npc.raids_vespula_caterpillar_healthy"), animations: animationsOf(GRUB_SEQS) },
        luxGrubDead: { id: gv("npc.raids_vespula_caterpillar_dead"), animations: animationsOf(GRUB_SEQS) },
        muttadileSmall: { id: gv("npc.raids_dogodile_junior"), animations: animationsOf(MUTTADILE_SEQS) },
        muttadileLarge: { id: gv("npc.raids_dogodile"), animations: animationsOf(MUTTADILE_SEQS) },
        muttadileSubmerged: { id: gv("npc.raids_dogodile_submerged") },
        guardianLeft: { id: gv("npc.raids_stoneguardians_left"), animations: animationsOf(GUARDIAN_SEQS) },
        guardianRight: { id: gv("npc.raids_stoneguardians_right"), animations: animationsOf(GUARDIAN_SEQS) },
        guardianLeftDead: { id: gv("npc.raids_stoneguardians_left_dead") },
        guardianRightDead: { id: gv("npc.raids_stoneguardians_right_dead") },
        mystic: { id: gv("npc.raids_skeletonmystic_a"), animations: animationsOf(MYSTIC_SEQS) },
        shaman: { id: gv("npc.raids_lizardshaman_a"), animations: animationsOf(SHAMAN_SEQS) },
        shamanSpawn: { id: gv("npc.zeah_lizardshaman_spawn"), animations: animationsOf(SPAWN_SEQS) },
        iceDemon: { id: gv("npc.raids_icedemon_combat"), animations: animationsOf(ICE_DEMON_SEQS) },
        iceDemonFrozen: { id: gv("npc.raids_icedemon_noncombat"), animations: animationsOf(ICE_DEMON_SEQS) },
        icefiend: { id: gv("npc.raids_icefiend") },
        crabGrey: { id: gv("npc.raids_lasercrabs_crab_grey"), animations: animationsOf(CRAB_SEQS) },
        crabRed: { id: gv("npc.raids_lasercrabs_crab_red"), animations: animationsOf(CRAB_SEQS) },
        crabGreen: { id: gv("npc.raids_lasercrabs_crab_green"), animations: animationsOf(CRAB_SEQS) },
        crabBlue: { id: gv("npc.raids_lasercrabs_crab_blue"), animations: animationsOf(CRAB_SEQS) },
        energyWhite: { id: gv("npc.raids_lasercrabs_energy_white"), animations: animationsOf(ENERGY_SEQS) },
        energyRed: { id: gv("npc.raids_lasercrabs_energy_red"), animations: animationsOf(ENERGY_SEQS) },
        energyGreen: { id: gv("npc.raids_lasercrabs_energy_green"), animations: animationsOf(ENERGY_SEQS) },
        energyBlue: { id: gv("npc.raids_lasercrabs_energy_blue"), animations: animationsOf(ENERGY_SEQS) },
        scavenger: { id: gv("npc.raids_thievingchest_beast_active"), animations: animationsOf(SCAVENGER_SEQS) },
        scavengerAsleep: { id: gv("npc.raids_thievingchest_beast_sleeping"), animations: animationsOf(SCAVENGER_SEQS) },
        deathlyRanger: { id: gv("npc.raids_tightrope_ranger"), animations: animationsOf(DEATHLY_RANGER_SEQS) },
        deathlyMage: { id: gv("npc.raids_tightrope_mage"), animations: animationsOf(DEATHLY_MAGE_SEQS) },
        vespineSoldier: { id: gv("npc.raids_vespula_vespine_walking"), animations: animationsOf(SOLDIER_SEQS) },
        vespineSoldierFlying: { id: gv("npc.raids_vespula_vespine_flying"), animations: animationsOf(SOLDIER_SEQS) },
        akkha: { id: gv("npc.akkha_spawn"), animations: animationsOf(AKKHA_SEQS) },
        akkhaShadow: { id: gv("npc.akkha_shadow"), animations: animationsOf(AKKHA_SEQS) },
        akkhaShadowEnrage: { id: gv("npc.akkha_shadow_enrage"), animations: animationsOf(AKKHA_SEQS) },
        akkhaOrbLightning: { id: gv("npc.akkha_trail_orb_lightning"), animations: animationsOf(ORB_SEQS) },
        akkhaOrbDarkness: { id: gv("npc.akkha_trail_orb_darkness"), animations: animationsOf(ORB_SEQS) },
        akkhaOrbBurn: { id: gv("npc.akkha_trail_orb_burn"), animations: animationsOf(ORB_SEQS) },
        akkhaOrbFreeze: { id: gv("npc.akkha_trail_orb_freeze"), animations: animationsOf(ORB_SEQS) },
        akkhaUnstableOrb: { id: gv("npc.akkha_enrage_orb"), animations: animationsOf(ORB_SEQS) },
        scabarasScarab: { id: gv("npc.toa_scabaras_scarab"), animations: animationsOf(SCARAB_SEQS) },
        scabarasObelisk: { id: gv("npc.toa_scabaras_guesser_obelisk") },
        scabarasObeliskLit: { id: gv("npc.toa_scabaras_guesser_obelisk_hit") },
        kephriShielded: { id: gv("npc.toa_kephri_boss_shielded"), animations: animationsOf(KEPHRI_SEQS) },
        kephriWeak: { id: gv("npc.toa_kephri_boss_weak"), animations: animationsOf(KEPHRI_SEQS) },
        kephriEnrage: { id: gv("npc.toa_kephri_boss_enrage"), animations: animationsOf(KEPHRI_SEQS) },
        kephriDead: { id: gv("npc.toa_kephri_boss_dead"), animations: animationsOf(KEPHRI_SEQS) },
        kephriSwarm: { id: gv("npc.toa_kephri_shield_scarab"), animations: animationsOf(SWARM_SEQS) },
        kephriSoldier: { id: gv("npc.toa_kephri_guardian_melee"), animations: animationsOf(KEPHRI_SCARAB_SEQS) },
        kephriSpitter: { id: gv("npc.toa_kephri_guardian_ranged"), animations: animationsOf(KEPHRI_SCARAB_SEQS) },
        kephriArcane: { id: gv("npc.toa_kephri_guardian_mage"), animations: animationsOf(KEPHRI_SCARAB_SEQS) },
        kephriAgile: { id: gv("npc.toa_kephri_scarab_rangekite"), animations: animationsOf(KEPHRI_SCARAB_SEQS) },
        kephriEggSmall: { id: gv("npc.kephri_egg_explode"), animations: animationsOf(EGG_SEQS) },
        kephriEggDark: { id: gv("npc.kephri_egg_hatch"), animations: animationsOf(EGG_SEQS) },
        ...Object.fromEntries(APMEKEN_BABOONS.map((name) => [name.slice(4), { id: gv(name), animations: animationsOf(BABOON_SEQS) }])),
        baba: { id: gv("npc.toa_baba"), animations: animationsOf(BABA_SEQS) },
        babaDigging: { id: gv("npc.toa_baba_digging"), animations: animationsOf(BABA_SEQS) },
        babaCoffin: { id: gv("npc.toa_baba_coffin"), animations: animationsOf(BABA_SEQS) },
        babaBaboon: { id: gv("npc.toa_baba_baboon"), animations: animationsOf(BABA_BABOON_SEQS) },
        babaBoulder: { id: gv("npc.toa_baba_boulder"), animations: animationsOf(BOULDER_SEQS) },
        babaBoulderWeak: { id: gv("npc.toa_baba_boulder_weak"), animations: animationsOf(BOULDER_SEQS) },
        babaRubble: { id: gv("npc.toa_baba_rubble") },
        crocodile: { id: gv("npc.toa_crondis_crocodile"), animations: animationsOf(CROC_SEQS) },
        ...Object.fromEntries(CRONDIS_PALMS.map((name) => [name.slice(4), { id: gv(name) }])),
        zebak: { id: gv("npc.toa_zebak"), animations: animationsOf(ZEBAK_SEQS) },
        zebakTail: { id: gv("npc.toa_zebak_tail"), animations: animationsOf(ZEBAK_TAIL_SEQS) },
        zebakJug: { id: gv("npc.toa_zebak_jug") },
        zebakJugRolling: { id: gv("npc.toa_zebak_jug_rolling") },
        zebakBoulder: { id: gv("npc.toa_zebak_safespot") },
        zebakWave: { id: gv("npc.toa_zebak_wave"), animations: animationsOf(WAVE_SEQS) },
        zebakWaveBloody: { id: gv("npc.toa_zebak_wave_bloody"), animations: animationsOf(WAVE_SEQS) },
        zebakWaterCroc: { id: gv("npc.toa_zebak_watercroc"), animations: animationsOf(WATER_CROC_SEQS) },
        zebakBloodCloud: { id: gv("npc.toa_zebak_blood_cloud"), animations: animationsOf(BLOOD_CLOUD_SEQS) },
        zebakBloodCloudSmall: { id: gv("npc.toa_zebak_blood_cloud_small"), animations: animationsOf(BLOOD_CLOUD_SEQS) },
        ...Object.fromEntries(WARDEN_NPCS.map((name) => [name.slice(4), { id: gv(name), animations: animationsOf(WARDEN_SEQS) }])),
        ...Object.fromEntries(OBELISK_NPCS.map((name) => [name.slice(4), { id: gv(name), animations: animationsOf(OBELISK_SEQS) }])),
        wardensEnergy: { id: gv("npc.toa_wardens_energy"), animations: animationsOf(WARDENS_ENERGY_SEQS) },
        wardenCoreElidinis: { id: gv("npc.toa_warden_elidinis_core"), animations: animationsOf(CORE_SEQS) },
        wardenCoreTumeken: { id: gv("npc.toa_warden_tumeken_core"), animations: animationsOf(CORE_SEQS) },
        osmumtenWardens: { id: gv("npc.toa_osmumten_wardens_vis"), animations: animationsOf(OSMUMTEN_SEQS) },
        siphonBlue: { id: gv("npc.wardens_p3_orb_blue"), animations: animationsOf(SIPHON_SEQS) },
        siphonRed: { id: gv("npc.wardens_p3_orb_red"), animations: animationsOf(SIPHON_SEQS) },
        amascutP3: { id: gv("npc.toa_amascut_p3"), animations: animationsOf(AMASCUT_SEQS) },
        amascutP3Enrage: { id: gv("npc.toa_amascut_p3_enrage"), animations: animationsOf(AMASCUT_SEQS) },
        phantomZebak: { id: gv("npc.toa_wardens_zebak"), animations: animationsOf(PHANTOM_SEQS.zebak) },
        phantomBaba: { id: gv("npc.toa_wardens_baba"), animations: animationsOf(PHANTOM_SEQS.baba) },
        phantomKephri: { id: gv("npc.toa_wardens_kephri"), animations: animationsOf(PHANTOM_SEQS.kephri) },
        phantomAkkha: { id: gv("npc.toa_wardens_akkha"), animations: animationsOf(PHANTOM_SEQS.akkha) },
        hetSeal: { id: gv("npc.toa_het_goal") },
        hetSealWeak: { id: gv("npc.toa_het_goal_vulnerable") },
        hetOrb: { id: gv("npc.toa_het_orb"), animations: animationsOf(HET_ORB_SEQS) },
    },
    locs: {
        olmHead: { id: gv("loc.olm_head"), animations: animationsOf(OLM_HEAD_SEQS) },
        olmLeft: { id: gv("loc.olm_hand_left"), animations: animationsOf(OLM_LEFT_SEQS) },
        olmRight: { id: gv("loc.olm_hand_right"), animations: animationsOf(OLM_RIGHT_SEQS) },
        olmAcidPool: { id: gv("loc.olm_acid_pool") },
        olmCrystalBomb: { id: gv("loc.olm_crystal_bomb") },
        olmCrystalSmall: { id: gv("loc.olm_crystal_attack_small") },
        olmCrystalLarge: { id: gv("loc.olm_crystal_attack_large") },
        vasaCrystalOn: { id: gv("loc.raids_vasanistirio_crystal_on") },
        vasaCrystalOff: { id: gv("loc.raids_vasanistirio_crystal_off") },
        vasaFire: { id: gv("loc.raids_vasanistirio_fire") },
        vespulaHerb: { id: gv("loc.raids_vespula_herb") },
        vespulaHerbEmpty: { id: gv("loc.raids_vespula_herb_empty") },
        brazierUnlit: { id: gv("loc.raids_icedemon_brazier_unlit") },
        brazierLit: { id: gv("loc.raids_icedemon_brazier_lit") },
        sapling: { id: gv("loc.raids_woodsource_roots") },
        saplingDepleted: { id: gv("loc.raids_woodsource_roots_depleted") },
        meatTree: { id: gv("loc.raids_meat_tree_empty") },
        meatTreeFelled: { id: gv("loc.raids_meat_tree_full") },
        tightropeBarrier: { id: gv("loc.raids_tightrope_barrier"), animations: animationsOf(BARRIER_SEQS) },
        crystalBlack: { id: gv("loc.raids_lasercrabs_smallcrystal_black") },
        crystalCyan: { id: gv("loc.raids_lasercrabs_smallcrystal_cyan") },
        crystalMagenta: { id: gv("loc.raids_lasercrabs_smallcrystal_magenta") },
        crystalYellow: { id: gv("loc.raids_lasercrabs_smallcrystal_yellow") },
        crystalWhite: { id: gv("loc.raids_lasercrabs_smallcrystal_white") },
        crabHammer: { id: gv("loc.raids_lasercrabs_hammer") },
        chestClosed: { id: gv("loc.raids_thievingchest_closed") },
        chestOpen: { id: gv("loc.raids_thievingchest_open") },
        troughEmpty: { id: gv("loc.raids_thievingchest_foodtrough_empty") },
        troughFull: { id: gv("loc.raids_thievingchest_foodtrough_full") },
        creatureKeeper: { id: gv("loc.raids_thievingchest_creaturekeeper") },
        keystone: { id: gv("loc.raids_tightrope_keystone_loc") },
        ...Object.fromEntries(Object.values(AKKHA_GLOWS).map((name) => [name.slice(4), { id: gv(name), animations: animationsOf(GLOW_SEQS) }])),
        ...Object.fromEntries(Object.values(AKKHA_PILLARS).flat().map((name) => [name.slice(4), { id: gv(name) }])),
        ...Object.fromEntries(SCABARAS_LOCS.map((name) => [name.slice(4), { id: gv(name) }])),
        ...Object.fromEntries(SCABARAS_GLOWS.map((name) => [name.slice(4), { id: gv(name), animations: animationsOf(["seq.toa_tile_glow_idle"]) }])),
        scabarasBarrier: { id: gv("loc.toa_scabaras_barrier"), animations: animationsOf(["seq.gateway_tomb01_barrier01_idle01"]) },
        kephriDung: { id: gv("loc.kephri_dung") },
        ...Object.fromEntries(APMEKEN_LOCS.map((name) => [name.slice(4), { id: gv(name) }])),
        ...Object.fromEntries(BABA_LOCS.map((name) => [name.slice(4), { id: gv(name) }])),
        ...Object.fromEntries(CRONDIS_LOCS.map((name) => [name.slice(4), { id: gv(name) }])),
        crondisRowTrap: { id: gv("loc.toa_crondis_row_trap"), animations: animationsOf(["seq.crondis_spear_trap_activate"]) },
        crondisRowTrapFire: { id: gv("loc.toa_crondis_row_trap_fire"), animations: animationsOf(["seq.crondis_spear_trap_spear02"]) },
        ...Object.fromEntries(HET_LOCS.map((name) => [name.slice(4), { id: gv(name) }])),
        ...Object.fromEntries(ZEBAK_LOCS.map((name) => [name.slice(4), { id: gv(name) }])),
        ...Object.fromEntries(PYRAMID_LOCS.map((name) => [name.slice(4), { id: gv(name), animations: animationsOf(PYRAMID_SEQS) }])),
        ...Object.fromEntries([...CHARGE_PLATFORMS, ...BROKEN_TILES].map((name) => [name.slice(4), { id: gv(name) }])),
        wardensCrystal: { id: gv("loc.toa_teleport_crystal_continue_wardens") },
    },
    models: {
        waterContainer: { id: WATER_CONTAINER_MODEL },
    },
    items: {
        dragonPickaxe: { id: gv("obj.dragon_pickaxe") },
    },
    playerAnimations: Object.fromEntries([...PLAYER_SEQS, ...Object.values(GEAR_SEQS)].map((name) => [name.slice("seq.".length), { id: gv(name) }])),
    spotAnims: Object.fromEntries([...OLM_SPOTANIMS, ...ROOM_SPOTANIMS, ...TOA_SPOTANIMS, ...HET_SPOTANIMS, ...SCABARAS_SPOTANIMS, ...KEPHRI_SPOTANIMS, ...APMEKEN_SPOTANIMS, ...BABA_SPOTANIMS, ...CRONDIS_SPOTANIMS, ...ZEBAK_SPOTANIMS, ...WARDENS_SPOTANIMS].map((name) => [name.slice("spotanim.".length), { id: gv(name) }])),
} as const satisfies CacheAssets;
