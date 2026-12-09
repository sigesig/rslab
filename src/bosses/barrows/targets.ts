import type { DpsTarget } from "../../core/dps.js";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "Ahrim the Blighted",
        source: "Ahrim the Blighted",
        hitpoints: 100, defence: 100, magic: 100, magicAttack: 73, size: 1,
        bonuses: { stab: 103, slash: 85, crush: 117, magic: 73, light: 0, standard: 0, heavy: 0 },
        weakness: { element: "air", severity: 50 },
        attributes: ["spectral"],
    },
    {
        name: "Dharok the Wretched",
        source: "Dharok the Wretched",
        hitpoints: 100, defence: 100, magic: 1, magicAttack: -58, size: 1,
        bonuses: { stab: 252, slash: 250, crush: 244, magic: -11, light: 249, standard: 249, heavy: 249 },
        weakness: { element: "air", severity: 50 },
        attributes: ["spectral"],
    },
    {
        name: "Guthan the Infested",
        source: "Guthan the Infested",
        hitpoints: 100, defence: 100, magic: 1, magicAttack: -50, size: 1,
        bonuses: { stab: 259, slash: 257, crush: 241, magic: -11, light: 250, standard: 250, heavy: 250 },
        weakness: { element: "air", severity: 50 },
        attributes: ["spectral"],
    },
    {
        name: "Karil the Tainted",
        source: "Karil the Tainted",
        hitpoints: 100, defence: 100, magic: 1, magicAttack: -26, size: 1,
        bonuses: { stab: 79, slash: 71, crush: 90, magic: 106, light: 100, standard: 100, heavy: 100 },
        weakness: { element: "air", severity: 50 },
        attributes: ["spectral"],
    },
    {
        name: "Torag the Corrupted",
        source: "Torag the Corrupted",
        hitpoints: 100, defence: 100, magic: 1, magicAttack: -33, size: 1,
        bonuses: { stab: 221, slash: 235, crush: 222, magic: 0, light: 221, standard: 221, heavy: 221 },
        weakness: { element: "air", severity: 50 },
        attributes: ["spectral"],
    },
    {
        name: "Verac the Defiled",
        source: "Verac the Defiled",
        hitpoints: 100, defence: 100, magic: 1, magicAttack: -42, size: 1,
        bonuses: { stab: 227, slash: 230, crush: 221, magic: 0, light: 225, standard: 225, heavy: 225 },
        weakness: { element: "air", severity: 50 },
        attributes: ["spectral"],
    },
];
