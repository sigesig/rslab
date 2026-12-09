import type { SimSounds } from "../../core/sounds";

/**
 * The cache gives the brothers' animations no sounds (the live server sends them); these are the game's
 * own Barrows sounds by name. Ahrim casts with shared human animations, so BarrowsRegion plays his.
 */
export const SOUNDS: SimSounds = {
    seqs: {
        "seq.barrow_dharok_crush": "synth.dharok_axe_crush",
        "seq.barrows_war_spear_stab": "synth.guthan_attack",
        "seq.barrow_torag_crush": "synth.torag_crush",
        "seq.barrow_guthan_crush": "synth.verac_crush",
        "seq.barrows_repeating_crossbow_fire": "synth.karil_attack",
        "seq.human_death": "synth.human_death",
        "seq.skeleton_update_attack_sword": "synth.skeleton_attack",
        "seq.skeleton_update_attack_weapon": "synth.skeleton_attack",
        "seq.skeleton_update_death": "synth.skeleton_death",
        "seq.rat_attack": "synth.rat_attack",
        "seq.rat_death": "synth.rat_death",
    },
};
