import type { SimSounds } from "../../core/sounds";

/**
 * Graardor's own animations carry their cache sounds (punch, slam, footsteps, fall). The goblin sergeants' are
 * silent in the cache (the live server sends them): names from the game's sound list, matched by name (a guess).
 */
export const SOUNDS: SimSounds = {
    seqs: {
        "seq.slice_surface_goblin_sergent_attack": "synth.goblin_mace",
        "seq.godwars_sergeant_goblin2_sonic": "synth.godwars_bandos_magic_cast",
        "seq.godwars_sergeant_goblin3_ranged": "synth.godwars_axe_throw",
        "seq.slice_surface_goblin_sergent_defend": "synth.goblin_hit",
        "seq.slice_surface_goblin_sergent_death": "synth.godwars_bg_goblin_death",
    },
};
