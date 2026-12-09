import type { DpsTarget } from "../../core/dps.js";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "Vorkath",
        source: "Vorkath#Post-quest",
        hitpoints: 750, defence: 214, magic: 150, magicAttack: 150, size: 7,
        bonuses: { stab: 26, slash: 108, crush: 108, magic: 240, light: 26, standard: 26, heavy: 26 },
        weakness: { element: "fire", severity: 40 },
        attributes: ["dragon", "undead", "fiery"],
    },
];
