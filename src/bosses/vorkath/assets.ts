import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** Vorkath's sequences; a MonsterMob's pose index is 2 + position in this list. */
export const VORKATH_SEQS = [
    "seq.ds2_vorkath_sleeping",
    "seq.ds2_vorkath_idle",
    "seq.ds2_vorkath_walk",
    "seq.ds2_vorkath_spawn",
    "seq.ds2_vorkath_death",
    "seq.ds2_vorkath_attack_melee",
    "seq.ds2_vorkath_ranged",
    "seq.ds2_vorkath_ranged_up",
    "seq.ds2_vorkath_acid",
] as const satisfies readonly Gameval[];

export const SPAWN_SEQS = [
    "seq.ds2_spawn_ready",
    "seq.ds2_spawn_walk",
    "seq.ds2_spawn_egg",
    "seq.ds2_spawn_attack",
    "seq.ds2_spawn_death",
    "seq.ds2_spawn_defend",
] as const satisfies readonly Gameval[];

export const VORKATH_SPOTANIMS = [
    "spotanim.vorkath_ranged_travel",
    "spotanim.vorkath_ranged_impact",
    "spotanim.vorkath_magic_travel",
    "spotanim.vorkath_magic_impact",
    "spotanim.vorkath_area_travel",
    "spotanim.vorkath_area_small_travel",
    "spotanim.vorkath_acid_travel",
    "spotanim.vorkath_spawn_travel",
    "spotanim.dragon_ranged_fire_attack",
    "spotanim.dragon_ranged_venom_attack",
    "spotanim.dragon_ranged_corrupting_attack",
    "spotanim.dragon_ranged_ice_attack",
    "spotanim.dragon_venom_impact",
    "spotanim.dragon_corrupting_impact",
    "spotanim.crumbleundead_casting",
    "spotanim.crumbleundead_travel",
    "spotanim.crumbleundead_impact",
    "spotanim.crossbowbolt_travel",
    "spotanim.xbows_blood_sacrifice_spot_anim",
    "spotanim.xbows_diamond_tips_spotanim",
    "spotanim.sp_attack_arrow_travel_faerdhinen",
    "spotanim.ii_dragon_dart_projanim",
] as const satisfies readonly Gameval[];

export const VORKATH_PLAYER_SEQS = [
    "seq.xbows_human_fire_and_reload",
    "seq.human_castcrumbleundead",
    "seq.human_castcrumbleundead_staff",
    "seq.human_dhunter_lance_attack",
] as const satisfies readonly Gameval[];

/** Worn items the engine has no model for: drawn on the player from the cache. */
export const VORKATH_ITEMS = [
    "obj.dragonhunter_xbow",
    "obj.dragonhunter_lance",
    "obj.dragonfire_ward",
    "obj.nzone_salve_amulet_e",
    "obj.slayer_staff",
    "obj.dragon_bolts_enchanted_ruby",
    "obj.dragon_bolts_enchanted_diamond",
    "obj.antidragonbreathshield",
    "obj.tzhaar_cape_fire",
    "obj.dragon_boots",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));
const keyOf = (name: string) => name.slice(name.indexOf(".") + 1);

export const ASSETS = {
    rooms: { vorkath: ROOMS.vorkath },
    npcs: {
        vorkath: { id: gv("npc.vorkath"), animations: animationsOf(VORKATH_SEQS) },
        vorkathSpawn: { id: gv("npc.vorkath_spawn"), animations: animationsOf(SPAWN_SEQS) },
    },
    locs: {
        vorkathAcid: { id: gv("loc.vorkath_acid") },
    },
    items: Object.fromEntries(VORKATH_ITEMS.map((name) => [keyOf(name), { id: gv(name) }])),
    playerAnimations: Object.fromEntries(VORKATH_PLAYER_SEQS.map((name) => [keyOf(name), { id: gv(name) }])),
    spotAnims: Object.fromEntries(VORKATH_SPOTANIMS.map((name) => [keyOf(name), { id: gv(name) }])),
} as const satisfies CacheAssets;
