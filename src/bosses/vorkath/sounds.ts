import type { SimSounds } from "../../core/sounds";

/**
 * The cache gives Vorkath's animations no sounds (the live server sends them). Names from the game's own
 * sound list; which attack uses which is a guess. Ranged/magic, dragonfire and the firebomb landing are
 * played by fight.ts, because one animation serves several attacks.
 */
export const SOUNDS: SimSounds = {
    seqs: {
        "seq.ds2_vorkath_spawn": "synth.vorkath_spawn",
        "seq.ds2_vorkath_death": "synth.vorkath_death",
        "seq.ds2_vorkath_attack_melee": "synth.vorkath_attack",
        "seq.ds2_vorkath_ranged_up": "synth.vorkath_attack_2",
        "seq.ds2_vorkath_acid": "synth.acid_burn",
        "seq.ds2_spawn_egg": "synth.summon_zombie",
        "seq.ds2_spawn_attack": "synth.zombie_attack",
        "seq.ds2_spawn_defend": "synth.zombie_hit",
        "seq.ds2_spawn_death": "synth.zombie_death",
    },
};
