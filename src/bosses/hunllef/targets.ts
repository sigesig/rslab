import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "Corrupted Hunllef",
        source: "Corrupted Hunllef",
        hitpoints: 1000, defence: 240, magic: 240, magicAttack: 90, size: 5,
        bonuses: { stab: 20, slash: 20, crush: 20, magic: 20, light: 20, standard: 20, heavy: 20 },
    },
    {
        name: "Crystalline Hunllef",
        source: "Crystalline Hunllef",
        hitpoints: 600, defence: 240, magic: 240, magicAttack: 76, size: 5,
        bonuses: { stab: 20, slash: 20, crush: 20, magic: 20, light: 20, standard: 20, heavy: 20 },
    },
];
