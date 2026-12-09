import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "Alchemical Hydra",
        source: "Alchemical Hydra#Serpentine",
        hitpoints: 1100, defence: 100, magic: 260, magicAttack: 45, size: 6,
        bonuses: { stab: 75, slash: 150, crush: 150, magic: 150, light: 45, standard: 45, heavy: 45 },
        weakness: { element: "earth", severity: 50 },
        attributes: ["dragon"],
    },
];
