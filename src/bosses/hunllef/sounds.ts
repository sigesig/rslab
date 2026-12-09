import type { SimSounds } from "../../core/sounds";

/**
 * The cache gives the Hunllef's and the Gauntlet creatures' animations no sounds (the live server sends
 * them); these are the game's own by name. The Hunllef's ranged and magic share an animation, so
 * hunllef.ts plays those.
 */
export const SOUNDS: SimSounds = {
    seqs: {
        "seq.hunllef_spawn": "synth.sote_hunleff_growl",
        "seq.hunllef_attack_melee": "synth.sote_hunleff_attack2",
        "seq.hunllef_attack_special": "synth.sote_hunleff_magic",
        "seq.hunllef_attack_transition_magic": "synth.sote_hunleff_growl_magic",
        "seq.hunllef_attack_transition_ranged": "synth.sote_hunleff_growl_ranged",
        "seq.hunllef_death_part_a": "synth.sote_hunleff_death",
        "seq.giant_rat_update_attack": "synth.rat_attack",
        "seq.giant_rat_update_death_fast": "synth.rat_death",
        "seq.bat_rework_attack": "synth.bat_attack",
        "seq.bat_rework_death": "synth.bat_death",
        "seq.scorpion_update_attack_tail": "synth.scorpion_attack",
        "seq.scorpion_update_death": "synth.scorpion_death",
        "seq.dog_update_wolf_attack": "synth.wolf_attack",
        "seq.dog_update_wolf_death_quick": "synth.wolf_death",
        "seq.bear_rework_attack": "synth.bear_attack",
        "seq.bear_rework_death": "synth.bear_death",
        "seq.dragon_death": "synth.dragon_death",
        "seq.dark_beast_update_attack": "synth.dark_beast_attack",
        "seq.dark_beast_update_death": "synth.dark_beast_death",
    },
};
