import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** K'ril's sequences (stand is the npc's own pose 0; walk is listed so a walking mob shows it); a MonsterMob's pose index is 2 + position in this list. */
export const KRIL_SEQS = [
    "seq.godwars_zamorak_attack",
    "seq.godwars_zamorak_magic_attack",
    "seq.godwars_zamorak_defend",
    "seq.godwars_zamorak_death",
    "seq.godwars_zamorak_walk",
] as const satisfies readonly Gameval[];

/** The three demon bodyguards share the old demon rig: Tstanon claws, Zakl'n and Balfrug throw from the cast pose. */
export const DEMON_SEQS = [
    "seq.demon_attack",
    "seq.demon_update_fireball_cast",
    "seq.demon_block",
    "seq.demon_death",
    "seq.demon_death_greater",
    "seq.demon_walk",
] as const satisfies readonly Gameval[];

export const KRIL_SPOTANIMS = [
    "spotanim.godwars_zamorak_magic_attack_spot",
    "spotanim.godwars_zamorak_magic_attack_proj",
    "spotanim.godwars_zamarok_bdygrd_ranged_spot",
    "spotanim.godwars_zamorak_bdygrd_ranged_proj",
    "spotanim.godwars_black_demon_fireball_spot",
    "spotanim.godwars_black_demon_fireball_proj",
    "spotanim.firewave_impact",
    "spotanim.failedspell_impact",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));
const keyOf = (name: string) => name.slice(name.indexOf(".") + 1);

export const ASSETS = {
    rooms: { kril: ROOMS.kril },
    npcs: {
        kril: { id: gv("npc.godwars_zamorak_avatar"), animations: animationsOf(KRIL_SEQS) },
        tstanonKarlak: { id: gv("npc.godwars_ancient_greater_demon"), animations: animationsOf(DEMON_SEQS) },
        zaklnGritch: { id: gv("npc.godwars_ancient_lesser_demon"), animations: animationsOf(DEMON_SEQS) },
        balfrugKreeyath: { id: gv("npc.godwars_ancient_black_demon"), animations: animationsOf(DEMON_SEQS) },
    },
    spotAnims: Object.fromEntries(KRIL_SPOTANIMS.map((name) => [keyOf(name), { id: gv(name) }])),
} as const satisfies CacheAssets;
