import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** Kree'arra's sequences (stand is the npc's own pose 0; walk is listed so a walking mob shows it); a MonsterMob's pose index is 2 + position in this list. */
export const KREE_SEQS = [
    "seq.godwars_armadyl_avatar_wind_attack",
    "seq.godwars_armadyl_avatar_claw_attack",
    "seq.godwars_armadyl_avatar_defend",
    "seq.godwars_armadyl_avatar_death",
    "seq.godwars_armadyl_avatar_walk",
] as const satisfies readonly Gameval[];

/** The aviansie bodyguards share one rig: Skree fires the cannon, Geerin throws spears, Kilisa swings a sword. */
export const AVIANSIE_SEQS = [
    "seq.godwars_armadyl_cannon_attack",
    "seq.godwars_armadyl_spear_attack",
    "seq.godwars_armadyl_sword_attack",
    "seq.godwars_armadyl_defend",
    "seq.godwars_armadyl_death",
    "seq.godwars_armadyl_walk",
] as const satisfies readonly Gameval[];

export const KREE_SPOTANIMS = [
    "spotanim.godwars_armadyl_avatar_wind_attack_spotanim",
    "spotanim.godwars_armadyl_avatar_magic_attack_spotanim",
    "spotanim.godwars_armadyl_spear_travel_spotanim",
    "spotanim.godwars_armadyl_bolt_attack_spotanim",
    "spotanim.godwars_armadyl_bolt_attack_projanim",
    "spotanim.godwars_armadyl_bolt_hit_spotanim",
    "spotanim.failedspell_impact",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));
const keyOf = (name: string) => name.slice(name.indexOf(".") + 1);

export const ASSETS = {
    rooms: { kreearra: ROOMS.kreearra },
    npcs: {
        kreearra: { id: gv("npc.godwars_armadyl_avatar"), animations: animationsOf(KREE_SEQS) },
        wingmanSkree: { id: gv("npc.godwars_armadyl_bodyguard_skree"), animations: animationsOf(AVIANSIE_SEQS) },
        flockleaderGeerin: { id: gv("npc.godwars_armadyl_bodyguard_geerin"), animations: animationsOf(AVIANSIE_SEQS) },
        flightKilisa: { id: gv("npc.godwars_armadyl_bodyguard_kilisa"), animations: animationsOf(AVIANSIE_SEQS) },
    },
    spotAnims: Object.fromEntries(KREE_SPOTANIMS.map((name) => [keyOf(name), { id: gv(name) }])),
} as const satisfies CacheAssets;
