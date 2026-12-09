import type { DpsTarget } from "../../core/dps";

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = [
    {
        name: "Duke Sucellus",
        source: "Duke Sucellus#Awake",
        hitpoints: 485, defence: 275, magic: 310, magicAttack: 150, size: 7,
        bonuses: { stab: 255, slash: 45, crush: 190, magic: 440, light: 320, standard: 320, heavy: 320 },
        attributes: ["demon"],
        demonbaneShare: 0.7,
    },
    {
        name: "Duke Sucellus (awakened)",
        source: "Duke Sucellus#Awake",
        hitpoints: 1697, defence: 316, magic: 465, magicAttack: 150, size: 7,
        bonuses: { stab: 255, slash: 65, crush: 190, magic: 440, light: 320, standard: 320, heavy: 320 },
        attributes: ["demon"],
        demonbaneShare: 0.7,
    },
];
