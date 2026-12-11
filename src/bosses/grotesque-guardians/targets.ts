import type { DpsTarget } from "../../core/dps";

const ZERO = { stab: 0, slash: 0, crush: 0, magic: 0, light: 0, standard: 0, heavy: 0 };

/**
 * What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). Dusk takes only
 * melee and Dawn only ranged, magic and halberds, which the builder doesn't model: read Dusk's rows for melee and
 * Dawn's for the rest.
 */
export const TARGETS: DpsTarget[] = [
    {
        name: "Dusk",
        source: "Dusk#First form",
        hitpoints: 450, defence: 100, magic: 140, magicAttack: 140, size: 4,
        bonuses: ZERO,
        weakness: { element: "earth", severity: 40 },
    },
    {
        name: "Dusk (second form)",
        source: "Dusk#Second form",
        hitpoints: 450, defence: 150, magic: 250, magicAttack: 250, size: 6,
        bonuses: ZERO,
        weakness: { element: "earth", severity: 40 },
    },
    {
        name: "Dawn",
        source: "Dawn",
        hitpoints: 450, defence: 100, magic: 100, magicAttack: 100, size: 4,
        bonuses: { ...ZERO, magic: 80 },
        weakness: { element: "earth", severity: 70 },
    },
];
