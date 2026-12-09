import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";
import { BARRIER_MODEL, DRAWN_LOCS, FURNITURE, LIGHTS } from "./mazeLocs";
import { BASE_KIT_ASSETS } from "../../boss-kit/kits";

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

/** The prep phase's monsters, by kind: npc per mode and their sequences (server npcs.toml params, cache stand/walk). */
export const MONSTERS = {
    rat: { npcs: ["npc.crystal_rat", "npc.crystal_rat_hm"], seqs: ["seq.giant_rat_update_ready", "seq.giant_rat_update_walk", "seq.giant_rat_update_attack", "seq.giant_rat_update_death_fast"] },
    spider: { npcs: ["npc.crystal_spider", "npc.crystal_spider_hm"], seqs: ["seq.sote_gauntlet_spider_idle", "seq.sote_gauntlet_spider_walk", "seq.sote_gauntlet_spider_attack_melee", "seq.sote_gauntlet_spider_death"] },
    bat: { npcs: ["npc.crystal_bat", "npc.crystal_bat_hm"], seqs: ["seq.bat_rework_ready", "seq.bat_rework_flying", "seq.bat_rework_attack", "seq.bat_rework_death"] },
    unicorn: { npcs: ["npc.crystal_unicorn", "npc.crystal_unicorn_hm"], seqs: ["seq.unicorn_rework_ready", "seq.unicorn_rework_walk", "seq.unicorn_rework_attack", "seq.unicorn_rework_death"] },
    scorpion: { npcs: ["npc.crystal_scorpion", "npc.crystal_scorpion_hm"], seqs: ["seq.scorpion_update_ready", "seq.scorpion_update_walk", "seq.scorpion_update_attack_tail", "seq.scorpion_update_death"] },
    wolf: { npcs: ["npc.crystal_wolf", "npc.crystal_wolf_hm"], seqs: ["seq.dog_update_wolf_ready", "seq.dog_update_wolf_walk", "seq.dog_update_wolf_attack", "seq.dog_update_wolf_death_quick"] },
    bear: { npcs: ["npc.crystal_bear", "npc.crystal_bear_hm"], seqs: ["seq.bear_rework_ready", "seq.bear_rework_walk", "seq.bear_rework_attack", "seq.bear_rework_death"] },
    dragon: { npcs: ["npc.crystal_dragon", "npc.crystal_dragon_hm"], seqs: ["seq.dragon_ready", "seq.dragon_walk", "seq.dragon_firebreath_all_attack", "seq.dragon_death"] },
    dark_beast: { npcs: ["npc.crystal_dark_beast", "npc.crystal_dark_beast_hm"], seqs: ["seq.dark_beast_update_ready", "seq.dark_beast_update_walk", "seq.dark_beast_update_attack", "seq.dark_beast_update_death"] },
} as const satisfies Record<string, { npcs: readonly [Gameval, Gameval]; seqs: readonly [Gameval, Gameval, Gameval, Gameval] }>;

/** Resource nodes and their spent looks, normal then Corrupted (the server spawns them). */
export const NODE_LOCS = {
    normal: {
        deposit: ["loc.gauntlet_rock", "loc.gauntlet_rock_depleted"],
        phren: ["loc.gauntlet_tree", "loc.gauntlet_tree_depleted"],
        fishing: ["loc.gauntlet_pond", "loc.gauntlet_pond_depleted"],
        grym: ["loc.gauntlet_herb", "loc.gauntlet_herb_depleted"],
        linum: ["loc.gauntlet_fibre", "loc.gauntlet_fibre_depleted"],
    },
    corrupted: {
        deposit: ["loc.gauntlet_rock_hm", "loc.gauntlet_rock_depleted_hm"],
        phren: ["loc.gauntlet_tree_hm", "loc.gauntlet_tree_depleted_hm"],
        fishing: ["loc.gauntlet_pond_hm", "loc.gauntlet_pond_depleted_hm"],
        grym: ["loc.gauntlet_herb_hm", "loc.gauntlet_herb_depleted_hm"],
        linum: ["loc.gauntlet_fibre_hm", "loc.gauntlet_fibre_depleted_hm"],
    },
} as const satisfies Record<string, Record<string, readonly [Gameval, Gameval]>>;

