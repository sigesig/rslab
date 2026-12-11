import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";
import { ANIMATED_SCENERY } from "./scenery";

/** Cerberus' sequences; a MonsterMob's pose index is 2 + position in this list. */
export const CERBERUS_SEQS = [
    "seq.cerberus_idle",
    "seq.cerberus_idle_sitting",
    "seq.cerberus_idle_to_stand",
    "seq.cerberus_stand_to_sit",
    "seq.cerberus_walk",
    "seq.cerberus_defend",
    "seq.cerberus_attack_range",
    "seq.cerberus_bite",
    "seq.cerberus_fire_breath",
    "seq.cerberus_special_attack_spray",
    "seq.cerberus_howl",
    "seq.cerberus_death",
] as const satisfies readonly Gameval[];

/** A summoned soul's sequences (all three share them). */
export const SOUL_SEQS = [
    "seq.spectre_ghost_ready",
    "seq.spectre_ghost_fly",
    "seq.spectre_ghost_melee_attack",
    "seq.spectre_ghost_mage_attack",
    "seq.spectre_ghost_range_attack",
    "seq.spectre_ghost_defend",
] as const satisfies readonly Gameval[];

/** The Soul Devourer skull: its glow (the loc's own animation, pose 0) and its mouth opening for the souls (pose 1). */
export const SKULL_SEQS = ["seq.soul_skull_open"] as const satisfies readonly Gameval[];

export const CERBERUS_SPOTANIMS = [
    "spotanim.hh_hellfire_burst",
    "spotanim.hh_hellfire_hit",
    "spotanim.hh_bone_ball_spin",
    "spotanim.hh_bone_ball_burst",
    "spotanim.cerberus_special_attack_flame",
    "spotanim.fire_liquid",
    "spotanim.spectre_melee_proj",
] as const satisfies readonly Gameval[];

/** Map locs the sim draws itself, so they can be clicked (the portcullis) or appear mid-fight (the flames). */
export const DRAWN_LOCS = {
    gate: "loc.hellhound_iron_gate_active",
    flames: "loc.hellhound_firewall",
} as const satisfies Record<string, Gameval>;

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));
const keyOf = (name: string) => name.slice(name.indexOf(".") + 1);
const SCENERY_LOCS = [...new Set(ANIMATED_SCENERY.map(([name]) => name))];

export const ASSETS = {
    rooms: {
        cerberus: {
            ...ROOMS.cerberus,
            swaps: Object.fromEntries([...SCENERY_LOCS, DRAWN_LOCS.gate].map((name) => [gv(name), -1])),
        },
    },
    npcs: {
        cerberus: { id: gv("npc.cerberus_attacking"), animations: animationsOf(CERBERUS_SEQS) },
        cerberusSpectreMelee: { id: gv("npc.cerberus_spectre_melee"), animations: animationsOf(SOUL_SEQS) },
        cerberusSpectreRanged: { id: gv("npc.cerberus_spectre_ranged"), animations: animationsOf(SOUL_SEQS) },
        cerberusSpectreMagic: { id: gv("npc.cerberus_spectre_magic"), animations: animationsOf(SOUL_SEQS) },
    },
    locs: {
        ...Object.fromEntries(SCENERY_LOCS.map((name) => [keyOf(name), { id: gv(name), ...(name === "loc.soul_skull_eater" ? { animations: animationsOf(SKULL_SEQS) } : {}) }])),
        hellhound_iron_gate_active: { id: gv(DRAWN_LOCS.gate) },
        hellhound_firewall: { id: gv(DRAWN_LOCS.flames) },
    },
    spotAnims: Object.fromEntries(CERBERUS_SPOTANIMS.map((name) => [keyOf(name), { id: gv(name) }])),
} as const satisfies CacheAssets;
