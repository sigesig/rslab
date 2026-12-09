import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "Phantom Muspah (ranged)",
        source: "Phantom Muspah#Ranged",
        hitpoints: 850, defence: 200, magic: 150, magicAttack: 280, size: 5,
        bonuses: { stab: 185, slash: 134, crush: 120, magic: 437, light: 56, standard: 56, heavy: 56 },
        weakness: { element: "air", severity: 65 },
        attributes: ["spectral"],
    },
    {
        name: "Phantom Muspah (melee)",
        source: "Phantom Muspah#Melee",
        hitpoints: 850, defence: 200, magic: 150, magicAttack: 280, size: 5,
        bonuses: { stab: 185, slash: 134, crush: 120, magic: 34, light: 261, standard: 261, heavy: 261 },
        weakness: { element: "air", severity: 65 },
        attributes: ["spectral"],
    },
    {
        name: "Phantom Muspah (shield)",
        source: "Phantom Muspah#Shielded",
        hitpoints: 75, defence: 200, magic: 180, magicAttack: 280, size: 5,
        bonuses: { stab: 185, slash: 134, crush: 120, magic: 437, light: 56, standard: 56, heavy: 56 },
        weakness: { element: "air", severity: 65 },
        attributes: ["spectral"],
    },
    {
        name: "Phantom Muspah (post-shield)",
        source: "Phantom Muspah#Post-shield",
        hitpoints: 850, defence: 200, magic: 179, magicAttack: 280, size: 5,
        bonuses: { stab: 185, slash: 134, crush: 120, magic: 437, light: 56, standard: 56, heavy: 56 },
        weakness: { element: "air", severity: 65 },
        attributes: ["spectral"],
    },
];
