import type { GearSetup, PouchRune } from "../../site/gear";

/** The wiki's {{Rune pouch}}: thralls and Death Charge. */
const POUCH: PouchRune[] = ["Blood rune", "Fire rune", "Aether rune", "Death rune"];

const EQUIPMENT = "The Whisperer/Strategies#Equipment";

/**
 * The wiki's inventory: the blackstone fragment, anglerfish to overheal, a fast ranged weapon for the lost
 * souls, food, prayer, teleports. Zorya's tome (its special weapon) is newer than this cache, so its slot
 * holds the toxic blowpipe, the table's other special weapon.
 */
function inventory(souls: string): (string | null)[] {
    return [
        "Blackstone fragment",
        "Anglerfish",
        "Anglerfish",
        "Anglerfish",
        souls,
        "Shark",
        "Shark",
        "Shark",
        "Toxic blowpipe",
        ...Array.from({ length: 13 }, () => "Prayer potion(4)"),
        "Super restore(4)",
        "Book of the dead",
        "Saturated heart",
        "Divine rune pouch",
        "Ring of shadows",
        "Explorer's ring 4",
    ];
}

/**
 * Rows of the wiki's magic {{Recommended equipment}} table (magic is the style it recommends: high
 * ranged defence, +10 magic defence), one setup per budget. Earth-spell setups are left out: the engine's
 * spellbooks have no earth spells to autocast.
 */
export const GEAR: GearSetup[] = [
    {
        key: "max-shadow",
        name: "Tumeken's shadow",
        tier: "max",
        source: EQUIPMENT,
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
        inventory: inventory("Venator bow"),
        pouch: POUCH,
    },
    {
        key: "mid-sang",
        name: "Sanguinesti staff",
        tier: "mid",
        source: EQUIPMENT,
        worn: {
            head: "Virtus mask",
            cape: "Imbued saradomin cape",
            neck: "Occult necklace",
            ammo: "Peaceful blessing",
            weapon: "Sanguinesti staff",
            body: "Virtus robe top",
            shield: "Arcane spirit shield",
            legs: "Virtus robe bottom",
            hands: "Tormented bracelet",
            feet: "Eternal boots",
            ring: "Lightbearer",
        },
        inventory: inventory("Venator bow"),
        pouch: POUCH,
    },
    {
        key: "budget-trident",
        name: "Trident of the swamp",
        tier: "budget",
        source: EQUIPMENT,
        worn: {
            head: "Ahrim's hood",
            cape: "Imbued saradomin cape",
            neck: "Occult necklace",
            ammo: "Peaceful blessing",
            weapon: "Trident of the swamp",
            body: "Ahrim's robetop",
            shield: "Mage's book",
            legs: "Ahrim's robeskirt",
            hands: "Barrows gloves",
            feet: "Infinity boots",
            ring: "Seers ring (i)",
        },
        inventory: inventory("Rune thrownaxe"),
        pouch: POUCH,
    },
];
