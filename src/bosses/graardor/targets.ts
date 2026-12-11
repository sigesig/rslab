import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats. */
export const TARGETS: DpsTarget[] = [
    {
        name: "General Graardor",
        source: "General Graardor",
        hitpoints: 255, defence: 250, magic: 80, magicAttack: 0, size: 4,
        bonuses: { stab: 90, slash: 90, crush: 90, magic: 298, light: 90, standard: 90, heavy: 90 },
        weakness: { element: "earth", severity: 40 },
    },
    {
        name: "Sergeant Strongstack",
        source: "Sergeant Strongstack",
        hitpoints: 128, defence: 125, magic: 50, magicAttack: 0, size: 1,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: 0, light: 0, standard: 0, heavy: 0 },
    },
    {
        name: "Sergeant Steelwill",
        source: "Sergeant Steelwill",
        hitpoints: 127, defence: 150, magic: 150, magicAttack: 0, size: 1,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: 0, light: 0, standard: 0, heavy: 0 },
    },
    {
        name: "Sergeant Grimspike",
        source: "Sergeant Grimspike",
        hitpoints: 146, defence: 132, magic: 50, magicAttack: 0, size: 1,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: 0, light: 0, standard: 0, heavy: 0 },
    },
];
