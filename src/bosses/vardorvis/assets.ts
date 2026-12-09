import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { ROOMS } from "./rooms";

/** Vardorvis' sequences; pose index = 2 + position (0 and 1 are the npc's own stand and walk). */
export const VARDORVIS_SEQS = [
    "seq.npc_vardorvis_01_melee_01",
    "seq.npc_vardorvis_01_dash_01",
    "seq.npc_vardorvis_01_entangle_start",
    "seq.npc_vardorvis_01_entangle_loop",
    "seq.npc_vardorvis_01_entangle_end",
    "seq.npc_vardorvis_01_spawn_01",
    "seq.npc_vardorvis_01_death_01",
    "seq.npc_vardorvis_01_idle_01",
    "seq.npc_vardorvis_01_walk_forward_01",
] as const satisfies readonly Gameval[];

export const TENDRIL_SEQS = ["seq.npc_vardorvis_axe_01_spawn_01", "seq.npc_vardorvis_axe_01_attack_start", "seq.npc_vardorvis_axe_01_idle_01"] as const satisfies readonly Gameval[];
export const AXE_SEQS = ["seq.proj_vardorvis_axe_01"] as const satisfies readonly Gameval[];
export const STUB_SEQS = ["seq.npc_vardorvis_axe_02_attack_end"] as const satisfies readonly Gameval[];
export const HEAD_SEQS = ["seq.npc_vardorvis_01_head_01_scream_01"] as const satisfies readonly Gameval[];

export const BARRIER_LOCS = ["loc.vardorvis_escape_1", "loc.vardorvis_escape_2", "loc.vardorvis_escape_3"] as const satisfies readonly Gameval[];

export const VARDORVIS_SPOTANIMS = [
    "spotanim.vfx_vardorvis_spike_warning_01",
    "spotanim.vfx_vardorvis_spike_combined",
    "spotanim.vardorvis_spike_spawn_short",
    "spotanim.vardorvis_spike_spawn_med",
    "spotanim.vardorvis_spike_spawn_tall",
    "spotanim.vardorvis_spike_despawn_short",
    "spotanim.vardorvis_spike_despawn_med",
    "spotanim.vardorvis_spike_despawn_tall",
    "spotanim.vfx_vardorvis_01_head_01_scream_ranged_01",
    "spotanim.vfx_vardorvis_01_head_01_scream_magic_01",
    "spotanim.vfx_vardorvis_head_projectile_ranged_01",
    "spotanim.vfx_vardorvis_head_projectile_magic_01",
    "spotanim.vfx_vardorvis_head_projectile_impact_ranged_01",
    "spotanim.vfx_vardorvis_head_projectile_impact_magic_01",
    "spotanim.vfx_player_vardorvis_spores_spawn",
    "spotanim.vfx_player_vardorvis_spores_idle",
    "spotanim.vfx_player_vardorvis_spores_despawn",
] as const satisfies readonly Gameval[];

const animationsOf = (seqs: readonly Gameval[]) => Object.fromEntries(seqs.map((name, i) => [`s${i}`, gv(name)]));

export const ASSETS = {
    rooms: { vardorvis: ROOMS.vardorvis },
    npcs: {
        vardorvis: { id: gv("npc.vardorvis"), animations: animationsOf(VARDORVIS_SEQS) },
        vardorvisTendril: { id: gv("npc.vardorvis_big_tentacle"), animations: animationsOf(TENDRIL_SEQS) },
        vardorvisAxe: { id: gv("npc.vardorvis_axe"), animations: animationsOf(AXE_SEQS) },
        vardorvisAxeStub: { id: gv("npc.vardorvis_axe_static"), animations: animationsOf(STUB_SEQS) },
        vardorvisHead: { id: gv("npc.vardorvis_head_tentacle"), animations: animationsOf(HEAD_SEQS) },
    },
    locs: Object.fromEntries(BARRIER_LOCS.map((name) => [name.slice(4), { id: gv(name) }])),
    spotAnims: Object.fromEntries(VARDORVIS_SPOTANIMS.map((name) => [name.slice("spotanim.".length), { id: gv(name) }])),
} as const satisfies CacheAssets;
