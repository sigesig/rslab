import type { SimSounds } from "../../core/sounds";

/**
 * The cache gives K'ril's swipes, slam and footsteps their sounds, but not his death or any of the demon
 * bodyguards' (the live server sends those). Names from the game's own sound list; which animation gets which is
 * a guess. Hits landing (the shock wave, Balfrug's fireball) are played by the fight, and so are Tstanon's claw and
 * Balfrug's death: the CoX ice demon shares those two animations, and baking a sound in would give it them too.
 */
export const SOUNDS: SimSounds = {
    seqs: {
        "seq.godwars_zamorak_attack": "synth.godwars_zamorak_avatar_attack",
        "seq.godwars_zamorak_death": "synth.godwars_zamorak_avatar_death",
        "seq.demon_update_fireball_cast": "synth.lesserdemon_fire_cast",
        "seq.demon_block": "synth.demon_hit",
        "seq.demon_death_greater": "synth.demon_death",
    },
};
