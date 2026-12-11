import type { SimSounds } from "../../core/sounds";

/**
 * Most Guardian animations carry their own L5_GG sounds in the cache; these few don't (the live server sends
 * them). Picked from the game's own sound list by name: which sound the server plays here is a guess. The bell
 * gong, the falling rocks and the lightning charge are played by fight.ts.
 */
export const SOUNDS: SimSounds = {
    seqs: {
        "seq.gg_dusk_attack_slash_defensive": "synth.l5_gg_dusk_attack_sweep_01",
        "seq.gg_dusk_death_smash": "synth.gargoyle_death",
        "seq.gg_dawn_attack_special": "synth.l5_gg_dawn_att_stun_charge_01",
        "seq.gg_dawn_fly_up": "synth.l5_gg_dusk_fly_up_01",
        "seq.gg_dawn_fly_down": "synth.l5_gg_dawn_fly_wing_flap_01",
        "seq.gg_dawn_defend": "synth.l5_gg_defend_01",
        "seq.gg_dawn_death_smash": "synth.gargoyle_death",
    },
};
