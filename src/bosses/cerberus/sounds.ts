import type { SimSounds } from "../../core/sounds";

/**
 * The cache gives Cerberus' and the souls' animations no sounds (the live server sends them) and names none for
 * her; these are the closest named ones in the game's list (stand-ins: hellhound and growl sounds). The souls and
 * the lava use the game's own Cerberus sounds; the flame spotanim already carries its lava sounds in the cache.
 */
export const SOUNDS: SimSounds = {
    seqs: {
        "seq.cerberus_bite": "synth.wbr_vention_hellhound_attack_bark_01",
        "seq.cerberus_attack_range": "synth.skeletal_hellhound_attack",
        "seq.cerberus_fire_breath": "synth.firebreath",
        "seq.cerberus_special_attack_spray": "synth.growl3",
        "seq.cerberus_howl": "synth.wbr_vention_hellhound_call_01",
        "seq.cerberus_defend": "synth.wbr_vention_hellhound_defend_snarl_01",
        "seq.cerberus_death": "synth.wbr_vention_hellhound_death_01",
        "seq.cerberus_idle_to_stand": "synth.growl",
        "seq.spectre_ghost_range_attack": "synth.l5_cerberus_soul_range_proj_01",
        "seq.spectre_ghost_mage_attack": "synth.l5_cerberus_soul_mage_proj_01",
        "seq.spectre_ghost_melee_attack": "synth.l5_cerberus_summoned_soul_leap_01",
    },
};
