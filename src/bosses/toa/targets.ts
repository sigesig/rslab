import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "Akkha",
        source: "Akkha",
        hitpoints: 400, defence: 80, magic: 100, magicAttack: 115, size: 3,
        bonuses: { stab: 60, slash: 120, crush: 120, magic: 10, light: 60, standard: 60, heavy: 60 },
        raid: "toa",
    },
    {
        name: "Ba-Ba",
        source: "Ba-Ba",
        hitpoints: 380, defence: 80, magic: 100, magicAttack: 0, size: 5,
        bonuses: { stab: 80, slash: 160, crush: 240, magic: 280, light: 200, standard: 200, heavy: 120 },
        raid: "toa",
    },
    {
        name: "Kephri (shielded)",
        source: "Kephri#Shielded",
        hitpoints: 150, defence: 80, magic: 125, magicAttack: 125, size: 5,
        bonuses: { stab: 60, slash: 300, crush: 100, magic: 200, light: 300, standard: 300, heavy: 300 },
        weakness: { element: "fire", severity: 40 },
        attributes: ["kalphite"],
        raid: "toa",
    },
    {
        name: "Zebak",
        source: "Zebak#Normal",
        hitpoints: 580, defence: 70, magic: 100, magicAttack: 215, size: 9,
        bonuses: { stab: 160, slash: 160, crush: 260, magic: 200, light: 110, standard: 110, heavy: 110 },
        raid: "toa",
    },
    {
        name: "Warden (phase 3)",
        source: "Tumeken's Warden#Damaged",
        hitpoints: 880, defence: 150, magic: 150, magicAttack: 230, size: 5,
        bonuses: { stab: 40, slash: 40, crush: 20, magic: 20, light: 20, standard: 20, heavy: 20 },
        weakness: { element: "earth", severity: 50 },
        raid: "toa",
    },
    {
        name: "Warden core (phase 2)",
        source: "Tumeken's Warden#Active",
        hitpoints: 140, defence: 100, magic: 190, magicAttack: 225, size: 5,
        bonuses: { stab: 70, slash: 70, crush: 70, magic: -30, light: 70, standard: 70, heavy: 70 },
        weakness: { element: "earth", severity: 50 },
        raid: "toa",
    },
];
