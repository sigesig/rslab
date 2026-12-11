import type { GearSetup } from "../../site/gear";

const SOURCE = "Grotesque Guardians/Strategies#Inventory";
const RESTORE = "Super restore(4)";
const FOOD = "Anglerfish";

/**
 * The OSRS wiki's four Grotesque Guardians inventories (Max, Mid-game, Atlatl only, Melee only), slot for slot.
 * Dawn only takes ranged, magic and halberd hits, Dusk only melee, so every setup carries a switch for Dawn and
 * a rock hammer (or granite hammer) for the last blow.
 */
export const GEAR: GearSetup[] = [
    {
        key: "budget-atlatl",
        name: "Atlatl only",
        tier: "budget",
        source: SOURCE,
        worn: {
            head: "Slayer helmet (i)",
            cape: "Fire cape",
            neck: "Amulet of torture",
            ammo: "Atlatl dart",
            weapon: "Abyssal tentacle",
            body: "Fighter torso",
            legs: "Blood Moon tassets",
            shield: "Dragon defender",
            hands: "Ferocious gloves",
            feet: "Dragon boots",
            ring: "Berserker ring (i)",
        },
        inventory: [
            "Eclipse atlatl", "Dragon dagger", "Divine super combat potion(4)", "Divine ranging potion(4)",
            "Saradomin brew(4)", "Saradomin brew(4)", "Saradomin brew(4)", RESTORE,
            RESTORE, RESTORE, RESTORE, RESTORE,
            RESTORE, RESTORE, RESTORE, RESTORE,
            FOOD, FOOD, RESTORE, RESTORE,
            FOOD, FOOD, RESTORE, RESTORE,
            FOOD, "Rock hammer", "Slayer ring (eternal)", "Divine rune pouch",
        ],
        pouch: ["Nature rune", "Fire rune", "Law rune", "Dust rune"],
    },
    {
        key: "mid-game",
        name: "Mid-game (granite hammer)",
        tier: "mid",
        source: SOURCE,
        worn: {
            head: "Slayer helmet (i)",
            cape: "Fire cape",
            neck: "Amulet of fury",
            ammo: "Atlatl dart",
            weapon: "Granite hammer",
            body: "Fighter torso",
            legs: "Verac's plateskirt",
            shield: "Dragon defender",
            hands: "Barrows gloves",
            feet: "Dragon boots",
            ring: "Berserker ring (i)",
        },
        inventory: [
            "Eclipse atlatl", "Ava's assembler", "Divine super combat potion(4)", "Divine ranging potion(4)",
            "Eclipse moon tassets", "Eclipse moon chestplate", "Saradomin brew(4)", "Saradomin brew(4)",
            FOOD, FOOD, RESTORE, RESTORE,
            FOOD, FOOD, RESTORE, RESTORE,
            FOOD, FOOD, RESTORE, RESTORE,
            FOOD, FOOD, RESTORE, RESTORE,
            "Dragon dagger", "Cooked karambwan", "Slayer ring (8)", "Divine rune pouch",
        ],
        pouch: ["Nature rune", "Fire rune", "Law rune", "Dust rune"],
    },
    {
        key: "max",
        name: "Max (scythe + venator)",
        tier: "max",
        source: SOURCE,
        worn: {
            head: "Slayer helmet (i)",
            cape: "Infernal cape",
            neck: "Amulet of rancour",
            ammo: "Seeking dragon arrow",
            weapon: "Scythe of Vitur",
            body: "Oathplate chest",
            legs: "Torva platelegs",
            hands: "Ferocious gloves",
            feet: "Avernic treads (max)",
            ring: "Ultor ring",
        },
        inventory: [
            "Venator bow", "Masori body (f)", "Dizana's quiver", "Crystal halberd",
            "Necklace of rupture", "Masori chaps (f)", "Zaryte vambraces", "Dragon claws",
            "Divine super combat potion(4)", "Divine ranging potion(4)", RESTORE, FOOD,
            FOOD, RESTORE, RESTORE, FOOD,
            FOOD, RESTORE, RESTORE, "Teleport to house",
            "Surge potion(4)", RESTORE, "Explorer's ring 4", "Book of the dead",
            "Rock hammer", "Slayer ring (eternal)", "Divine rune pouch", null,
        ],
        pouch: ["Death rune", "Fire rune", "Aether rune", "Blood rune"],
    },
    {
        key: "max-melee",
        name: "Melee only (noxious halberd)",
        tier: "max",
        source: SOURCE,
        worn: {
            head: "Slayer helmet (i)",
            cape: "Infernal cape",
            neck: "Amulet of rancour",
            ammo: "Rada's blessing 4",
            weapon: "Noxious halberd",
            body: "Oathplate chest",
            legs: "Torva platelegs",
            hands: "Ferocious gloves",
            feet: "Avernic treads (max)",
            ring: "Ultor ring",
        },
        inventory: [
            "Crystal halberd", "Scythe of Vitur", "Super combat potion(4)", "Super combat potion(4)",
            RESTORE, RESTORE, RESTORE, RESTORE,
            RESTORE, RESTORE, RESTORE, RESTORE,
            RESTORE, RESTORE, RESTORE, "Prayer regeneration potion(4)",
            "Saradomin brew(4)", "Saradomin brew(4)", "Saradomin brew(4)", "Surge potion(4)",
            FOOD, FOOD, FOOD, FOOD,
            "Explorer's ring 4", "Rock hammer", "Slayer ring (eternal)", "Divine rune pouch",
        ],
        pouch: ["Soul rune", "Death rune", "Blood rune"],
    },
];
