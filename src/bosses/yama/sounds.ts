import type { SimSounds } from "../../core/sounds";

/**
 * Yama's and the void flares' animations carry their own sounds in the cache; the judge's (a greater demon
 * model with Yama's attack and death) have none and the game's sound list names none for it, so it borrows
 * the demon sounds. A guess.
 */
export const SOUNDS: SimSounds = {
    seqs: {
        "seq.judgeofyama_attack": "synth.demon_attack",
        "seq.judgeofyama_death": "synth.demon_death",
    },
};
