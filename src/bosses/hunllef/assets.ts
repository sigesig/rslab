import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** The Hunllef's sequences, shared by its fighting and dying npcs; pose index = 2 + position. */
export const HUNLLEF_SEQS = [
    "seq.hunllef_attack_ranged",
    "seq.hunllef_attack_melee",
    "seq.hunllef_attack_special",
    "seq.hunllef_attack_transition_magic",
    "seq.hunllef_attack_transition_ranged",
    "seq.hunllef_death_part_a",
    "seq.hunllef_death_part_b",
    "seq.hunllef_spawn",
    "seq.hunllef_ready",
    "seq.hunllef_walk",
] as const satisfies readonly Gameval[];

/** One npc per mode for the fight (its three protect forms differ only in the head icon) and one for its death. */
export const HUNLLEF_NPCS = [
    "npc.crystal_hunllef_melee",
    "npc.crystal_hunllef_death",
    "npc.crystal_hunllef_melee_hm",
    "npc.crystal_hunllef_death_hm",
] as const satisfies readonly Gameval[];

export const TORNADO_NPCS = ["npc.crystal_hunllef_crystals", "npc.crystal_hunllef_crystals_hm"] as const satisfies readonly Gameval[];
export const TORNADO_SEQS = ["seq.hunllef_tornado_proj"] as const satisfies readonly Gameval[];

/** The arena floor: plain, warning (lit) and burning tiles, normal then Corrupted. */
export const FLOOR_LOCS = {
    normal: ["loc.prif_gauntlet_floor_tile_01", "loc.prif_gauntlet_floor_tile_01_warning", "loc.prif_gauntlet_floor_tile_01_hit"],
    corrupted: ["loc.prif_gauntlet_floor_tile_01_hm", "loc.prif_gauntlet_floor_tile_01_warning_hm", "loc.prif_gauntlet_floor_tile_01_hit_hm"],
} as const satisfies Record<string, readonly Gameval[]>;

export const HUNLLEF_SPOTANIMS = [
    "spotanim.crystal_hunllef_range_travel",
    "spotanim.crystal_hunllef_range_travel_hm",
    "spotanim.crystal_hunllef_magic_travel",
    "spotanim.crystal_hunllef_magic_travel_hm",
    "spotanim.crystal_hunllef_magic_impact",
    "spotanim.crystal_hunllef_magic_impact_hm",
    "spotanim.crystal_hunllef_prayer_travel",
    "spotanim.crystal_hunllef_prayer_travel_hm",
    "spotanim.crystal_hunllef_prayer_impact",
    "spotanim.crystal_hunllef_prayer_impact_hm",
    "spotanim.crystal_hunllef_crystals_hit",
    "spotanim.crystal_hunllef_crystals_hit_hm",
    "spotanim.crystal_staff_casting",
    "spotanim.crystal_staff_projectile",
    "spotanim.crystal_staff_impact",
    "spotanim.crystal_staff_casting_hm",
    "spotanim.crystal_staff_projectile_hm",
    "spotanim.crystal_staff_impact_hm",
    "spotanim.sp_attack_glow_arrow_travel",
    "spotanim.sp_attack_glow_arrow_launch",
] as const satisfies readonly Gameval[];

/** Crystal weapons and armour, worn models included; normal then Corrupted tier by tier. */
export const GAUNTLET_GEAR = [
    "obj.gauntlet_melee_t1",
    "obj.gauntlet_melee_t2",
    "obj.gauntlet_melee_t3",
    "obj.gauntlet_magic_t1",
    "obj.gauntlet_magic_t2",
    "obj.gauntlet_magic_t3",
    "obj.gauntlet_ranged_t1",
    "obj.gauntlet_ranged_t2",
    "obj.gauntlet_ranged_t3",
    "obj.gauntlet_helmet_t1",
    "obj.gauntlet_helmet_t2",
    "obj.gauntlet_helmet_t3",
    "obj.gauntlet_chestplate_t1",
    "obj.gauntlet_chestplate_t2",
    "obj.gauntlet_chestplate_t3",
    "obj.gauntlet_platelegs_t1",
    "obj.gauntlet_platelegs_t2",
    "obj.gauntlet_platelegs_t3",
    "obj.gauntlet_melee_t1_hm",
    "obj.gauntlet_melee_t2_hm",
    "obj.gauntlet_melee_t3_hm",
    "obj.gauntlet_magic_t1_hm",
    "obj.gauntlet_magic_t2_hm",
    "obj.gauntlet_magic_t3_hm",
    "obj.gauntlet_ranged_t1_hm",
    "obj.gauntlet_ranged_t2_hm",
    "obj.gauntlet_ranged_t3_hm",
    "obj.gauntlet_helmet_t1_hm",
    "obj.gauntlet_helmet_t2_hm",
    "obj.gauntlet_helmet_t3_hm",
    "obj.gauntlet_chestplate_t1_hm",
    "obj.gauntlet_chestplate_t2_hm",
    "obj.gauntlet_chestplate_t3_hm",
    "obj.gauntlet_platelegs_t1_hm",
    "obj.gauntlet_platelegs_t2_hm",
    "obj.gauntlet_platelegs_t3_hm",
] as const satisfies readonly Gameval[];

/** Player poses for the halberd and staff (both stand and walk alike), their swings and cast (server item params). */
export const GAUNTLET_PLAYER_SEQS = [
    "seq.human_staffready",
    "seq.human_halberdwalk_f",
    "seq.human_halberdrunning",
    "seq.human_spear_spike",
    "seq.human_scythe_sweep",
    "seq.human_castwave_staff",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));
const key = (name: string) => name.slice(name.indexOf(".") + 1);

export const ASSETS = {
    rooms: {
        hunllef: { ...ROOMS.hunllef, swaps: { [gv(FLOOR_LOCS.normal[0])]: -1 } },
        hunllefCorrupted: { ...ROOMS.hunllefCorrupted, swaps: { [gv(FLOOR_LOCS.corrupted[0])]: -1 } },
    },
    npcs: {
        ...Object.fromEntries(HUNLLEF_NPCS.map((name) => [key(name), { id: gv(name), animations: animationsOf(HUNLLEF_SEQS) }])),
        ...Object.fromEntries(TORNADO_NPCS.map((name) => [key(name), { id: gv(name), animations: animationsOf(TORNADO_SEQS) }])),
    },
    locs: Object.fromEntries([...FLOOR_LOCS.normal, ...FLOOR_LOCS.corrupted].map((name) => [key(name), { id: gv(name) }])),
    spotAnims: Object.fromEntries(HUNLLEF_SPOTANIMS.map((name) => [key(name), { id: gv(name) }])),
    items: Object.fromEntries(GAUNTLET_GEAR.map((name) => [key(name), { id: gv(name) }])),
    playerAnimations: Object.fromEntries(GAUNTLET_PLAYER_SEQS.map((name) => [key(name), { id: gv(name) }])),
} as const satisfies CacheAssets;
