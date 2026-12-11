import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats. */
export const TARGETS: DpsTarget[] = [
    {
        name: "Cerberus",
        source: "Cerberus#Combat info",
        hitpoints: 600, defence: 100, magic: 220, magicAttack: 50, size: 5,
        bonuses: { stab: 50, slash: 100, crush: 25, magic: 65, light: 100, standard: 100, heavy: 100 },
        weakness: { element: "water", severity: 40 },
        attributes: ["demon"],
    },
];
