/**
 * Melee weapon categories and the buttons each shows in the combat tab, in tab order, with the attack
 * type and style each button uses (OSRS wiki, Weapons/Categories). Gear-setup weapons the engine has
 * no class for pick a category by name (src/site/gearItems.ts), so their buttons read and hit like the game's.
 */

export type MeleeType = "stab" | "slash" | "crush";
export type StyleKind = "accurate" | "aggressive" | "controlled" | "defensive";

export interface StyleButton {
    name: string;
    type: MeleeType;
    kind: StyleKind;
}

export type MeleeCategory =
    | "2h sword"
    | "axe"
    | "blunt"
    | "bludgeon"
    | "claw"
    | "partisan"
    | "pickaxe"
    | "polearm"
    | "scythe"
    | "slash sword"
    | "spear"
    | "spiked"
    | "stab sword"
    | "whip"
    | "staff"
    | "bladed staff"
    | "unarmed";

const b = (name: string, type: MeleeType, kind: StyleKind): StyleButton => ({ name, type, kind });

export const MELEE_STYLES: Record<MeleeCategory, StyleButton[]> = {
    "2h sword": [b("Chop", "slash", "accurate"), b("Slash", "slash", "aggressive"), b("Smash", "crush", "aggressive"), b("Block", "slash", "defensive")],
    axe: [b("Chop", "slash", "accurate"), b("Hack", "slash", "aggressive"), b("Smash", "crush", "aggressive"), b("Block", "slash", "defensive")],
    blunt: [b("Pound", "crush", "accurate"), b("Pummel", "crush", "aggressive"), b("Block", "crush", "defensive")],
    bludgeon: [b("Pound", "crush", "aggressive"), b("Pummel", "crush", "aggressive"), b("Smash", "crush", "aggressive")],
    claw: [b("Chop", "slash", "accurate"), b("Slash", "slash", "aggressive"), b("Lunge", "stab", "controlled"), b("Block", "slash", "defensive")],
    partisan: [b("Stab", "stab", "accurate"), b("Lunge", "stab", "aggressive"), b("Pound", "crush", "aggressive"), b("Block", "stab", "defensive")],
    pickaxe: [b("Spike", "stab", "accurate"), b("Impale", "stab", "aggressive"), b("Smash", "crush", "aggressive"), b("Block", "stab", "defensive")],
    polearm: [b("Jab", "stab", "controlled"), b("Swipe", "slash", "aggressive"), b("Fend", "stab", "defensive")],
    scythe: [b("Reap", "slash", "accurate"), b("Chop", "slash", "aggressive"), b("Jab", "crush", "aggressive"), b("Block", "slash", "defensive")],
    "slash sword": [b("Chop", "slash", "accurate"), b("Slash", "slash", "aggressive"), b("Lunge", "stab", "controlled"), b("Block", "slash", "defensive")],
    spear: [b("Lunge", "stab", "controlled"), b("Swipe", "slash", "controlled"), b("Pound", "crush", "controlled"), b("Block", "stab", "defensive")],
    spiked: [b("Pound", "crush", "accurate"), b("Pummel", "crush", "aggressive"), b("Spike", "stab", "controlled"), b("Block", "crush", "defensive")],
    "stab sword": [b("Stab", "stab", "accurate"), b("Lunge", "stab", "aggressive"), b("Slash", "slash", "aggressive"), b("Block", "stab", "defensive")],
    whip: [b("Flick", "slash", "accurate"), b("Lash", "slash", "controlled"), b("Deflect", "slash", "defensive")],
    staff: [b("Bash", "crush", "accurate"), b("Pound", "crush", "aggressive"), b("Focus", "crush", "defensive")],
    "bladed staff": [b("Jab", "stab", "accurate"), b("Swipe", "slash", "aggressive"), b("Fend", "crush", "defensive")],
    unarmed: [b("Punch", "crush", "accurate"), b("Kick", "crush", "aggressive"), b("Block", "crush", "defensive")],
};

/** Name patterns, checked in order: "dragon 2h sword" before swords, "keris partisan" before daggers, "dragon sword" (a stab sword) before other swords. */
const NAMED: [RegExp, MeleeCategory][] = [
    [/whip|tentacle/, "whip"],
    [/bludgeon/, "bludgeon"],
    [/claws/, "claw"],
    [/pickaxe/, "pickaxe"],
    [/scythe/, "scythe"],
    [/halberd/, "polearm"],
    [/partisan/, "partisan"],
    [/hasta|spear|lance/, "spear"],
    [/godsword|2h sword/, "2h sword"],
    [/axe$/, "axe"],
    [/mace|cudgel|macuahuitl/, "spiked"],
    [/warhammer|maul|hammers?$|temotli/, "blunt"],
    [/staff/, "staff"],
    [/dagger|fang|rapier|^dragon sword$|keris/, "stab sword"],
    [/sword|scimitar|arclight|emberlight|voidwaker|saeldor/, "slash sword"],
];

const BY_BEST: Record<MeleeType, MeleeCategory> = { stab: "stab sword", slash: "slash sword", crush: "blunt" };

/** A weapon's category by its (lower-case) name; anything unnamed goes by its best melee bonus. */
export function meleeCategory(name: string, best: MeleeType): MeleeCategory {
    return NAMED.find(([pattern]) => pattern.test(name))?.[1] ?? BY_BEST[best];
}

/** The button a freshly equipped weapon starts on: an aggressive one of its best type, else any aggressive, else controlled. */
export function defaultButton(buttons: StyleButton[], best: MeleeType): number {
    const picks = [
        (button: StyleButton) => button.kind === "aggressive" && button.type === best,
        (button: StyleButton) => button.kind === "aggressive",
        (button: StyleButton) => button.kind === "controlled",
    ];
    for (const pick of picks) {
        const index = buttons.findIndex(pick);
        if (index >= 0) return index;
    }
    return 0;
}

/** Invisible Attack and Strength levels a style adds (accurate +3 Attack, aggressive +3 Strength, controlled +1 each). */
export function styleLevels(kind: StyleKind): { attack: number; strength: number } {
    if (kind === "accurate") return { attack: 3, strength: 0 };
    if (kind === "aggressive") return { attack: 0, strength: 3 };
    if (kind === "controlled") return { attack: 1, strength: 1 };
    return { attack: 0, strength: 0 };
}
