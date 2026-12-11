import type { DpsTarget } from "../../core/dps";

/** Wiki infobox: the Doom's combat stats are the same at every delve, only its hitpoints change. */
const HITPOINTS: [label: string, version: string, hitpoints: number][] = [
    ["delve 1", "Delve 1", 525],
    ["delve 2", "Delve 2", 550],
    ["delve 3", "Delve 3", 575],
    ["delve 4", "Delve 4", 600],
    ["delve 5", "Delve 5", 625],
    ["delve 6", "Delve 6", 650],
    ["delve 7", "Delve 7", 650],
    ["delve 8", "Delve 8", 675],
    ["deep delve", "Deep Delve", 625],
];

/** What the loadout builder measures DPS against: the wiki's infobox stats (version in `source`). */
export const TARGETS: DpsTarget[] = HITPOINTS.map(([label, version, hitpoints]) => ({
    name: `Doom of Mokhaiotl (${label})`,
    source: `Doom of Mokhaiotl#${version}`,
    hitpoints, defence: 90, magic: 275, magicAttack: 125, size: 5,
    bonuses: { stab: 300, slash: 300, crush: 60, magic: 160, light: 160, standard: 160, heavy: 160 },
    attributes: ["demon"],
}));
