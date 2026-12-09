import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "TzTok-Jad",
        source: "TzTok-Jad",
        hitpoints: 250, defence: 480, magic: 480, magicAttack: 60, size: 5,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: 0, light: 0, standard: 0, heavy: 0 },
        weakness: { element: "water", severity: 40 },
    },
];
