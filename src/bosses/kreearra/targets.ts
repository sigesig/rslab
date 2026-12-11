import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "Kree'arra",
        source: "Kree'arra",
        hitpoints: 255, defence: 260, magic: 200, magicAttack: 0, size: 5,
        bonuses: { stab: 180, slash: 180, crush: 180, magic: 200, light: 200, standard: 200, heavy: 200 },
        weakness: { element: "air", severity: 30 },
    },
    {
        name: "Flight Kilisa",
        source: "Flight Kilisa",
        hitpoints: 133, defence: 175, magic: 50, magicAttack: 0, size: 2,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: 0, light: 0, standard: 0, heavy: 0 },
        weakness: { element: "air", severity: 30 },
    },
    {
        name: "Wingman Skree",
        source: "Wingman Skree",
        hitpoints: 121, defence: 160, magic: 150, magicAttack: 0, size: 2,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: 0, light: 0, standard: 0, heavy: 0 },
        weakness: { element: "air", severity: 30 },
    },
    {
        name: "Flockleader Geerin",
        source: "Flockleader Geerin",
        hitpoints: 132, defence: 175, magic: 50, magicAttack: 0, size: 2,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: 0, light: 0, standard: 0, heavy: 0 },
        weakness: { element: "air", severity: 30 },
    },
];