/** Locs that idle-animate (pose 1): the pond, the bowl, the tool storage, the barriers and the water pump. */
export const LOC_IDLES: Partial<Record<Gameval, Gameval>> = {
    "loc.gauntlet_pond": "seq.gauntlet_fishing_spot_idle",
    "loc.gauntlet_pond_hm": "seq.gauntlet_fishing_spot_idle",
    "loc.gauntlet_singing_bowl": "seq.gauntlet_singing_bowl_idle",
    "loc.gauntlet_singing_bowl_hm": "seq.gauntlet_singing_bowl_idle",
    "loc.gauntlet_tools": "seq.gauntlet_tool_storage_idle",
    "loc.gauntlet_tools_hm": "seq.gauntlet_tool_storage_idle",
    "loc.gauntlet_blockade_enter": "seq.gauntlet_barrier_idle",
    "loc.gauntlet_blockade_enter_hm": "seq.gauntlet_barrier_idle",
    "loc.gauntlet_sink": "seq.gauntlet_tap_idle",
    "loc.gauntlet_sink_hm": "seq.gauntlet_tap_idle",
};

export const PREP_SPOTANIMS = [
    "spotanim.crystal_dragon_magic_travel",
    "spotanim.crystal_dragon_magic_travel_hm",
    "spotanim.crystal_dragon_magic_impact",
    "spotanim.crystal_dragon_magic_impact_hm",
    "spotanim.crystal_dark_beast_range_travel",
    "spotanim.crystal_dark_beast_range_travel_hm",
    "spotanim.teleport_casting",
] as const satisfies readonly Gameval[];

/** Gathering, cooking, mixing and teleporting, normal then Corrupted tools (server item skill_anim params). */
export const PREP_PLAYER_SEQS = [
    "seq.human_woodcutting_crystal_axe",
    "seq.human_woodcutting_gauntlet_axe_hm",
    "seq.human_mining_crystal_pickaxe",
    "seq.human_mining_gauntlet_pickaxe_hm",
    "seq.human_harpoon_crystal",
    "seq.human_harpoon_gauntlet_hm",
    "seq.picking_low",
    "seq.human_cooking",
    "seq.human_herbing_vial",
    "seq.human_herbing_grind",
    "seq.human_castteleport",
    "seq.human_blunt_pound",
    "seq.human_blunt_block",
] as const satisfies readonly Gameval[];

/** Every item made or found in the prep phase, for icons; the sceptre is also worn. */
export const PREP_ITEMS = [
    "obj.gauntlet_sceptre",
    "obj.gauntlet_axe",
    "obj.gauntlet_pickaxe",
    "obj.gauntlet_harpoon",
    "obj.gauntlet_pestle",
    "obj.gauntlet_teleport_crystal",
    "obj.gauntlet_escape_crystal",
    "obj.gauntlet_escape_crystal_hm",
    "obj.gauntlet_crystal_shard",
    "obj.gauntlet_crystal_shard_crushed",
    "obj.gauntlet_ore",
    "obj.gauntlet_bark",
    "obj.gauntlet_fibre",
    "obj.gauntlet_herb",
    "obj.gauntlet_generic_component",
    "obj.gauntlet_melee_component",
    "obj.gauntlet_ranged_component",
    "obj.gauntlet_magic_component",
    "obj.gauntlet_vial_empty",
    "obj.gauntlet_combo_food",
    "obj.gauntlet_sceptre_hm",
    "obj.gauntlet_axe_hm",
    "obj.gauntlet_pickaxe_hm",
    "obj.gauntlet_harpoon_hm",
    "obj.gauntlet_teleport_crystal_hm",
    "obj.gauntlet_crystal_shard_hm",
    "obj.gauntlet_crystal_shard_crushed_hm",
    "obj.gauntlet_ore_hm",
    "obj.gauntlet_bark_hm",
    "obj.gauntlet_fibre_hm",
    "obj.gauntlet_herb_hm",
    "obj.gauntlet_generic_component_hm",
    "obj.gauntlet_melee_component_hm",
    "obj.gauntlet_ranged_component_hm",
    "obj.gauntlet_magic_component_hm",
    "obj.gauntlet_vial_empty_hm",
    "obj.gauntlet_combo_food_hm",
    "obj.gauntlet_raw_food",
    "obj.gauntlet_burnt_food",
    "obj.gauntlet_food",
    "obj.gauntlet_vial_water",
    "obj.gauntlet_potion_unfinished",
    "obj.gauntlet_potion_1",
    "obj.gauntlet_potion_2",
    "obj.gauntlet_potion_3",
    "obj.gauntlet_potion_4",
] as const satisfies readonly Gameval[];

