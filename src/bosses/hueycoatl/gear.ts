import type { GearSetup, PouchRune } from "../../site/gear";

/** The wiki's {{Rune pouch}}: thralls and Death Charge. */
const POUCH: PouchRune[] = ["Blood rune", "Fire rune", "Aether rune", "Death rune"];

const SOURCE = "The Hueycoatl/Strategies#Equipment";
const PRAYER = "Prayer potion(4)";
const FOOD = "Shark";

/** The wiki's inventory: a boost, prayer, a multi-hit crush weapon for the capped tail and specs, food for the rest. */
const inventory = (boost: string, tail: (string | null)[], specs: (string | null)[]): (string | null)[] => {
    const start = [boost, "Prayer regeneration potion(4)", PRAYER, PRAYER, PRAYER, ...tail, ...specs];
    const end = ["Holy wrench", "Anglerfish", "Book of the Dead", "Divine rune pouch"];
    const food = Array<string>(28 - start.length - end.length).fill(FOOD);
    return [...start, ...food, ...end];
};

/**
 * The OSRS wiki's Hueycoatl melee setups (its Recommended equipment rows, best to cheapest) with the wiki's inventory:
 * crush throughout, since crush as your best attack bonus lifts the tail's damage cap from 4 to 9.
 */
export const GEAR: GearSetup[] = [
    {
        key: "budget",
        name: "Budget melee",
        tier: "budget",
        source: SOURCE,
        worn: {
            head: "Helm of neitiznot",
            cape: "Fire cape",
            neck: "Amulet of glory",
            ammo: "Rada's blessing 2",
            weapon: "Sarachnis cudgel",
            body: "Fighter torso",
            shield: "Dragon defender",
            legs: "Obsidian platelegs",
            hands: "Barrows gloves",
            feet: "Dragon boots",
            ring: "Berserker ring (i)",
        },
        inventory: inventory("Super combat potion(4)", ["Torag's hammers"], ["Dragon mace"]),
        pouch: POUCH,
    },
    {
        key: "mid",
        name: "Mid melee",
        tier: "mid",
        source: SOURCE,
        worn: {
            head: "Neitiznot faceguard",
            cape: "Infernal cape",
            neck: "Amulet of torture",
            ammo: "Rada's blessing 4",
            weapon: "Abyssal bludgeon",
            body: "Bandos chestplate",
            legs: "Bandos tassets",
            hands: "Barrows gloves",
            feet: "Primordial boots",
            ring: "Berserker ring (i)",
        },
        inventory: inventory("Super combat potion(4)", ["Glacial temotli"], ["Dragon claws", "Ursine chainmace"]),
        pouch: POUCH,
    },
    {
        key: "max",
        name: "Max melee (Blood moon tail switch)",
        tier: "max",
        source: SOURCE,
        worn: {
            head: "Inquisitor's great helm",
            cape: "Infernal cape",
            neck: "Amulet of rancour",
            ammo: "Rada's blessing 4",
            weapon: "Dragon hunter lance",
            body: "Inquisitor's hauberk",
            shield: "Avernic defender",
            legs: "Inquisitor's plateskirt",
            hands: "Ferocious gloves",
            feet: "Avernic treads (max)",
            ring: "Ultor ring",
        },
        inventory: inventory(
            "Divine super combat potion(4)",
            ["Dual macuahuitl", "Blood moon helm", "Blood moon chestplate", "Blood moon tassets"],
            ["Dragon claws", "Ursine chainmace"],
        ),
        pouch: POUCH,
    },
];
