import type { SimSounds } from "../../core/sounds";

/**
 * The cache gives Zulrah's animations no sounds and the game's sound list has no Zulrah entries by name,
 * so these are the closest named ones (sea snakes, splashes): a stand-in, not the live game's sounds.
 */
export const SOUNDS: SimSounds = {
    seqs: {
        "seq.snakeboss_spawn": ["synth.dagganoth_splash", [10, "synth.snake_hiss"]],
        "seq.snakeboss_emergefast": "synth.dagganoth_splash",
        "seq.snakeboss_sinkfast": "synth.watersplash",
        "seq.snakeboss_attack_acidx1": "synth.big_seasnake_attack",
        "seq.snakeboss_attack_acidx3": "synth.big_seasnake_attack",
        "seq.snakeboss_attack_tail_left": [[8, "synth.big_seasnake_attack"]],
        "seq.snakeboss_attack_tail_right": [[8, "synth.big_seasnake_attack"]],
        "seq.snakeboss_defend": "synth.big_seasnake_hit",
        "seq.snakeboss_death": "synth.big_seasnake_death",
        "seq.snakeboss_pet_spawn": "synth.snake_hiss",
        "seq.snakeboss_pet_attack": "synth.seasnake_attack",
        "seq.snakeboss_pet_defend": "synth.seasnake_hit",
        "seq.snakeboss_pet_death": "synth.seasnake_death",
    },
};
