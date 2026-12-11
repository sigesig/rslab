import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** The Doom's sequences; a MonsterMob's pose index is 2 + position in this list. */
export const DOOM_SEQS = [
    "seq.dom_idle",
    "seq.dom_standard_range_attack",
    "seq.dom_rock_throw_attack",
    "seq.dom_melee_attack",
    "seq.dom_area_charge",
    "seq.dom_area_charge_loop",
    "seq.doom_area_slam",
    "seq.doom_area_slam_return_idle",
    "seq.dom_burrowed_emerge",
    "seq.dom_despawn",
    "seq.dom_beam_charge",
    "seq.dom_beam_charge_loop",
    "seq.dom_beam_cancel",
    "seq.dom_beam_fire",
    "seq.dom_burrow",
    "seq.dom_burrow_idle",
    "seq.dom_burrowed_movement",
    "seq.dom_burrowed_explosion",
] as const satisfies readonly Gameval[];

/**
 * The Doom's animations are skeletal and baked per vertex per frame, too much for one asset file under
 * Cloudflare's 25 MiB limit (1,410 frames). They are spread over its three npc ids, which share one model: every
 * npc lists all of DOOM_SEQS so pose indices line up, but the slots it never plays repeat its first sequence.
 */
export const DOOM_GROUPS = {
    "npc.dom_boss": [
        "seq.dom_idle",
        "seq.dom_standard_range_attack",
        "seq.dom_rock_throw_attack",
        "seq.dom_melee_attack",
        "seq.dom_area_charge",
        "seq.dom_area_charge_loop",
        "seq.doom_area_slam",
        "seq.doom_area_slam_return_idle",
        "seq.dom_burrowed_emerge",
        "seq.dom_despawn",
    ],
    "npc.dom_boss_shielded": ["seq.dom_idle", "seq.dom_beam_charge", "seq.dom_beam_charge_loop", "seq.dom_beam_cancel", "seq.dom_beam_fire"],
    "npc.dom_boss_burrowed": ["seq.dom_burrow_idle", "seq.dom_burrow", "seq.dom_burrowed_movement", "seq.dom_burrowed_explosion"],
} as const satisfies Record<string, readonly Gameval[]>;

export type DoomNpc = keyof typeof DOOM_GROUPS;

/** The npc bundle that holds [seq], or null for one none of them plays. */
export function doomNpcFor(seq: string): DoomNpc | null {
    for (const npc of Object.keys(DOOM_GROUPS) as DoomNpc[]) if ((DOOM_GROUPS[npc] as readonly string[]).includes(seq)) return npc;
    return null;
}

export const LARVA_SEQS = ["seq.npc_demonic_grub_walk", "seq.npc_demonic_grub_spawn", "seq.npc_demonic_grub_death"] as const satisfies readonly Gameval[];
export const NODE_SEQS = ["seq.area_node_idle", "seq.area_node_spawn", "seq.area_node_death", "seq.area_node_pop"] as const satisfies readonly Gameval[];
export const SHIELD_SEQS = ["seq.shield_idle", "seq.shield_spawn", "seq.shield_death"] as const satisfies readonly Gameval[];

export const LARVA_NPCS = [
    "npc.dom_demonic_energy",
    "npc.dom_demonic_energy_range",
    "npc.dom_demonic_energy_mage",
    "npc.dom_demonic_energy_melee",
    "npc.dom_demonic_energy_giant_range",
    "npc.dom_demonic_energy_giant_mage",
] as const satisfies readonly Gameval[];

