import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "Tormented Demon",
        source: "Tormented Demon#1",
        hitpoints: 600, defence: 150, magic: 255, magicAttack: 300, size: 3,
        bonuses: { stab: 75, slash: 175, crush: 68, magic: 5, light: 140, standard: 150, heavy: 90 },
        weakness: { element: "water", severity: 30 },
        attributes: ["demon"],
    },
];
