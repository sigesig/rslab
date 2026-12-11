import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "K'ril Tsutsaroth",
        source: "K'ril Tsutsaroth",
        hitpoints: 255, defence: 270, magic: 200, magicAttack: 0, size: 5,
        bonuses: { stab: 70, slash: 80, crush: 80, magic: 80, light: 80, standard: 80, heavy: 80 },
        attributes: ["demon"],
        weakness: { element: "water", severity: 30 },
    },
    {
        name: "Tstanon Karlak",
        source: "Tstanon Karlak",
        hitpoints: 142, defence: 125, magic: 50, magicAttack: 0, size: 3,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: -5, light: 0, standard: 0, heavy: 0 },
        attributes: ["demon"],
        weakness: { element: "water", severity: 40 },
    },
    {
        name: "Zakl'n Gritch",
        source: "Zakl'n Gritch",
        hitpoints: 150, defence: 127, magic: 50, magicAttack: 0, size: 2,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: -5, light: 0, standard: 0, heavy: 0 },
        attributes: ["demon"],
        weakness: { element: "water", severity: 40 },
    },
    {
        name: "Balfrug Kreeyath",
        source: "Balfrug Kreeyath",
        hitpoints: 161, defence: 153, magic: 150, magicAttack: 0, size: 3,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: 10, light: 0, standard: 0, heavy: 0 },
        attributes: ["demon"],
        weakness: { element: "water", severity: 25 },
    },
];
