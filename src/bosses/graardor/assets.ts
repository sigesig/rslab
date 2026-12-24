import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** A MonsterMob's pose index is 2 + position in its list. */
export const GRAARDOR_SEQS = [
    "seq.godwars_bandos_ready",
    "seq.godwars_bandos_walk",
    "seq.godwars_bandos_attack",
    "seq.godwars_bandos_ranged",
    "seq.godwars_bandos_defend",
    "seq.godwars_bandos_death",
] as const satisfies readonly Gameval[];

/** The three goblin sergeants share their stance, walk, defend and death; each has its own attack. */
export const SERGEANT_SEQS = [
    "seq.slice_surface_goblin_sergent_ready",
    "seq.slice_surface_goblin_sergent_walk",
    "seq.slice_surface_goblin_sergent_attack",
    "seq.godwars_sergeant_goblin2_sonic",
    "seq.godwars_sergeant_goblin3_ranged",
    "seq.slice_surface_goblin_sergent_defend",
    "seq.slice_surface_goblin_sergent_death",
] as const satisfies readonly Gameval[];

export const GRAARDOR_SPOTANIMS = [
    "spotanim.godwars_bandos_spot",
    "spotanim.godwars_bandos_proj",
    "spotanim.windwave_impact",
    "spotanim.failedspell_impact",
    "spotanim.godwars_goblin2_sonic_attk_spot",
    "spotanim.godwars_goblin2_sonic_attk_proj",
    "spotanim.earthwave_impact",
    "spotanim.godwars_sergeant_goblin3_ranged",
    "spotanim.godwars_goblin3_handaxe_proj",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));
const keyOf = (name: string) => name.slice(name.indexOf(".") + 1);

export const ASSETS = {
    rooms: { graardor: ROOMS.graardor },
    npcs: {
        graardor: { id: gv("npc.godwars_bandos_avatar"), animations: animationsOf(GRAARDOR_SEQS) },
        strongstack: { id: gv("npc.godwars_sergeant_goblin1"), animations: animationsOf(SERGEANT_SEQS) },
        steelwill: { id: gv("npc.godwars_sergeant_goblin2"), animations: animationsOf(SERGEANT_SEQS) },
        grimspike: { id: gv("npc.godwars_sergeant_goblin3"), animations: animationsOf(SERGEANT_SEQS) },
    },
    spotAnims: Object.fromEntries(GRAARDOR_SPOTANIMS.map((name) => [keyOf(name), { id: gv(name) }])),
} as const satisfies CacheAssets;
