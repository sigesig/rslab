import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** Araxxor's sequences; a MonsterMob's pose index is 2 + position in this list. */
export const ARAXXOR_SEQS = [
    "seq.npc_araxxor_01_idle_01",
    "seq.npc_araxxor_01_walk_01",
    "seq.npc_araxxor_01_spawn_01",
    "seq.npc_araxxor_01_attack_melee_01",
    "seq.npc_araxxor_01_acid_cannon_01",
    "seq.npc_araxxor_01_attack_magic_01",
    "seq.npc_araxxor_01_attack_ranged_01",
    "seq.npc_araxxor_01_attack_acid_spray_01",
    "seq.npc_araxxor_01_attack_acid_leak_01",
    "seq.npc_araxxor_01_attack_melee_enraged_01",
    "seq.npc_araxxor_01_enrage_transition_01",
    "seq.npc_araxxor_01_enrage_transition_02",
    "seq.npc_araxxor_01_death_01",
] as const satisfies readonly Gameval[];

export const EGG_SEQS = [
    "seq.egg_araxyte_idle_01",
    "seq.egg_araxyte_spawn_01",
    "seq.egg_araxyte_death_01",
    "seq.egg_araxyte_hatch_01",
] as const satisfies readonly Gameval[];

export const ARAXYTE_SEQS = [
    "seq.npc_araxyte01_idle",
    "seq.npc_araxyte01_walk",
    "seq.npc_araxyte02_hatch",
    "seq.npc_araxyte_acidic_01_attack",
    "seq.npc_araxyte_mirror_back_01_attack",
    "seq.npc_araxyte_explode",
    "seq.npc_araxyte02_death",
    "seq.npc_araxyte_mirror_back_death",
] as const satisfies readonly Gameval[];

export const BALL_SEQS = ["seq.araxxor_acid_cannon_projectile", "seq.araxxor_acid_cannon_explode"] as const satisfies readonly Gameval[];

export const ARAXXOR_SPOTANIMS = [
    "spotanim.fx_venenatis_web_projectile",
    "spotanim.araxxor_magic_projectile",
    "spotanim.araxxor_magic_impact",
    "spotanim.araxxor_venom_drip",
    "spotanim.araxxor_pools_splash",
    "spotanim.araxxor_pools_proj",
    "spotanim.araxyte_explosive_spider_explosion",
    "spotanim.araxyte_acid_spider_explosion",
    "spotanim.araxyte_acid_spider_egg",
    "spotanim.araxyte_explosive_spider_egg",
    "spotanim.araxyte_mirrorback_spider_egg",
    "spotanim.tob_nylocas_rangedprojectile_sizemid",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));
const keyOf = (name: string) => name.slice(name.indexOf(".") + 1);

const BROOD = [
    "npc.araxxor_minion_egg_venom",
    "npc.araxxor_minion_egg_mirrorback",
    "npc.araxxor_minion_egg_explode",
    "npc.araxxor_minion_venom",
    "npc.araxxor_minion_mirrorback",
    "npc.araxxor_minion_explode",
] as const satisfies readonly Gameval[];

export const ASSETS = {
    rooms: { araxxor: ROOMS.araxxor },
    npcs: {
        araxxor: { id: gv("npc.araxxor"), animations: animationsOf(ARAXXOR_SEQS) },
        araxxorBall: { id: gv("npc.araxxor_acid_cannon_projectile"), animations: animationsOf(BALL_SEQS) },
        ...Object.fromEntries(BROOD.map((name) => [keyOf(name), { id: gv(name), animations: animationsOf(name.includes("_egg_") ? EGG_SEQS : ARAXYTE_SEQS) }])),
    },
    locs: { araxxorAcidpool: { id: gv("loc.araxxor_acidpool") } },
    spotAnims: Object.fromEntries(ARAXXOR_SPOTANIMS.map((name) => [keyOf(name), { id: gv(name) }])),
} as const satisfies CacheAssets;
