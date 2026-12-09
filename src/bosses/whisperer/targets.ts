import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "The Whisperer",
        source: "The Whisperer#Post-quest",
        hitpoints: 900, defence: 250, magic: 180, magicAttack: 190, size: 3,
        bonuses: { stab: 180, slash: 300, crush: 220, magic: 10, light: 300, standard: 300, heavy: 300 },
        weakness: { element: "earth", severity: 60 },
    },
    {
        name: "The Whisperer (awakened)",
        source: "The Whisperer#Awakened",
        hitpoints: 2700, defence: 300, magic: 225, magicAttack: 190, size: 3,
        bonuses: { stab: 180, slash: 300, crush: 220, magic: 10, light: 300, standard: 300, heavy: 300 },
        weakness: { element: "earth", severity: 60 },
    },
];
