import type { SimSounds } from "../../core/sounds";

/**
 * Graardor's own animations carry their cache sounds (punch, slam, footsteps, fall). The goblin sergeants' are
 * silent in the cache; these are the ones the live server sends for them (packet captures by Scim.GG). Steelwill's
 * cast and Grimspike's throw send none.
 */
export const SOUNDS: SimSounds = {
    seqs: {
        "seq.slice_surface_goblin_sergent_attack": "synth.goblin_attack",
        "seq.slice_surface_goblin_sergent_defend": "synth.goblin_hit",
        "seq.slice_surface_goblin_sergent_death": "synth.goblin_death",
    },
};
