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
