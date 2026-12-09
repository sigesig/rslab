import type { GearSetup, PouchRune } from "../../site/gear";

/** The wiki's {{Rune pouch}} (a divine one) for both modes. */
const POUCH: PouchRune[] = ["Death rune", "Chaos rune", "Soul rune", "Air rune"];

const EQUIPMENT = "The Leviathan/Strategies#Equipment";

/** The wiki's normal-mode inventory: enrage weapons, teleports, prayer, ranging boosts, food, spellbook runes. */
function inventory(first: (string | null)[], boost: string): (string | null)[] {
    const slots = [
        ...first,
        "Ring of shadows",
        "Teleport to house",
        ...Array.from({ length: 4 }, () => "Prayer potion(4)"),
        boost,
        boost,
        "Anglerfish",
        "Anglerfish",
        ...Array.from({ length: 15 }, () => "Shark"),
        "Divine rune pouch",
    ];
    return slots.slice(0, 28);
}

/**
 * Rows of the wiki's ranged {{Recommended equipment}} table (best first), one setup per budget, and its
 * Tumeken's shadow table. Ascension crossbows (its first weapon row) are newer than this cache, so the top
 * setup starts from the second row: the Zaryte crossbow with ruby dragon bolts and a blowpipe for the enrage.
 */
export const GEAR: GearSetup[] = [
    {
        key: "max-zcb",
        name: "Zaryte crossbow",
        tier: "max",
        source: EQUIPMENT,
        worn: {
            head: "Masori mask (f)",
            cape: "Dizana's quiver",
            neck: "Necklace of rupture",
            ammo: "Ruby dragon bolts (e)",
            weapon: "Zaryte crossbow",
            body: "Masori body (f)",
            shield: "Twisted buckler",
            legs: "Masori chaps (f)",
            hands: "Zaryte vambraces",
            feet: "Avernic treads (max)",
            ring: "Venator ring",
        },
        inventory: inventory(["Webweaver bow", "Toxic blowpipe"], "Divine ranging potion(4)"),
        pouch: POUCH,
    },
    {
        key: "max-tbow",
        name: "Twisted bow",
        tier: "max",
        source: EQUIPMENT,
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
            ring: "Venator ring",
        },
        inventory: inventory(["Webweaver bow", "Toxic blowpipe"], "Divine ranging potion(4)"),
        pouch: POUCH,
    },
    {
        key: "max-shadow",
        name: "Tumeken's shadow",
        tier: "max",
        source: "The Leviathan/Strategies#Equipment (Mage)",
        worn: {
            head: "Ancestral hat",
            cape: "Imbued saradomin cape",
            neck: "Occult necklace",
            ammo: "Rada's blessing 4",
            weapon: "Tumeken's shadow",
            body: "Ancestral robe top",
            legs: "Ancestral robe bottom",
            hands: "Confliction gauntlets",
            feet: "Avernic treads (max)",
            ring: "Magus ring",
        },
        inventory: inventory(["Volatile nightmare staff", null], "Divine magic potion(4)"),
        pouch: POUCH,
    },
    {
        key: "mid-bowfa",
        name: "Bow of Faerdhinen",
        tier: "mid",
        source: EQUIPMENT,
        worn: {
            head: "Crystal helm",
            cape: "Ava's assembler",
            neck: "Necklace of anguish",
            ammo: "Dragon arrow",
            weapon: "Bow of faerdhinen",
            body: "Crystal body",
            legs: "Crystal legs",
            hands: "Barrows gloves",
            feet: "Pegasian boots",
            ring: "Archers ring (i)",
        },
        inventory: inventory(["Toxic blowpipe", null], "Ranging potion(4)"),
        pouch: POUCH,
    },
    {
        key: "mid-dcb",
        name: "Dragon crossbow",
        tier: "mid",
        source: EQUIPMENT,
        worn: {
            head: "Karil's coif",
            cape: "Ava's assembler",
            neck: "Necklace of anguish",
            ammo: "Ruby dragon bolts (e)",
            weapon: "Dragon crossbow",
            body: "Karil's leathertop",
            shield: "Odium ward",
            legs: "Karil's leatherskirt",
            hands: "Barrows gloves",
            feet: "Pegasian boots",
            ring: "Archers ring (i)",
        },
        inventory: inventory(["Toxic blowpipe", null], "Ranging potion(4)"),
        pouch: POUCH,
    },
    {
        key: "budget",
        name: "Rune crossbow",
        tier: "budget",
        source: EQUIPMENT,
        worn: {
            head: "Ancient coif",
            cape: "Ava's accumulator",
            neck: "Amulet of fury",
            ammo: "Ruby bolts (e)",
            weapon: "Rune crossbow",
            body: "Black d'hide body",
            shield: "Odium ward",
            legs: "Black d'hide chaps",
            hands: "Ancient bracers",
            feet: "Ancient d'hide boots",
            ring: "Ring of suffering (i)",
        },
        inventory: inventory([null, null], "Ranging potion(4)"),
        pouch: POUCH,
    },
];
