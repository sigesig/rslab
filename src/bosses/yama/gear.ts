import type { GearSetup, PouchRune } from "../../site/gear";

/** The wiki's {{Rune pouch}}: thralls, Death Charge, Mark of Darkness and Dark Demonbane (fire runes ride loose). */
const MAX_POUCH: PouchRune[] = ["Aether rune", "Fire rune", "Death rune", "Blood rune"];
const LEARNER_POUCH: PouchRune[] = ["Cosmic rune", "Soul rune", "Death rune", "Blood rune"];

const RESTORE = "Super restore(4)";
const SANFEW = "Sanfew serum(4)";
const FOOD = "Anglerfish";
const SOURCE = "Yama/Strategies#Inventory setups";

/**
 * The OSRS wiki's Yama setups: its Learner (Mage), Melee and Mage, Max Mage and Melee inventory setups, plus a
 * budget melee setup from the cheaper rows of its Recommended equipment table (Arclight, moon armour) carrying
 * the learner's inventory.
 */
export const GEAR: GearSetup[] = [
    {
        key: "learner-mage",
        name: "Learner mage (purging staff)",
        tier: "budget",
        source: SOURCE,
        worn: {
            head: "Blue Moon helm",
            cape: "Imbued Saradomin cape",
            neck: "Occult necklace",
            ammo: "Rada's blessing 3",
            weapon: "Purging staff",
            body: "Blue Moon chestplate",
            shield: "Mage's book",
            legs: "Blue Moon tassets",
            hands: "Tormented bracelet",
            feet: "Infinity boots",
            ring: "Seers ring (i)",
        },
        inventory: [
            "Accursed sceptre", RESTORE, RESTORE, "Antidote++(4)",
            "Zombie axe", "Saradomin brew(4)", "Saradomin brew(4)", FOOD,
            FOOD, "Cooked karambwan", FOOD, "Cooked karambwan",
            FOOD, "Cooked karambwan", FOOD, "Cooked karambwan",
            FOOD, "Cooked karambwan", FOOD, "Cooked karambwan",
            FOOD, "Cooked karambwan", FOOD, "Cooked karambwan",
            "Book of the Dead", "Divine rune pouch", "Teleport to house", "Fire rune",
        ],
        pouch: LEARNER_POUCH,
    },
    {
        key: "budget-melee",
        name: "Budget melee (Arclight)",
        tier: "budget",
        source: "Yama/Strategies#Equipment",
        worn: {
            head: "Blood Moon helm",
            cape: "Fire cape",
            neck: "Amulet of fury",
            ammo: "Rada's blessing 3",
            weapon: "Arclight",
            body: "Blood Moon chestplate",
            shield: "Dragon defender",
            legs: "Blood Moon tassets",
            hands: "Barrows gloves",
            feet: "Dragon boots",
            ring: "Berserker ring (i)",
        },
        inventory: [
            "Purging staff", "Occult necklace", "Super combat potion(4)", SANFEW,
            "Bandos godsword", "Dragon claws", RESTORE, RESTORE,
            "Saradomin godsword", FOOD, RESTORE, FOOD,
            FOOD, FOOD, FOOD, FOOD,
            FOOD, FOOD, FOOD, FOOD,
            FOOD, FOOD, FOOD, FOOD,
            "Book of the Dead", "Divine rune pouch", "Teleport to house", "Fire rune",
        ],
        pouch: LEARNER_POUCH,
    },
    {
        key: "melee-mage",
        name: "Melee then mage",
        tier: "mid",
        source: SOURCE,
        worn: {
            head: "Torva full helm",
            cape: "Infernal cape",
            neck: "Amulet of rancour",
            ammo: "Rada's blessing 4",
            weapon: "Emberlight",
            body: "Oathplate chest",
            shield: "Avernic defender",
            legs: "Oathplate legs",
            hands: "Ferocious gloves",
            feet: "Avernic treads (max)",
            ring: "Ultor ring",
        },
        inventory: [
            "Tumeken's shadow", "Confliction gauntlets", "Ancestral robe bottom", "Imbued Saradomin cape",
            "Occult necklace", "Ancestral robe top", "Ancestral hat", "Magus ring",
            "Purging staff", "Saradomin godsword", "Saturated heart", SANFEW,
            "Elder maul", "Soulflame horn", "Divine super combat potion(4)", RESTORE,
            FOOD, FOOD, FOOD, RESTORE,
            FOOD, FOOD, FOOD, FOOD,
            FOOD, "Book of the Dead", "Teleport to house", "Divine rune pouch",
        ],
        pouch: MAX_POUCH,
    },
    {
        key: "max-mage",
        name: "Max mage",
        tier: "max",
        source: SOURCE,
        worn: {
            head: "Ancestral hat",
            cape: "Imbued Saradomin cape",
            neck: "Occult necklace",
            ammo: "Rada's blessing 4",
            weapon: "Purging staff",
            body: "Ancestral robe top",
            shield: "Elidinis' ward (f)",
            legs: "Ancestral robe bottom",
            hands: "Confliction gauntlets",
            feet: "Avernic treads (max)",
            ring: "Magus ring",
        },
        inventory: [
            "Tumeken's shadow", "Accursed sceptre", SANFEW, SANFEW,
            "Inquisitor's mace", "Eye of Ayak", RESTORE, RESTORE,
            FOOD, FOOD, RESTORE, RESTORE,
            FOOD, FOOD, FOOD, FOOD,
            FOOD, FOOD, FOOD, FOOD,
            FOOD, FOOD, FOOD, FOOD,
            "Saturated heart", "Book of the Dead", "Divine rune pouch", "Teleport to house",
        ],
        pouch: MAX_POUCH,
    },
    {
        key: "max-melee",
        name: "Max melee (Emberlight)",
        tier: "max",
        source: SOURCE,
        worn: {
            head: "Torva full helm",
            cape: "Infernal cape",
            neck: "Amulet of rancour",
            ammo: "Rada's blessing 4",
            weapon: "Emberlight",
            body: "Oathplate chest",
            shield: "Avernic defender",
            legs: "Oathplate legs",
            hands: "Ferocious gloves",
            feet: "Avernic treads (max)",
            ring: "Ultor ring",
        },
        inventory: [
            "Purging staff", "Confliction gauntlets", "Divine super combat potion(4)", SANFEW,
            "Occult necklace", "Burning claws", RESTORE, RESTORE,
            "Elder maul", "Soulflame horn", RESTORE, RESTORE,
            "Saradomin godsword", FOOD, FOOD, FOOD,
            FOOD, FOOD, FOOD, FOOD,
            FOOD, FOOD, FOOD, FOOD,
            FOOD, "Book of the Dead", "Teleport to house", "Divine rune pouch",
        ],
        pouch: MAX_POUCH,
    },
];
