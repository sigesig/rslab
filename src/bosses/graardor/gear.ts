import type { GearSetup } from "../../site/gear";

const MELEE = "General Graardor/Strategies#Solo";
const BREW = "Saradomin brew(4)";
const RESTORE = "Super restore(4)";
const FOOD = "Anglerfish";

/** The wiki's melee inventory: specs, combat potions, brews and restores, food for the sergeants after. */
const meleeInventory = (spec: string, potion: string): (string | null)[] => [
    spec, potion, potion, RESTORE,
    BREW, BREW, BREW, RESTORE,
    BREW, BREW, BREW, RESTORE,
    BREW, BREW, RESTORE, RESTORE,
    FOOD, FOOD, FOOD, FOOD,
    FOOD, FOOD, FOOD, FOOD,
    FOOD, FOOD, null, null,
];

/** The wiki's ranged (altar-door) inventory: a blowpipe for the sergeants, boosts, prayer and brews. */
const rangedInventory = (potion: string): (string | null)[] => [
    "Toxic blowpipe", potion, "Stamina potion(4)", RESTORE,
    BREW, BREW, "Prayer potion(4)", "Prayer potion(4)",
    BREW, BREW, "Prayer potion(4)", "Prayer potion(4)",
    BREW, RESTORE, RESTORE, RESTORE,
    FOOD, FOOD, FOOD, FOOD,
    FOOD, FOOD, FOOD, FOOD,
    FOOD, FOOD, null, null,
];

/** The OSRS wiki's solo setups: a melee tank (Protect from Melee) and the altar-door ranged kite. */
export const GEAR: GearSetup[] = [
    {
        key: "budget-melee",
        name: "Budget melee tank",
        tier: "budget",
        source: MELEE,
        worn: {
            head: "Helm of neitiznot",
            cape: "Fire cape",
            neck: "Amulet of fury",
            ammo: "Rada's blessing 4",
            weapon: "Abyssal whip",
            body: "Black d'hide body",
            shield: "Dragon defender",
            legs: "Obsidian platelegs",
            hands: "Barrows gloves",
            feet: "Dragon boots",
            ring: "Berserker ring (i)",
        },
        inventory: meleeInventory("Dragon warhammer", "Super combat potion(4)"),
    },
    {
        key: "mid-ranged",
        name: "Altar-door (bow of Faerdhinen)",
        tier: "mid",
        source: "General Graardor/Strategies#Altar-door",
        worn: {
            head: "Crystal helm",
            cape: "Ava's assembler",
            neck: "Necklace of anguish",
            ammo: "Rada's blessing 4",
            weapon: "Bow of faerdhinen",
            body: "Crystal body",
            legs: "Crystal legs",
            hands: "Barrows gloves",
            feet: "Pegasian boots",
            ring: "Ring of suffering (ri)",
        },
        inventory: rangedInventory("Divine ranging potion(4)"),
    },
    {
        key: "max-melee",
        name: "Max melee tank (fang)",
        tier: "max",
        source: MELEE,
        worn: {
            head: "Justiciar faceguard",
            cape: "Infernal cape",
            neck: "Amulet of blood fury",
            ammo: "Rada's blessing 4",
            weapon: "Osmumten's fang",
            body: "Justiciar chestguard",
            shield: "Elysian spirit shield",
            legs: "Justiciar legguards",
            hands: "Barrows gloves",
            feet: "Primordial boots",
            ring: "Ultor ring",
        },
        inventory: meleeInventory("Saradomin godsword", "Divine super combat potion(4)"),
    },
];