const prepLocs: Gameval[] = [
    ...(Object.keys(LIGHTS) as Gameval[]),
    ...(Object.values(LIGHTS) as Gameval[]),
    ...(Object.values(FURNITURE.normal) as Gameval[]).filter((name) => name !== FURNITURE.normal.barrier),
    ...(Object.values(FURNITURE.corrupted) as Gameval[]).filter((name) => name !== FURNITURE.corrupted.barrier),
    BARRIER_MODEL.normal,
    BARRIER_MODEL.corrupted,
    ...Object.values(NODE_LOCS.normal).flat(),
    ...Object.values(NODE_LOCS.corrupted).flat(),
];
const mazeSwaps = Object.fromEntries(DRAWN_LOCS.map((name) => [gv(name as Gameval), -1]));
const mazeRooms = Object.fromEntries(
    Object.entries(ROOMS)
        .filter(([name]) => name.startsWith("gauntlet_"))
        .map(([name, room]) => [name, { ...room, swaps: mazeSwaps }]),
);

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));
const key = (name: string) => name.slice(name.indexOf(".") + 1);

export const ASSETS = {
    kits: BASE_KIT_ASSETS,
    rooms: {
        hunllef: { ...ROOMS.hunllef, swaps: { [gv(FLOOR_LOCS.normal[0])]: -1 } },
        hunllefCorrupted: { ...ROOMS.hunllefCorrupted, swaps: { [gv(FLOOR_LOCS.corrupted[0])]: -1 } },
        ...mazeRooms,
    },
    npcs: {
        ...Object.fromEntries(HUNLLEF_NPCS.map((name) => [key(name), { id: gv(name), animations: animationsOf(HUNLLEF_SEQS) }])),
        ...Object.fromEntries(TORNADO_NPCS.map((name) => [key(name), { id: gv(name), animations: animationsOf(TORNADO_SEQS) }])),
        ...Object.fromEntries(Object.values(MONSTERS).flatMap(({ npcs, seqs }) => npcs.map((name) => [key(name), { id: gv(name), animations: animationsOf(seqs) }]))),
    },
    locs: Object.fromEntries(
        [...FLOOR_LOCS.normal, ...FLOOR_LOCS.corrupted, ...prepLocs].map((name) => {
            const idle = LOC_IDLES[name];
            return [key(name), idle ? { id: gv(name), animations: { idle: gv(idle) } } : { id: gv(name) }];
        }),
    ),
    spotAnims: Object.fromEntries([...HUNLLEF_SPOTANIMS, ...PREP_SPOTANIMS].map((name) => [key(name), { id: gv(name) }])),
    items: Object.fromEntries([...GAUNTLET_GEAR, "obj.gauntlet_sceptre", "obj.gauntlet_sceptre_hm"].map((name) => [key(name), { id: gv(name as Gameval) }])),
    playerAnimations: Object.fromEntries([...GAUNTLET_PLAYER_SEQS, ...PREP_PLAYER_SEQS].map((name) => [key(name), { id: gv(name) }])),
} as const satisfies CacheAssets;
