import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** Each monster's sequences; pose index = 2 + position. Tz-Kek's two sizes share the lava beast's, the healers the lizard cleric's. */
export const KIH_SEQS = ["seq.firebat_ready", "seq.firebat_walk", "seq.firebat_death", "seq.firebat_attack", "seq.firebat_defend"] as const satisfies readonly Gameval[];
export const KEK_SEQS = ["seq.lavabeast_ready", "seq.lavabeast_walk", "seq.lavabeast_death", "seq.lavabeast_attack", "seq.lavabeast_defend"] as const satisfies readonly Gameval[];
export const XIL_SEQS = [
    "seq.magmaquris_ready",
    "seq.magmaquris_walk",
    "seq.magmaquris_death",
    "seq.magmaquris_punch",
    "seq.magmaquris_spine_attack",
    "seq.magmaquris_defend",
] as const satisfies readonly Gameval[];
export const MEJKOT_SEQS = [
    "seq.lizard_cleric_ready",
    "seq.lizard_cleric_walk",
    "seq.lizard_cleric_death",
    "seq.lizard_cleric_attack",
    "seq.lizard_cleric_heal",
    "seq.lizard_cleric_defend",
] as const satisfies readonly Gameval[];
export const KETZEK_SEQS = [
    "seq.igniferum_ready",
    "seq.igniferum_walk",
    "seq.igniferum_death",
    "seq.igniferum_attack",
    "seq.igniferum_ranged",
    "seq.igniferum_defend",
] as const satisfies readonly Gameval[];
export const JAD_SEQS = [
    "seq.lordmagmus_ready",
    "seq.lordmagmus_walk",
    "seq.lordmagmus_death",
    "seq.lordmagmus_attack",
    "seq.lordmagmus_smash",
    "seq.lordmagmus_fire",
    "seq.lordmagmus_defend",
] as const satisfies readonly Gameval[];

/** Plain and off-coloured version of each monster (the "B" npc marks where the next tier spawns). */
export const CAVE_NPCS = {
    kih: ["npc.tzhaar_fightcave_swarm_1a", "npc.tzhaar_fightcave_swarm_1b"],
    kek: ["npc.tzhaar_fightcave_swarm_2a", "npc.tzhaar_fightcave_swarm_2b"],
    kekSmall: ["npc.tzhaar_fightcave_swarm_2spawn", "npc.tzhaar_fightcave_swarm_2spawn"],
    xil: ["npc.tzhaar_fightcave_swarm_3a", "npc.tzhaar_fightcave_swarm_3b"],
    mejkot: ["npc.tzhaar_fightcave_swarm_4a", "npc.tzhaar_fightcave_swarm_4b"],
    ketzek: ["npc.tzhaar_fightcave_swarm_5a", "npc.tzhaar_fightcave_swarm_5b"],
    jad: ["npc.tzhaar_fightcave_swarm_boss", "npc.tzhaar_fightcave_swarm_boss"],
    hurkot: ["npc.tzhaar_fightcave_swarm_boss_cleric", "npc.tzhaar_fightcave_swarm_boss_cleric"],
} as const satisfies Record<string, readonly [Gameval, Gameval]>;

const SEQS_OF: Record<keyof typeof CAVE_NPCS, readonly Gameval[]> = {
    kih: KIH_SEQS,
    kek: KEK_SEQS,
    kekSmall: KEK_SEQS,
    xil: XIL_SEQS,
    mejkot: MEJKOT_SEQS,
    ketzek: KETZEK_SEQS,
    jad: JAD_SEQS,
    hurkot: MEJKOT_SEQS,
};

export const CAVE_SPOTANIMS = [
    "spotanim.tzhaar_spine_attack",
    "spotanim.tzhaar_heal",
    "spotanim.tzhaar_fire_launch_travel",
    "spotanim.tzhaar_fire_launch_impact",
    "spotanim.tzhaar_fire_spit_launch",
    "spotanim.tzhaar_fire_spit_travel",
    "spotanim.tzhaar_fire_spit_follow_travel",
    "spotanim.tzhaar_fire_spit_end_travel",
    "spotanim.tzhaar_rock_smash",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));

export const ASSETS = {
    rooms: { fightcaves: ROOMS.fightcaves },
    npcs: Object.fromEntries(
        Object.entries(CAVE_NPCS).flatMap(([kind, names]) =>
            [...new Set(names)].map((name) => [name.slice(4), { id: gv(name), animations: animationsOf(SEQS_OF[kind as keyof typeof CAVE_NPCS]) }]),
        ),
    ),
    spotAnims: Object.fromEntries(CAVE_SPOTANIMS.map((name) => [name.slice("spotanim.".length), { id: gv(name) }])),
} as const satisfies CacheAssets;
