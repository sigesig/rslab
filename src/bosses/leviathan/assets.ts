import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { EXPLOSION_SPOTS, ORBS, SEQ, STAY_SPOTS } from "./leviathan";
import { ROOMS } from "./rooms";

/** The Leviathan's sequences; pose index = 2 + position (0 and 1 are the npc's own stand and walk). */
export const LEVIATHAN_SEQS = [
    SEQ.idle,
    SEQ.rise,
    ...SEQ.bite,
    SEQ.orbStart,
    SEQ.orbLoop,
    SEQ.orbSingle,
    SEQ.orbEnd,
    SEQ.stunIdle,
    SEQ.roar,
    SEQ.beamStart,
    SEQ.beamLoop,
    SEQ.beamEnd,
    SEQ.spitStart,
    SEQ.spitLoop,
    SEQ.explode,
    SEQ.death,
] as const satisfies readonly Gameval[];

export const PATHFINDER_SEQS = ["seq.npc_buff01_idle01", "seq.npc_buff01_spawn01", "seq.npc_buff01_despawn01"] as const satisfies readonly Gameval[];
export const TAIL_SEQS = ["seq.npc_leviathan_tail01_idle01", "seq.npc_leviathan_tail01_stun01", "seq.npc_leviathan_tail01_stunvariant01", "seq.npc_leviathan_tail01_stunvariant02", "seq.npc_leviathan_tail01_melee01", "seq.npc_leviathan_tail01_meleevariant01", "seq.npc_leviathan_tail01_meleevariant02"] as const satisfies readonly Gameval[];

export const LEVIATHAN_SPOTANIMS = [
    ...Object.values(ORBS).flatMap((o) => [o.projectile, o.launch, o.follow, o.impact]),
    ...STAY_SPOTS,
    ...EXPLOSION_SPOTS,
    "spotanim.spotanim_brain_01_falling_break_01",
    "spotanim.spotanim_brain_01_falling_break_02",
    "spotanim.projanim_brain_01",
    "spotanim.projanim_brain_01_impact_01",
    "spotanim.projanim_brain_01_impact_02",
    "spotanim.beam_360_attack_vfx_01",
    "spotanim.vfx_leviathan_360_ground",
    "spotanim.vfx_leviathan_360_lightning",
    "spotanim.dt2_leviathan_bomb01",
    "spotanim.gargboss_debris_shadow_90",
    "spotanim.spotanim_leviathan_explode",
    "spotanim.spotanim_leviathan_explode_02",
    "spotanim.shadow_barrage_impact_large",
    "spotanim.leviathan_tornado_spotanim",
    "spotanim.leviathan_buff_spawn",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));

/**
 * The rock a staying boulder leaves: the falling spotanims' own model. The rubble loc (loc.leviathan_rubble)
 * draws nothing from this cache revision, so the lasting rock is drawn with this model instead.
 */
export const RUBBLE_MODEL = 49264;

export const ASSETS = {
    rooms: { leviathan: ROOMS.leviathan },
    npcs: {
        leviathan: { id: gv("npc.leviathan"), animations: animationsOf(LEVIATHAN_SEQS) },
        leviathanPathfinder: { id: gv("npc.leviathan_buff_npc"), animations: animationsOf(PATHFINDER_SEQS) },
        leviathanTail1: { id: gv("npc.leviathan_tail_ring_1"), animations: animationsOf(TAIL_SEQS) },
        leviathanTail2: { id: gv("npc.leviathan_tail_ring_2"), animations: animationsOf(TAIL_SEQS) },
        leviathanTail3: { id: gv("npc.leviathan_tail_ring_3"), animations: animationsOf(TAIL_SEQS) },
        leviathanTornado: { id: gv("npc.leviathan_tornado"), animations: {} },
    },
    models: { leviathanRock: { id: RUBBLE_MODEL } },
    spotAnims: Object.fromEntries(LEVIATHAN_SPOTANIMS.map((name) => [name.slice("spotanim.".length), { id: gv(name) }])),
} as const satisfies CacheAssets;
