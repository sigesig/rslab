import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats. */
export const TARGETS: DpsTarget[] = [
    {
        name: "Commander Zilyana",
        source: "Commander Zilyana",
        hitpoints: 255, defence: 300, magic: 300, magicAttack: 200, size: 2,
        bonuses: { stab: 100, slash: 100, crush: 100, magic: 100, light: 100, standard: 100, heavy: 75 },
    },
    {
        name: "Starlight",
        source: "Starlight",
        hitpoints: 160, defence: 120, magic: 125, magicAttack: 0, size: 2,
        bonuses: { stab: 12, slash: 14, crush: 13, magic: 5, light: 13, standard: 13, heavy: 13 },
    },
    {
        name: "Growler",
        source: "Growler",
        hitpoints: 146, defence: 120, magic: 150, magicAttack: 0, size: 3,
        bonuses: { stab: 12, slash: 14, crush: 14, magic: 18, light: 5, standard: 5, heavy: 5 },
    },
    {
        name: "Bree",
        source: "Bree",
        hitpoints: 162, defence: 130, magic: 80, magicAttack: 0, size: 2,
        bonuses: { stab: 12, slash: 14, crush: 14, magic: 18, light: 5, standard: 5, heavy: 5 },
    },
];
