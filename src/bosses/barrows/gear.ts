import type { GearSetup } from "../../site/gear";

const SOURCE = "Barrows/Strategies#Equipment";

/** The wiki's Magic (Low level) inventory: melee and ranged switches, prayer, sharks, runes, the spade. */
const LOW_LEVEL_INVENTORY = [
    "Abyssal whip", "Red d'hide body", "Magic shortbow (i)", "Prayer potion(4)",
    "Dragon defender", "Red d'hide chaps", null, "Prayer potion(4)",
    "Dragon dagger", "Super attack(4)", "Super strength(4)", "Prayer potion(4)",
    "Shark", "Restore potion(4)", "Stamina potion(4)", "Prayer potion(4)",
    "Shark", "Shark", "Shark", "Shark",
    "Shark", "Shark", null, "Ectoplasmator",
    "Death rune", "Fire rune", "Spade", "Barrows teleport",
];

/** The wiki's Magic (High level) inventory: void and melee switches, potions, the spade and a lockpick. */
const HIGH_LEVEL_INVENTORY = [
    "Toxic blowpipe", "Elite void top", "Blessed dizana's quiver", "Necklace of rupture",
    "Void ranger helm", "Elite void robe", "Void knight gloves", null,
    "Dragon claws", "Infernal cape", "Amulet of rancour", "Ultor ring",
    "Torva full helm", "Ferocious gloves", "Torva platebody", null,
    "Spade", "Coins", "Strange old lockpick", null,
    "Super combat potion(4)", "Super combat potion(4)", "Ranging potion(4)", "Ranging potion(4)",
    "Teleport to house", "Barrows teleport", "Saturated heart", "Divine rune pouch",
];

/** The wiki's two Magic setups (the low one with a glory: rev 236 has no Amulet of air), and a middle one from its Magic table rows. */
export const GEAR: GearSetup[] = [
    {
        key: "low",
        name: "Low-level magic",
        tier: "budget",
        source: SOURCE,
        worn: {
            head: "Helm of Neitiznot",
            cape: "Guthix cloak",
            neck: "Amulet of glory",
            ammo: "Rune arrow",
            weapon: "Air battlestaff",
            body: "Mystic robe top",
            shield: "Rune kiteshield",
            legs: "Mystic robe bottom",
            hands: "Combat bracelet(4)",
            feet: "Climbing boots",
            ring: "Ring of dueling(8)",
        },
        inventory: LOW_LEVEL_INVENTORY,
    },
    {
        key: "mid",
        name: "Ahrim's and trident",
        tier: "mid",
        source: SOURCE,
        worn: {
            head: "Ahrim's hood",
            cape: "Guthix cape",
            neck: "Amulet of fury",
            ammo: "Peaceful blessing",
            weapon: "Trident of the swamp",
            body: "Ahrim's robetop",
            shield: "Mage's book",
            legs: "Ahrim's robeskirt",
            hands: "Barrows gloves",
            feet: "Infinity boots",
            ring: "Seers ring (i)",
        },
        inventory: LOW_LEVEL_INVENTORY,
    },
    {
        key: "high",
        name: "High-level magic",
        tier: "max",
        source: SOURCE,
        worn: {
            head: "Ancestral hat",
            cape: "Imbued guthix cape",
            neck: "Occult necklace",
            ammo: "Rada's blessing 4",
            weapon: "Eye of Ayak",
            body: "Ancestral robe top",
            shield: "Elidinis' ward (f)",
            legs: "Ancestral robe bottom",
            hands: "Confliction gauntlets",
            feet: "Avernic treads (max)",
            ring: "Magus ring",
        },
        inventory: HIGH_LEVEL_INVENTORY,
        /** Empty: the wiki brings it for the mind, chaos, death and blood runes the chests give. */
        pouch: [],
    },
];
