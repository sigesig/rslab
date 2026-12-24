import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** Yama's sequences (all skeletal); a MonsterMob's pose index is 2 + position in this list. */
export const YAMA_SEQS = [
    "seq.npc_yama01_idle01",
    "seq.npc_yama01_walk01",
    "seq.npc_yama01_magic01",
    "seq.npc_yama01_magic02",
    "seq.npc_yama01_melee01",
    "seq.npc_yama01_portal01",
    "seq.npc_yama01_stomp01",
    "seq.npc_yama_summon01",
    "seq.npc_yama01_despawn01",
] as const satisfies readonly Gameval[];

export const FLARE_SEQS = ["seq.npc_voidflare_idle", "seq.npc_voidflare_spawn", "seq.npc_voidflare_death", "seq.npc_voidflare_explode"] as const satisfies readonly Gameval[];

export const JUDGE_SEQS = ["seq.demon_update_ready", "seq.demon_update_walk", "seq.judgeofyama_attack", "seq.judgeofyama_death"] as const satisfies readonly Gameval[];

export const METEOR_SEQS = ["seq.vfx_yama_meteor_impact_03"] as const satisfies readonly Gameval[];

/** The player hopping the lava stones and falling out of the portal at the judge. */
export const YAMA_PLAYER_SEQS = ["seq.human_yama_shortjump01", "seq.human_yama_portal_fall_on_face"] as const satisfies readonly Gameval[];

/** The glyph floor locs: lit fire, lit shadow, spent fire, spent shadow, and off (the map's own). */
export const GLYPH_LOCS = {
    fire: "loc.floorkit_summoning03_full02",
    shadow: "loc.floorkit_summoning03_full01",
    fireSpent: "loc.floorkit_summoning03_full02_deactivate",
    shadowSpent: "loc.floorkit_summoning03_full01_deactivate",
    off: "loc.floorkit_summoning03_inactive",
} as const satisfies Record<string, Gameval>;

export const STONE_LOC: Gameval = "loc.yama_steppingstone";

export const YAMA_SPOTANIMS = [
    "spotanim.vfx_npc_yama_magic_fire_spotanim01",
    "spotanim.vfx_npc_yama_magic_shadow_spotanim01",
    "spotanim.vfx_player_yama_magic_fire_impact01",
    "spotanim.vfx_player_yama_magic_fire_impact_end",
    "spotanim.vfx_player_yama_magic_shadow_impact01",
    "spotanim.vfx_player_yama_magic_shadow_impact_end",
    "spotanim.vfx_yama_flaming_rock_spotanim_01",
    "spotanim.vfx_yama_flaming_rock_projectile_01",
    "spotanim.vfx_yama_flaming_rock_impact_01",
    "spotanim.vfx_player_yama_falling_rock_impact01",
    "spotanim.vfx_yama_shadow_spike_spotanim_01",
    "spotanim.vfx_yama_shadow_spike_projectile_01",
    "spotanim.vfx_yama_shadow_spike_impactanim_01",
    "spotanim.vfx_yama_shadow_root_spotanim_01",
    "spotanim.vfx_yama_shadow_root_projectile_01",
    "spotanim.vfx_yama_shadow_root_impact_01",
    "spotanim.vfx_yama_meteor_spotanim01",
    "spotanim.vfx_npc_yama_fire_skull_spotanim01",
    "spotanim.vfx_proj_yama_fire_skull_01",
    "spotanim.vfx_flaming_skull_fire_impact01",
    "spotanim.vfx_flaming_skull_shadow_impact01",
    "spotanim.vfx_shadow_wall_01",
    "spotanim.vfx_shadow_wall_02",
    "spotanim.vfx_shadow_wall_03",
    "spotanim.vfx_fire_wall_01",
    "spotanim.vfx_fire_wall_02",
    "spotanim.vfx_fire_wall_03",
    "spotanim.vfx_voidflare_explode_red",
    "spotanim.vfx_voidflare_explode_blue",
    "spotanim.vfx_voidflare_human_impact_red",
    "spotanim.vfx_voidflare_human_impact_blue",
    "spotanim.vfx_yama_fire_immunity",
    "spotanim.vfx_yama_shadow_immunity",
    "spotanim.vfx_yama_floor_portal_spotanim01",
    "spotanim.vfx_yama_combat_summon_spotanim01",
    "spotanim.vfx_yama_combat_despawn_spotanim01",
    "spotanim.firesurge_travel",
    "spotanim.firesurge_impact",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));
const keyOf = (name: string) => name.slice(name.indexOf(".") + 1);

/** Map locs the sim draws itself (stones to be clicked, glyphs that light up), taken out of the scene. */
const DRAWN_LOCS: readonly Gameval[] = [STONE_LOC, GLYPH_LOCS.off];

export const ASSETS = {
    rooms: { yama: { ...ROOMS.yama, swaps: Object.fromEntries(DRAWN_LOCS.map((name) => [gv(name), -1])) } },
    npcs: {
        yama: { id: gv("npc.yama"), animations: animationsOf(YAMA_SEQS) },
        yamaVoidflare: { id: gv("npc.yama_voidflare"), animations: animationsOf(FLARE_SEQS) },
        yamaJudge: { id: gv("npc.yama_judge_of_yama"), animations: animationsOf(JUDGE_SEQS) },
        yamaMeteor: { id: gv("npc.yama_meteor_npc"), animations: animationsOf(METEOR_SEQS) },
    },
    locs: Object.fromEntries(([...Object.values(GLYPH_LOCS), STONE_LOC] as Gameval[]).map((name) => [keyOf(name), { id: gv(name) }])),
    playerAnimations: Object.fromEntries(YAMA_PLAYER_SEQS.map((name) => [keyOf(name), { id: gv(name) }])),
    spotAnims: Object.fromEntries(YAMA_SPOTANIMS.map((name) => [keyOf(name), { id: gv(name) }])),
} as const satisfies CacheAssets;
