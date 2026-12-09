import type { GearSetup } from "../../site/gear";

const SUPPLIES = (restores: number, sharks: number, karambwans: number): string[] => [
    "Anti-venom+(4)",
    "Bastion potion(4)",
    ...Array<string>(restores).fill("Super restore(4)"),
    ...Array<string>(sharks).fill("Shark"),
    ...Array<string>(karambwans).fill("Cooked karambwan"),
];

/**
 * Zulrah setups from the wiki's Zulrah/Strategies page, cheapest first. Budget and mid take their items
 * from the equipment tables' cheaper columns; max and ranged only are the page's inventory setups.
 * Hybrid kits keep a slot free: a staff and book going back to a two-handed bow need one.
 */
export const GEAR: GearSetup[] = [
    {
        key: "budget",
        name: "Blowpipe + trident",
        tier: "budget",
        source: "Zulrah/Strategies#Equipment",
        worn: {
            head: "Saradomin coif",
            cape: "Ava's accumulator",
            neck: "Amulet of glory(4)",
            weapon: "Toxic blowpipe",
            body: "Black d'hide body",
            legs: "Black d'hide chaps",
            hands: "Barrows gloves",
            feet: "Saradomin d'hide boots",
            ring: "Ring of recoil",
        },
        inventory: [
            "Trident of the swamp", "Mystic robe top", "Mystic robe bottom", "Imbued saradomin cape",
            "Mage's book", "Ring of recoil",
            ...SUPPLIES(3, 11, 5),
            null,
        ],
    },
    {
        key: "mid",
        name: "Bow of Faerdhinen + trident",
        tier: "mid",
        source: "Zulrah/Strategies#Equipment",
        worn: {
            head: "Crystal helm",
            cape: "Ava's assembler",
            neck: "Necklace of anguish",
            weapon: "Bow of faerdhinen",
            body: "Crystal body",
            legs: "Crystal legs",
            hands: "Barrows gloves",
            feet: "Pegasian boots",
            ring: "Ring of suffering (i)",
        },
        inventory: [
            "Trident of the swamp", "Ahrim's robetop", "Ahrim's robeskirt", "Occult necklace",
            "Imbued saradomin cape", "Mage's book",
            ...SUPPLIES(4, 9, 6),
            null,
        ],
    },
    {
        key: "ranged",
        name: "Ranged only",
        tier: "mid",
        source: "Zulrah/Strategies#Inventory Setups",
        worn: {
            head: "Crystal helm",
            cape: "Ava's assembler",
            neck: "Necklace of anguish",
            weapon: "Bow of faerdhinen",
            body: "Crystal body",
            legs: "Crystal legs",
            hands: "Zaryte vambraces",
            feet: "Pegasian boots",
            ring: "Ring of suffering (i)",
        },
        inventory: [...SUPPLIES(5, 12, 8), "Bastion potion(4)"],
    },
    {
        key: "max",
        name: "Max",
        tier: "max",
        source: "Zulrah/Strategies#Inventory Setups",
        worn: {
            head: "Masori mask (f)",
            cape: "Dizana's quiver",
            neck: "Necklace of rupture",
            ammo: "Dragon arrow",
            weapon: "Twisted bow",
            body: "Masori body (f)",
            legs: "Masori chaps (f)",
            hands: "Zaryte vambraces",
            feet: "Avernic treads (max)",
            ring: "Ring of suffering (i)",
        },
        inventory: [
            "Tumeken's shadow", "Ancestral robe top", "Ancestral robe bottom", "Occult necklace",
            "Confliction gauntlets",
            ...SUPPLIES(4, 10, 7),
        ],
    },
];
