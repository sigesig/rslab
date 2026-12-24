import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** A MonsterMob's pose index is 2 + position in its list. */
export const ZILYANA_SEQS = [
    "seq.godwars_saradomin_ready",
    "seq.godwars_saradomin_walk",
    "seq.godwars_saradomin_attack",
    "seq.godwars_saradomin_magic_attack",
    "seq.godwars_saradomin_defend",
    "seq.godwars_saradomin_death",
] as const satisfies readonly Gameval[];

export const STARLIGHT_SEQS = [
    "seq.unicorn_rework_ready",
    "seq.unicorn_rework_walk",
    "seq.unicorn_rework_attack",
    "seq.unicorn_rework_defend",
    "seq.unicorn_rework_death",
] as const satisfies readonly Gameval[];

export const GROWLER_SEQS = [
    "seq.godwars_lion_ready",
    "seq.godwars_lion_walk",
    "seq.godwars_lion_magic_attack",
    "seq.godwars_lion_defend",
    "seq.godwars_lion_death",
] as const satisfies readonly Gameval[];

export const BREE_SEQS = [
    "seq.fairy2_centaur_ready",
    "seq.fairy2_centaur_walk",
    "seq.godwars_centaur_attack_ranged",
    "seq.godwars_centaur_defend",
    "seq.godwars_centaur_death",
] as const satisfies readonly Gameval[];

export const ZILYANA_SPOTANIMS = [
    "spotanim.godwars_saradomin_light_attk_spot",
    "spotanim.godwars_lion_magic_spot",
    "spotanim.godwars_lion_magic_proj",
    "spotanim.godwars_lion_magic_impact",
    "spotanim.failedspell_impact",
    "spotanim.godwars_centaur_arrow_launch",
    "spotanim.godwars_centaur_arrow_proj",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));
const keyOf = (name: string) => name.slice(name.indexOf(".") + 1);

export const ASSETS = {
    rooms: { zilyana: ROOMS.zilyana },
    npcs: {
        zilyana: { id: gv("npc.godwars_saradomin_avatar"), animations: animationsOf(ZILYANA_SEQS) },
        starlight: { id: gv("npc.godwars_saradomin_unicorn"), animations: animationsOf(STARLIGHT_SEQS) },
        growler: { id: gv("npc.godwars_saradomin_lion"), animations: animationsOf(GROWLER_SEQS) },
        bree: { id: gv("npc.godwars_saradomin_centaur"), animations: animationsOf(BREE_SEQS) },
    },
    spotAnims: Object.fromEntries(ZILYANA_SPOTANIMS.map((name) => [keyOf(name), { id: gv(name) }])),
} as const satisfies CacheAssets;
