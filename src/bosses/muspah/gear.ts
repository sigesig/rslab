import type { GearSetup, PouchRune } from "../../site/gear";

/** The wiki's {{Rune pouch}}. */
const POUCH: PouchRune[] = ["Blood rune", "Fire rune", "Cosmic rune", "Soul rune"];

/**
 * Phantom Muspah setups from the wiki's Phantom Muspah/Strategies page: ranged worn for its ranged and
 * shielded forms, magic in the pack for its melee form (the page's Magic & Ranged setup), and a
 * ranged-only budget kit from its Ranged setup. Worn items come from the recommended equipment tables
 * (max from the first column, cheaper tiers from later ones). The sim models no special attacks, so the
 * spec weapons and Surge potions are left out and the Saturated heart is a Divine magic potion.
 * Enchanted sapphire bolts are there for the prayer shield, as the page recommends.
 * Hybrid kits keep a slot free for the shield or book a two-handed weapon pushes off.
 */
export const GEAR: GearSetup[] = [
    {
        key: "budget",
        name: "Rune crossbow, ranged only",
        tier: "budget",
        source: "Phantom Muspah/Strategies#Equipment",
        worn: {
            head: "Guthix coif",
            cape: "Ava's accumulator",
            neck: "Amulet of glory(4)",
            ammo: "Ruby bolts (e)",
            weapon: "Rune crossbow",
            body: "Guthix d'hide body",
            shield: "Odium ward",
            legs: "Guthix chaps",
            hands: "Barrows gloves",
            feet: "Guthix d'hide boots",
            ring: "Archers ring (i)",
        },
        inventory: [
            "Ranging potion(4)",
            ...Array<string>(4).fill("Prayer potion(4)"),
            ...Array<string>(20).fill("Manta ray"),
            "Ring of shadows",
            "Teleport to house",
            "Sapphire bolts (e)",
        ],
    },
    {
        key: "mid",
        name: "Bow of Faerdhinen + Sanguinesti staff",
        tier: "mid",
        source: "Phantom Muspah/Strategies#Equipment",
        worn: {
            head: "Crystal helm",
            cape: "Ava's assembler",
            neck: "Necklace of anguish",
            weapon: "Bow of faerdhinen",
            body: "Crystal body",
            legs: "Crystal legs",
            hands: "Barrows gloves",
            feet: "Pegasian boots",
            ring: "Venator ring",
        },
        inventory: [
            "Sanguinesti staff", "Ahrim's hood", "Ahrim's robetop", "Ahrim's robeskirt",
            "Occult necklace", "Imbued saradomin cape", "Mage's book", "Tormented bracelet",
            "Divine ranging potion(4)", "Divine magic potion(4)",
            ...Array<string>(4).fill("Super restore(4)"),
            ...Array<string>(10).fill("Anglerfish"),
            "Book of the Dead",
            "Ring of shadows",
            null,
            null,
        ],
    },
    {
        key: "max",
        name: "Twisted bow + Tumeken's shadow",
        tier: "max",
        source: "Phantom Muspah/Strategies#Inventory",
        worn: {
            head: "Masori mask (f)",
            cape: "Dizana's quiver",
            neck: "Necklace of rupture",
            ammo: "Sapphire dragon bolts (e)",
            weapon: "Twisted bow",
            body: "Masori body (f)",
            legs: "Masori chaps (f)",
            hands: "Zaryte vambraces",
            feet: "Avernic treads (max)",
            ring: "Venator ring",
        },
        inventory: [
            "Tumeken's shadow", "Ancestral hat", "Ancestral robe top", "Ancestral robe bottom",
            "Occult necklace", "Imbued saradomin cape", "Confliction gauntlets", "Magus ring",
            "Zaryte crossbow", "Twisted buckler", "Divine bastion potion(4)", "Divine bastion potion(4)",
            "Super restore(4)", "Super restore(4)", "Super restore(4)", "Divine magic potion(4)",
            ...Array<string>(6).fill("Anglerfish"),
            null,
            null,
            "Desert amulet 4",
            "Ring of shadows",
            "Book of the Dead",
            "Divine rune pouch",
        ],
        pouch: POUCH,
    },
];
