import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** The demon's sequences; pose index = 2 + position (0 and 1 are the npc's own stand and walk). */
export const DEMON_SEQS = [
    "seq.luc2_undead_demon_melee",
    "seq.luc2_undead_demon_firey_balls",
    "seq.luc2_undead_demon_spare_ribs",
    "seq.luc2_undead_demon_explosion_fire",
    "seq.luc2_undead_demon_defend",
    "seq.luc2_undead_demon_death",
    "seq.luc2_undead_demon_summon",
    "seq.luc2_undead_demon_ready",
    "seq.luc2_undead_demon_walk",
] as const satisfies readonly Gameval[];

export const DEMON_SPOTANIMS = [
    "spotanim.luc2_undead_demon_melee_spot",
    "spotanim.luc2_undead_demon_fireball_proj",
    "spotanim.luc2_undead_demon_fireball_impact",
    "spotanim.luc2_undead_demon_fireball_impact_spot",
    "spotanim.luc2_rib_bone_shard_projectile",
    "spotanim.luc2_rib_bone_shard_spotanim",
    "spotanim.luc2_undead_demon_explosion_fire_spot",
    "spotanim.luc2_undead_demon_fireball_large_proj",
    "spotanim.luc2_undead_demon_fireball_large_impact",
    "spotanim.luc2_undead_demon_shield_spot",
    "spotanim.luc2_undead_demon_shield_restore_spot",
    "spotanim.luc2_undead_demon_death_spot",
    "spotanim.wgs_undead_demon_summon_spotanim",
    "spotanim.luc2_undead_accuracy_debuff",
    "spotanim.entangle_impact",
    "spotanim.gargboss_debris_shadow_90",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));

/**
 * The demons' bodies with their back flames out (defenceless), one per variant: bare cache models (no npc wears them),
 * animated with the stand and walk first so pose indices match the npc's (2 + position in DEMON_SEQS).
 */
export const FLAMES_OUT_MODELS = { "npc.tormented_demon_1": 55475, "npc.tormented_demon_2": 55474 } as const;
const flamesOutPoses = Object.fromEntries(
    ["seq.luc2_undead_demon_ready", "seq.luc2_undead_demon_walk", ...DEMON_SEQS].map((name, i) => [`s${i}`, gv(name as Gameval)]),
);

export const ASSETS = {
    rooms: { tormented: ROOMS.tormented },
    npcs: {
        tormentedDemon: { id: gv("npc.tormented_demon_1"), animations: animationsOf(DEMON_SEQS) },
        tormentedDemon2: { id: gv("npc.tormented_demon_2"), animations: animationsOf(DEMON_SEQS) },
    },
    models: Object.fromEntries(Object.values(FLAMES_OUT_MODELS).map((id) => [`tormentedDemonOut${id}`, { id, animations: flamesOutPoses }])),
    spotAnims: Object.fromEntries(DEMON_SPOTANIMS.map((name) => [name.slice("spotanim.".length), { id: gv(name) }])),
} as const satisfies CacheAssets;
