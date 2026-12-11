import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "Yama",
        source: "Yama#Normal (magic defence +60 while you use magic, -30 otherwise)",
        hitpoints: 2500, defence: 225, magic: 250, magicAttack: 100, size: 5,
        bonuses: { stab: 100, slash: 80, crush: 333, magic: -30, light: 333, standard: 220, heavy: 333 },
        weakness: { element: "water", severity: 50 },
        attributes: ["demon"],
        demonbaneShare: 1.2,
    },
    {
        name: "Yama (phase 3)",
        source: "Yama#Phase 3",
        hitpoints: 2500, defence: 225, magic: 250, magicAttack: 100, size: 5,
        bonuses: { stab: 135, slash: 108, crush: 449, magic: 81, light: 449, standard: 297, heavy: 449 },
        weakness: { element: "water", severity: 50 },
        attributes: ["demon"],
        demonbaneShare: 1.2,
    },
    {
        name: "Judge of Yama",
        source: "Judge of Yama",
        hitpoints: 400, defence: 150, magic: 250, magicAttack: 0, size: 3,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: 0, light: 0, standard: 0, heavy: 0 },
        weakness: { element: "water", severity: 15 },
        attributes: ["demon"],
    },
    {
        name: "Void Flare",
        source: "Void Flare",
        hitpoints: 140, defence: 100, magic: 200, magicAttack: 0, size: 2,
        bonuses: { stab: 0, slash: 0, crush: 0, magic: 0, light: 0, standard: 0, heavy: 0 },
        attributes: ["demon"],
        demonbaneShare: 2,
    },
];
