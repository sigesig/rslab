import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** Zulrah's sequences; pose index = 2 + position (0 and 1 are the npc's own stand and walk). */
export const ZULRAH_SEQS = [
    "seq.snakeboss_idle",
    "seq.snakeboss_attack_acidx1",
    "seq.snakeboss_attack_acidx3",
    "seq.snakeboss_spawn",
    "seq.snakeboss_sinkfast",
    "seq.snakeboss_emergefast",
    "seq.snakeboss_attack_tail_left",
    "seq.snakeboss_attack_tail_right",
    "seq.snakeboss_defend",
    "seq.snakeboss_death",
] as const satisfies readonly Gameval[];

/** The snakelings share the pet's animations. */
export const SNAKELING_SEQS = [
    "seq.snakeboss_pet_idle",
    "seq.snakeboss_pet_walk_forward",
    "seq.snakeboss_pet_spawn",
    "seq.snakeboss_pet_attack",
    "seq.snakeboss_pet_defend",
    "seq.snakeboss_pet_death",
] as const satisfies readonly Gameval[];

export const ZULRAH_SPOTANIMS = [
    "spotanim.snakeboss_orb",
    "spotanim.snakeboss_double_orb",
    "spotanim.snakeboss_fireball",
    "spotanim.snakeboss_egg",
    "spotanim.snakeboss_minion_spell",
    "spotanim.stunned_thieving",
    "spotanim.toxic_tots_casting",
    "spotanim.toxic_tots_projectile",
    "spotanim.toxic_tots_impact",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));

/** osrs-sdk-assets rejects room options it does not know; scripts/reader finds the stitched window by itself. */
const { stitched: _stitched, ...SHRINE } = ROOMS.zulrah;

export const ASSETS = {
    rooms: { zulrah: SHRINE },
    npcs: {
        zulrahSerpentine: { id: gv("npc.snakeboss_boss_ranged"), animations: animationsOf(ZULRAH_SEQS) },
        zulrahMagma: { id: gv("npc.snakeboss_boss_melee"), animations: animationsOf(ZULRAH_SEQS) },
        zulrahTanzanite: { id: gv("npc.snakeboss_boss_magic"), animations: animationsOf(ZULRAH_SEQS) },
        snakelingMelee: { id: gv("npc.snakeboss_minion_melee"), animations: animationsOf(SNAKELING_SEQS) },
        snakelingMagic: { id: gv("npc.snakeboss_minion_magic"), animations: animationsOf(SNAKELING_SEQS) },
    },
    locs: {
        zulrahCloud: { id: gv("loc.snakeboss_poisoncloud") },
    },
    spotAnims: Object.fromEntries(ZULRAH_SPOTANIMS.map((name) => [name.slice("spotanim.".length), { id: gv(name) }])),
} as const satisfies CacheAssets;
