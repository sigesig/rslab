import type { SimSounds } from "../../core/sounds";

/**
 * The Leviathan's animations that the cache leaves silent, with the sounds the OpenRune server sends for
 * them (content/bosses/leviathan). Orb launches and landings differ by style, so leviathan.ts plays those.
 */
export const SOUNDS: SimSounds = {
    seqs: {
        "seq.npc_leviathan_01_spawn": "synth.dt2_levboss_spawn_03",
        "seq.npc_leviathan_01_death": "synth.dt2_levboss_death_02",
        "seq.npc_leviathan_01_stun_01": "synth.dt2_levboss_stun_cry_01",
        "seq.npc_leviathan_01_360_start": "synth.dt2_levboss_360_start_01",
        "seq.npc_leviathan_01_spit_start": "synth.dt2_levboss_spit_start_01",
        "seq.npc_leviathan_01_spit_loop": "synth.dt2_levboss_spit_singleshot_04",
        "seq.npc_leviathan_01_explosion_start": "synth.dt2_levboss_explosion_start_01",
    },
};
