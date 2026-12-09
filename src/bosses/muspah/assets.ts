import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** The Muspah's sequences, shared by all five form npcs; pose index = 2 + position. */
export const MUSPAH_SEQS = [
    "seq.npc_muspah_attack_ranged_01",
    "seq.npc_muspah_attack_magic_01",
    "seq.npc_muspah_attack_melee_01",
    "seq.npc_muspah_attack_summon_01",
    "seq.npc_muspah_attack_explosion_01",
    "seq.npc_muspah_transform_disappear_02",
    "seq.npc_muspah_transform_appear_02",
    "seq.npc_muspah_teleport_disappear_01",
    "seq.npc_muspah_teleport_attack_01",
    "seq.npc_muspah_teleport_appear_01",
    "seq.npc_muspah_death_01",
    "seq.npc_muspah_idle_01",
    "seq.npc_muspah_walk_forward_01",
] as const satisfies readonly Gameval[];

export const MUSPAH_FORMS = ["npc.muspah", "npc.muspah_melee", "npc.muspah_teleport", "npc.muspah_soulsplit", "npc.muspah_final"] as const satisfies readonly Gameval[];

export const CLOUD_SEQS = ["seq.npc_muspah_smoke_idle_01", "seq.npc_muspah_smoke_death_01"] as const satisfies readonly Gameval[];

/** Spike locs: rising (plays its spawn), solid, homing (plays its slide), sinking on the Muspah's death. */
export const SPIKE_LOCS = ["loc.muspah_spike_pre", "loc.muspah_spike", "loc.muspah_spike_follow", "loc.muspah_spike_post"] as const satisfies readonly Gameval[];

export const MUSPAH_SPOTANIMS = [
    "spotanim.projectile_muspah_attack_ranged_01",
    "spotanim.projectile_muspah_attack_magic_01",
    "spotanim.impact_muspah_attack_magic_01",
    "spotanim.vfx_muspah_attack_magic_01",
    "spotanim.vfx_muspah_attack_explosion_01",
    "spotanim.vfx_muspah_attack_explosion_02",
    "spotanim.projectile_muspah_attack_explode_03",
    "spotanim.projectile_muspah_attack_explode_03_dark",
    "spotanim.vfx_muspah_spike_warning_01",
    "spotanim.vfx_muspah_spike_spawn_01",
    "spotanim.vfx_muspah_spike_spawn_02",
    "spotanim.vfx_muspah_teleport_appear_01",
    "spotanim.vfx_muspah_teleport_attack_01",
    "spotanim.vfx_muspah_teleport_disappear_01",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));

export const ASSETS = {
    rooms: { muspah: ROOMS.muspah },
    npcs: {
        ...Object.fromEntries(MUSPAH_FORMS.map((name) => [name.slice(4), { id: gv(name), animations: animationsOf(MUSPAH_SEQS) }])),
        muspahCloud: { id: gv("npc.muspah_projectile"), animations: animationsOf(CLOUD_SEQS) },
    },
    locs: Object.fromEntries(SPIKE_LOCS.map((name) => [name.slice(4), { id: gv(name) }])),
    spotAnims: Object.fromEntries(MUSPAH_SPOTANIMS.map((name) => [name.slice("spotanim.".length), { id: gv(name) }])),
} as const satisfies CacheAssets;
