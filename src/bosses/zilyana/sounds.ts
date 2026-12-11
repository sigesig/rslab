import type { SimSounds } from "../../core/sounds";

/**
 * The cache leaves most of the chamber's animations silent (the live server sends those sounds). Names from the
 * game's own GODWARS_* sound list; which animation plays which is a guess by name. Zilyana's magic and defend
 * animations already carry their cache sounds.
 */
export const SOUNDS: SimSounds = {
    seqs: {
        "seq.godwars_saradomin_attack": "synth.godwars_avatar_swipe",
        "seq.godwars_saradomin_death": "synth.godwars_saradomin_avatar_death",
        "seq.unicorn_rework_attack": "synth.godwars_unicorn_attack",
        "seq.unicorn_rework_defend": "synth.godwars_unicorn_hit",
        "seq.unicorn_rework_death": "synth.godwars_unicorn_death",
        "seq.godwars_lion_magic_attack": "synth.godwars_lion_magic_castandfire",
        "seq.godwars_lion_defend": "synth.godwars_lion_hit",
        "seq.godwars_lion_death": "synth.godwars_lion_death",
        "seq.godwars_centaur_attack_ranged": "synth.shortbow",
        "seq.godwars_centaur_death": "synth.godwars_bg_human_death",
    },
};
