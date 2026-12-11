import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";
import { DAWN_LIGHTNING, DUSK_LIGHTNING } from "./spots";

/** Dusk's first three forms (one model, gargboss_dusk_*): a MonsterMob's pose index is 2 + position in this list. */
export const DUSK_SEQS = [
    "seq.gg_dusk_idle_defensive",
    "seq.gg_dusk_walk_defensive",
    "seq.gg_dusk_idle",
    "seq.gg_dusk_walk",
    "seq.gg_dusk_spawn",
    "seq.gg_dusk_spawn_jump",
    "seq.gg_dusk_attack_slash_defensive",
    "seq.gg_dusk_attack_slash",
    "seq.gg_dusk_attack_sweep",
    "seq.gg_dusk_attack_forcefield",
    "seq.gg_dusk_fly_transition",
    "seq.gg_dusk_attack_special",
    "seq.gg_dusk_defend",
] as const satisfies readonly Gameval[];

/** Dusk's last form (gargboss_dusk_phase4, 6x6). */
export const ENRAGED_SEQS = [
    "seq.gg_dusk_enrage_idle",
    "seq.gg_dusk_enrage_walk",
    "seq.gg_dusk_enrage_spawn",
    "seq.gg_dusk_enrage_attack_slash",
    "seq.gg_dusk_enrage_attack_ranged",
    "seq.gg_dusk_enrage_attack_special",
    "seq.gg_dusk_death_smash",
] as const satisfies readonly Gameval[];

export const DAWN_SEQS = [
    "seq.gg_dawn_fly",
    "seq.gg_dawn_spawn",
    "seq.gg_dawn_spawn_fly",
    "seq.gg_dawn_attack_slash",
    "seq.gg_dawn_attack_ranged",
    "seq.gg_dawn_attack_stun",
    "seq.gg_dawn_attack_special",
    "seq.gg_dawn_fly_up",
    "seq.gg_dawn_fly_down",
    "seq.gg_dawn_defend",
    "seq.gg_dawn_death_smash",
] as const satisfies readonly Gameval[];

/** The Cloister Bell's swing (pose 1; pose 0 is the bell standing still). */
export const BELL_SEQS = ["seq.gg_bell_swinging"] as const satisfies readonly Gameval[];

export const GUARDIAN_SPOTANIMS = [
    ...DUSK_LIGHTNING,
    ...DAWN_LIGHTNING,
    "spotanim.gg_dawn_lightning_death",
    "spotanim.gg_dusk_lightning_dawn_death",
    "spotanim.gg_dusk_lightning_enraged",
    "spotanim.gargboss_exploding_projectile",
    "spotanim.gargboss_healing_sphere_small",
    "spotanim.gargboss_healing_sphere_small_impact",
    "spotanim.gargboss_healing_sphere_med_impact",
    "spotanim.gargboss_healing_sphere_large",
    "spotanim.gargboss_healing_sphere_large_impact",
    "spotanim.gargboss_standard_ranged_projectile",
    "spotanim.gargboss_stun_ranged_projectile",
    "spotanim.gargboss_debris_shadow_60",
    "spotanim.gargboss_debris_shadow_90",
    "spotanim.gargboss_debris_shadow_120",
    "spotanim.gargboss_debris_shadow_150",
    "spotanim.gargboss_debris_shadow_180",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));
const keyOf = (name: string) => name.slice(name.indexOf(".") + 1);

export const ASSETS = {
    rooms: { grotesqueGuardians: ROOMS.grotesqueGuardians },
    npcs: {
        ggDusk: { id: gv("npc.gargboss_dusk_phase1_defensive"), animations: animationsOf(DUSK_SEQS) },
        ggDuskAwake: { id: gv("npc.gargboss_dusk_phase2_attacking"), animations: animationsOf(DUSK_SEQS) },
        ggDuskEnraged: { id: gv("npc.gargboss_dusk_phase4"), animations: animationsOf(ENRAGED_SEQS) },
        ggDuskDead: { id: gv("npc.gargboss_dusk_death") },
        ggDawn: { id: gv("npc.gargboss_dawn_phase1"), animations: animationsOf(DAWN_SEQS) },
    },
    locs: {
        ggBell: { id: gv("loc.slayer_roof_bell_quickstart"), animations: animationsOf(BELL_SEQS) },
        ggDuskStatue: { id: gv("loc.guardian_dusk_statue_visible") },
        ggDawnStatue: { id: gv("loc.guardian_dawn_statue_visible") },
        ggSphereSmall: { id: gv("loc.gargboss_healsphere_small") },
        ggSphereMed: { id: gv("loc.gargboss_healsphere_med") },
        ggSphereLarge: { id: gv("loc.gargboss_healsphere_large") },
    },
    spotAnims: Object.fromEntries(GUARDIAN_SPOTANIMS.map((name) => [keyOf(name), { id: gv(name) }])),
} as const satisfies CacheAssets;
