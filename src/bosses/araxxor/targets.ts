import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "Araxxor",
        source: "Araxxor#In combat",
        hitpoints: 1020, defence: 135, magic: 190, magicAttack: 260, size: 7,
        bonuses: { stab: 160, slash: 75, crush: 15, magic: 237, light: 218, standard: 218, heavy: 218 },
        weakness: { element: "fire", severity: 50 },
    },
    {
        name: "Araxxor (enraged)",
        source: "Araxxor#Enraged",
        hitpoints: 1020, defence: 170, magic: 218, magicAttack: 260, size: 7,
        bonuses: { stab: 160, slash: 75, crush: 15, magic: 237, light: 218, standard: 218, heavy: 218 },
        weakness: { element: "fire", severity: 50 },
    },
];
