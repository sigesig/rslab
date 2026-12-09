import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "The Hueycoatl",
        source: "The Hueycoatl#Normal",
        hitpoints: 2500, defence: 125, magic: 50, magicAttack: 200, size: 7,
        bonuses: { stab: 100, slash: 100, crush: 0, magic: 200, light: 350, standard: 350, heavy: 350 },
        weakness: { element: "earth", severity: 60 },
        attributes: ["dragon"],
    },
    {
        name: "Hueycoatl tail",
        source: "The Hueycoatl#Normal",
        hitpoints: 300, defence: 125, magic: 50, magicAttack: 200, size: 5,
        bonuses: { stab: 100, slash: 100, crush: 0, magic: 200, light: 350, standard: 350, heavy: 350 },
        weakness: { element: "earth", severity: 60 },
        attributes: ["dragon"],
    },
];
