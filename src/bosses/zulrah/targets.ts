import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "Zulrah (green, ranged)",
        source: "Zulrah#Serpentine",
        hitpoints: 500, defence: 300, magic: 300, magicAttack: 50, size: 5,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: -45, light: 50, standard: 50, heavy: 50 },
        weakness: { element: "fire", severity: 50 },
        damageCap: { limit: 50, low: 45, high: 50 },
    },
    {
        name: "Zulrah (red, melee)",
        source: "Zulrah#Magma",
        hitpoints: 500, defence: 300, magic: 300, magicAttack: 50, size: 5,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: 0, light: 300, standard: 300, heavy: 300 },
        weakness: { element: "fire", severity: 50 },
        damageCap: { limit: 50, low: 45, high: 50 },
    },
    {
        name: "Zulrah (blue, magic)",
        source: "Zulrah#Tanzanite",
        hitpoints: 500, defence: 300, magic: 300, magicAttack: 50, size: 5,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: 300, light: 0, standard: 0, heavy: 0 },
        weakness: { element: "fire", severity: 50 },
        damageCap: { limit: 50, low: 45, high: 50 },
    },
];
