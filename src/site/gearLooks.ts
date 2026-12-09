import type { Gameval } from "../generated/gamevals";

/** Attack animations for gear-setup weapons the engine has no class for (src/site/gearItems.ts); src/assets.ts bundles them. */
export const GEAR_SEQS = {
    stab: "seq.human_sword_stab",
    slash: "seq.human_sword_slash",
    crush: "seq.human_blunt_pound",
    spike: "seq.human_blunt_spike",
    dagger: "seq.human_ddagger_lunge",
    spear: "seq.human_spear_lunge",
    godsword: "seq.dh_sword_update_slash",
    fang: "seq.human_osmumtens_fang",
    mace: "seq.human_inquisitors_mace_crush",
    macuahuitl: "seq.pmoon_macuahuitl_crush",
    lance: "seq.human_dhunter_lance_attack",
    crossbow: "seq.xbows_human_fire_and_reload",
    bow: "seq.human_bow",
    staff: "seq.human_castwave_staff",
    wand: "seq.human_cast_surge",
    // Special attacks (src/site/specials.ts).
    specPuncture: "seq.puncture",
    specShatter: "seq.shatter",
    specSnapshot: "seq.snapshot",
    specChainhit: "seq.chainhit",
    specSmash: "seq.dragon_warhammer_sa_player",
    specWeaken: "seq.dark_spec_player",
    specPenance: "seq.abyssal_bludgeon_special_attack",
    specAbyssalPuncture: "seq.abyssal_dagger_special",
    specBackstab: "seq.dttd_player_stab_bone_dagger",
    specBallista: "seq.ballista_special_attack_pvn",
    specWarstrike: "seq.bgs_special_player",
    specKeris: "seq.toa_keris_partisan_special01",
    specBearDown: "seq.human_special02_ursine",
    specSwarm: "seq.human_special01_webweaver",
    specImmolate: "seq.nightmare_staff_special",
    specEvoke: "seq.zcb_attack_pvn",
    specPulverize: "seq.human_elder_maul_spec",
    specBurningBarrage: "seq.human_weapon_burning_claws_02_spec",
    specDisrupt: "seq.human_special02_voidwaker",
    specSoulRend: "seq.human_eye_of_ayak_special",
} as const satisfies Record<string, Gameval>;

export type GearLook = keyof typeof GEAR_SEQS | "claws";

/** Which animation a weapon swings with, by name; anything else goes by its best melee bonus. */
export const LOOKS: [RegExp, GearLook][] = [
    [/godsword/, "godsword"],
    [/osmumten's fang/, "fang"],
    [/inquisitor's mace/, "mace"],
    [/macuahuitl/, "macuahuitl"],
    [/lance/, "lance"],
    [/hasta|spear|partisan/, "spear"],
    [/dagger/, "dagger"],
    [/claws/, "claws"],
    [/pickaxe/, "spike"],
    [/crossbow/, "crossbow"],
    [/bow/, "bow"],
    [/trident|staff|sceptre/, "staff"],
    [/wand/, "wand"],
];
