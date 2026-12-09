import type { SimSounds } from "../../core/sounds";

/**
 * The cache gives the Fight Cave's animations no sounds (the live server sends them). The game's TzHaar
 * sounds by name; TzTok-Jad has none named, so his are the closest (a guess).
 */
export const SOUNDS: SimSounds = {
    seqs: {
        "seq.firebat_attack": "synth.lore_tz_kih_attack",
        "seq.firebat_defend": "synth.lore_tz_kih_hit",
        "seq.firebat_death": "synth.lore_tz_kih_death",
        "seq.lavabeast_attack": "synth.tzhaar_ket_attack_punch",
        "seq.lavabeast_defend": "synth.tzhaar_ket_hit",
        "seq.lavabeast_death": "synth.tzhaar_ket_death",
        "seq.magmaquris_punch": "synth.tzhaar_ket_attack_punch",
        "seq.magmaquris_spine_attack": "synth.tzhaar_xil_attack_ring",
        "seq.magmaquris_defend": "synth.tzhaar_xil_hit",
        "seq.magmaquris_death": "synth.tzhaar_xil_death",
        "seq.lizard_cleric_attack": "synth.tzhaar_mej_attack_punch",
        "seq.lizard_cleric_heal": "synth.tzhaar_mej_attack_staff",
        "seq.lizard_cleric_defend": "synth.tzhaar_mej_hit",
        "seq.lizard_cleric_death": "synth.tzhaar_mej_death",
        "seq.igniferum_attack": "synth.tzhaar_ket_attack_club",
        "seq.igniferum_ranged": "synth.tzhaar_mej_attack",
        "seq.igniferum_defend": "synth.tzhaar_ket_hit_shield",
        "seq.igniferum_death": "synth.tzhaar_ket_death",
        "seq.lordmagmus_attack": "synth.tzhaar_ket_attack_multiclub",
        "seq.lordmagmus_smash": [[10, "synth.tzhaar_ket_om_crush"], [12, "synth.rumbling"]],
        "seq.lordmagmus_fire": [[8, "synth.firebreath"]],
        "seq.lordmagmus_defend": "synth.tzhaar_hur_hit",
        "seq.lordmagmus_death": "synth.tzhaar_hur_death",
    },
};
