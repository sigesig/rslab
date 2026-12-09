import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "The Leviathan",
        source: "The Leviathan#Post-quest",
        hitpoints: 900, defence: 250, magic: 160, magicAttack: 160, size: 7,
        bonuses: { stab: 260, slash: 190, crush: 230, magic: 280, light: 50, standard: 50, heavy: 25 },
    },
    {
        name: "The Leviathan (awakened)",
        source: "The Leviathan#Awakened",
        hitpoints: 2700, defence: 287, magic: 280, magicAttack: 160, size: 7,
        bonuses: { stab: 260, slash: 190, crush: 230, magic: 280, light: 50, standard: 50, heavy: 25 },
    },
];
