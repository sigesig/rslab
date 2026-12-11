import type { SimSounds } from "../../core/sounds";

/**
 * The cache gives Kree'arra's wing beats and claw swipe their sounds, but not his hits and death or any of the
 * aviansie bodyguards' (the live server sends those). Names from the game's own sound list; which animation gets
 * which is a guess. The tornadoes' cast and Skree's bolt landing are played by the fight, as one animation
 * serves two attacks.
 */
export const SOUNDS: SimSounds = {
    seqs: {
        "seq.godwars_armadyl_avatar_defend": "synth.godwars_armadyl_hit",
        "seq.godwars_armadyl_avatar_death": "synth.godwars_armadyl_avatar_death",
        "seq.godwars_armadyl_cannon_attack": "synth.godwars_armadyl_magic_cast",
        "seq.godwars_armadyl_spear_attack": "synth.godwars_armadyl_ranged",
        "seq.godwars_armadyl_sword_attack": [3, "synth.godwars_bg_blade2"],
        "seq.godwars_armadyl_defend": "synth.godwars_armadyl_hit",
        "seq.godwars_armadyl_death": "synth.godwars_armadyl_death",
    },
};
