import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** The head's sequences, shared by its normal, shielded and knocked-out npcs; a MonsterMob's pose is 2 + position. */
export const HEAD_SEQS = [
    "seq.huey_idle",
    "seq.huey_attack_melee",
    "seq.huey_attack_range",
    "seq.huey_attack_magic",
    "seq.huey_shield_idle",
    "seq.huey_shield_attack_melee",
    "seq.huey_shield_attack_range",
    "seq.huey_shield_attack_magic",
    "seq.huey_shield_activation",
    "seq.huey_screech",
    "seq.huey_knockout",
    "seq.huey_knockout_idle",
    "seq.huey_awaken",
] as const satisfies readonly Gameval[];

export const TAIL_SEQS = [
    "seq.npc_huey_tail_idle_01",
    "seq.npc_huey_tail_appear_01",
    "seq.npc_huey_tail_disappear_01",
    "seq.npc_huey_tail_break_01",
] as const satisfies readonly Gameval[];

/** Extra poses of the body caves (pose 0 is the loc's own idle): spawn, death, then the broken idle. */
export const CAVE_SEQS = ["seq.huey_body_spawn", "seq.huey_body_death", "seq.huey_body_death_idle"] as const satisfies readonly Gameval[];
export const DIAG_CAVE_SEQS = ["seq.huey_body_spawn_diag", "seq.huey_body_death_diag", "seq.huey_body_death_diag_idle"] as const satisfies readonly Gameval[];
/** Extra poses of the barrier (pose 0 its idle): flinching as a body part breaks, then sliding away. */
export const BARRIER_SEQS = ["seq.huey_p2_barrier_damage_01", "seq.huey_p2_barrier_transition_start", "seq.huey_p2_barrier_transition_end"] as const satisfies readonly Gameval[];

export const HUEY_SPOTANIMS = [
    "spotanim.vfx_huey_attack_melee_spotanim_01",
    "spotanim.vfx_huey_attack_melee_projanim_01",
    "spotanim.vfx_huey_attack_melee_impactanim_01",
    "spotanim.vfx_huey_attack_ranged_spotanim_01",
    "spotanim.vfx_huey_attack_ranged_projanim_01",
    "spotanim.vfx_huey_attack_ranged_impactanim_01",
    "spotanim.vfx_huey_attack_magic_spotanim_01",
    "spotanim.vfx_huey_attack_magic_projanim_01",
    "spotanim.vfx_huey_attack_magic_impactanim_01",
    "spotanim.vfx_huey_tail_slam_shockwave_south",
    "spotanim.vfx_huey_tail_slam_shockwave_west",
    "spotanim.vfx_huey_tail_slam_shockwave_north",
    "spotanim.vfx_huey_tail_slam_shockwave_east",
    "spotanim.vfx_huey_tail_slam_shockwave_southeast",
    "spotanim.vfx_huey_tail_slam_shockwave_southwest",
    "spotanim.vfx_huey_tail_slam_shockwave_northwest",
    "spotanim.vfx_huey_tail_slam_shockwave_northeast",
    "spotanim.vfx_huey_tail_slam_shockwave_impact_south",
    "spotanim.vfx_huey_tail_slam_shockwave_impact_west",
    "spotanim.vfx_huey_tail_slam_shockwave_impact_north",
    "spotanim.vfx_huey_tail_slam_shockwave_impact_east",
    "spotanim.vfx_huey_tail_slam_shockwave_impact_southeast",
    "spotanim.vfx_huey_tail_slam_shockwave_impact_southwest",
    "spotanim.vfx_huey_tail_slam_shockwave_impact_northwest",
    "spotanim.vfx_huey_tail_slam_shockwave_impact_northeast",
    "spotanim.vfx_hueycoatl_prayer_02",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));
const keyOf = (name: string) => name.slice(name.indexOf(".") + 1);

/**
 * A head npc's poses: every HEAD_SEQS slot, but the ones that npc never plays repeat its first seq, which the
 * bundle stores once. Baking all thirteen into each of the three heads made each file ~32 MiB.
 */
const headAnimations = (plays: readonly Gameval[]) => animationsOf(HEAD_SEQS.map((name) => (plays.includes(name) ? name : plays[0])));
export const HEAD_PLAYS = ["seq.huey_idle", "seq.huey_attack_melee", "seq.huey_attack_range", "seq.huey_attack_magic", "seq.huey_screech", "seq.huey_knockout", "seq.huey_awaken"] as const satisfies readonly Gameval[];
export const SHIELDED_HEAD_PLAYS = [
    "seq.huey_shield_idle",
    "seq.huey_shield_attack_melee",
    "seq.huey_shield_attack_range",
    "seq.huey_shield_attack_magic",
    "seq.huey_shield_activation",
    "seq.huey_screech",
] as const satisfies readonly Gameval[];
export const DEFEATED_HEAD_PLAYS = ["seq.huey_knockout_idle", "seq.huey_knockout"] as const satisfies readonly Gameval[];

/** Map locs the sim draws itself so they can animate: the five body caves and the barrier. */
export const DRAWN_LOCS = ["loc.df_cave_snow01_entrance03_huey", "loc.df_cave_snow01_entrance03_diag_huey", "loc.huey_p2_barrier"] as const satisfies readonly Gameval[];

export const ASSETS = {
    rooms: { hueycoatl: { ...ROOMS.hueycoatl, swaps: Object.fromEntries(DRAWN_LOCS.map((name) => [gv(name), -1])) } },
    npcs: {
        hueyHead: { id: gv("npc.huey_head"), animations: headAnimations(HEAD_PLAYS) },
        hueyHeadShielded: { id: gv("npc.huey_head_invulnerable"), animations: headAnimations(SHIELDED_HEAD_PLAYS) },
        hueyHeadDefeated: { id: gv("npc.huey_head_defeated"), animations: headAnimations(DEFEATED_HEAD_PLAYS) },
        hueyTail: { id: gv("npc.huey_tail"), animations: animationsOf(TAIL_SEQS) },
        hueyTailBroken: { id: gv("npc.huey_tail_broken"), animations: animationsOf(TAIL_SEQS) },
        hueyBody: { id: gv("npc.huey_body_part") },
        hueyRubble: { id: gv("npc.huey_body_part_broken") },
    },
    locs: {
        hueyCave: { id: gv("loc.df_cave_snow01_entrance03_huey"), animations: animationsOf(CAVE_SEQS) },
        hueyCaveDiag: { id: gv("loc.df_cave_snow01_entrance03_diag_huey"), animations: animationsOf(DIAG_CAVE_SEQS) },
        hueyBarrier: { id: gv("loc.huey_p2_barrier"), animations: animationsOf(BARRIER_SEQS) },
        hueyBarrierRetracted: { id: gv("loc.huey_p2_barrier_retracted") },
        hueySymbol: { id: gv("loc.huey_attack_tiles_loc") },
    },
    spotAnims: Object.fromEntries(HUEY_SPOTANIMS.map((name) => [keyOf(name), { id: gv(name) }])),
} as const satisfies CacheAssets;