export const DOOM_SPOTANIMS = [
    "spotanim.vfx_standard_projectile_melee",
    "spotanim.vfx_standard_projectile_magic",
    "spotanim.vfx_standard_projectile_range",
    "spotanim.vfx_leviathan_01_projectile_impact_magic_01",
    "spotanim.vfx_leviathan_01_projectile_impact_ranged_01",
    "spotanim.vfx_leviathan_01_projectile_impact_melee_01",
    "spotanim.vfx_rock_projectile_launch_range",
    "spotanim.vfx_rock_projectile_launch_magic",
    "spotanim.vfx_rock_projectile_split_range",
    "spotanim.vfx_rock_projectile_split_magic",
    "spotanim.vfx_rock_projectile_projectile01",
    "spotanim.vfx_rock_projectile_projectile02",
    "spotanim.vfx_rock_projectile_projectile03",
    "spotanim.vfx_rock_projectile_projectile04",
    "spotanim.vfx_rock_projectile_projectile05",
    "spotanim.vfx_rock_projectile_projectile06",
    "spotanim.vfx_rock_projectile_projectile07",
    "spotanim.vfx_rock_projectile_projectile08",
    "spotanim.vfx_rock_projectile_impact",
    "spotanim.gargboss_debris_shadow_90_small",
    "spotanim.gargboss_debris_shadow_90",
    "spotanim.vfx_beam_attack_head_01",
    "spotanim.vfx_beam_middle_segment_01",
    "spotanim.vfx_beam_end_segment_01",
    "spotanim.vfx_beam_impact_01",
    "spotanim.vfx_beam_charge_up_01",
    "spotanim.vfx_beam_charge_up_burrow_01",
    "spotanim.vfx_doom_area_slam",
    "spotanim.vfx_area_slam_01",
    "spotanim.vfx_area_slam_02",
    "spotanim.vfx_area_slam_03",
    "spotanim.vfx_dom_burrow",
    "spotanim.vfx_dom_burrowed_movement",
    "spotanim.vfx_dom_burrowed_emerge",
    "spotanim.vfx_dom_burrowed_explosion",
    "spotanim.vfx_dom_burrowed_explosion_aoe",
    "spotanim.vfx_dom_despawn",
    "spotanim.vfx_doom_boss_burrowed_telegraph_spawn",
    "spotanim.vfx_doom_boss_burrowed_movement_telegraph",
    "spotanim.vfx_doom_boss_blood_projectile",
    "spotanim.vfx_doom_boss_blood_splat_n",
    "spotanim.vfx_doom_boss_blood_splat_e",
    "spotanim.vfx_doom_boss_blood_splat_s",
    "spotanim.vfx_doom_boss_blood_splat_w",
    "spotanim.vfx_demonic_grub_spawn",
    "spotanim.vfx_demonic_grub_player_impact01",
    "spotanim.dt2_guardian_rock_fall",
    "spotanim.vfx_colossi_stab_dust_01",
    "spotanim.holy_water_travel",
    "spotanim.watersplash",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));
const groupAnimations = (plays: readonly Gameval[]) => animationsOf(DOOM_SEQS.map((name) => (plays.includes(name) ? name : plays[0])));
const keyOf = (name: string) => name.slice(name.indexOf(".") + 1);

/**
 * The arena is ringed by Jagex's 4-tile-tall black pillars (loc.ror_temple_tall_pillar) to blacken the void outside.
 * The sim's camera sits lower and further back than the client's, so near a wall those pillars stood between the
 * camera and the player and hid them: the ones within 8 tiles of the floor are left out of the scene. The ones
 * further out still black out the void.
 */
const PILLAR = gv("loc.ror_temple_tall_pillar");
const PILLAR_CLEARANCE = 8;
const FLOOR_BOX = { xMin: 19, xMax: 43, yMin: 25, yMax: 49 };

export function sceneLocation<L extends { id: number; position: { localX: number; localY: number } }>(regionId: number, location: L): L | null {
    if (regionId !== ROOMS.doom.id || location.id !== PILLAR) return location;
    const { localX: x, localY: y } = location.position;
    const dx = Math.max(FLOOR_BOX.xMin - x, x - FLOOR_BOX.xMax, 0);
    const dy = Math.max(FLOOR_BOX.yMin - y, y - FLOOR_BOX.yMax, 0);
    return Math.max(dx, dy) <= PILLAR_CLEARANCE ? null : location;
}

export const ASSETS = {
    rooms: { doom: ROOMS.doom },
    npcs: {
        doom: { id: gv("npc.dom_boss"), animations: groupAnimations(DOOM_GROUPS["npc.dom_boss"]) },
        doomShielded: { id: gv("npc.dom_boss_shielded"), animations: groupAnimations(DOOM_GROUPS["npc.dom_boss_shielded"]) },
        doomBurrowed: { id: gv("npc.dom_boss_burrowed"), animations: groupAnimations(DOOM_GROUPS["npc.dom_boss_burrowed"]) },
        ...Object.fromEntries(LARVA_NPCS.map((name) => [keyOf(name), { id: gv(name), animations: animationsOf(LARVA_SEQS) }])),
        domShockwavePathNode: { id: gv("npc.dom_shockwave_path_node"), animations: animationsOf(NODE_SEQS) },
        domShockwaveShield: { id: gv("npc.dom_shockwave_shield"), animations: animationsOf(SHIELD_SEQS) },
    },
    locs: {
        domRock: { id: gv("loc.dom_rock") },
        domAcidpool: { id: gv("loc.dom_acidpool") },
        domDescendHole: { id: gv("loc.dom_descend_hole") },
    },
    spotAnims: Object.fromEntries(DOOM_SPOTANIMS.map((name) => [keyOf(name), { id: gv(name) }])),
} as const satisfies CacheAssets;
