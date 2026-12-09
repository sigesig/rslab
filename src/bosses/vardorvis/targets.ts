import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "Vardorvis",
        source: "Vardorvis#Post-quest",
        hitpoints: 700, defence: 215, magic: 215, magicAttack: 0, size: 2,
        bonuses: { stab: 215, slash: 65, crush: 85, magic: 580, light: 580, standard: 580, heavy: 580 },
        weakness: { element: "fire", severity: 35 },
    },
    {
        name: "Vardorvis (awakened)",
        source: "Vardorvis#Awakened",
        hitpoints: 1400, defence: 268, magic: 215, magicAttack: 0, size: 2,
        bonuses: { stab: 215, slash: 65, crush: 85, magic: 580, light: 580, standard: 580, heavy: 580 },
        weakness: { element: "fire", severity: 35 },
    },
];
