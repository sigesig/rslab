import type { GearSetup, PouchRune } from "../../site/gear";

/** The wiki's {{Rune pouch}}: thralls and Ward of Arceuus (neither is cast in the sim). */
const POUCH: PouchRune[] = ["Fire rune", "Blood rune", "Death rune", "Aether rune"];

const PRAYER = "Prayer potion(4)";
const FOOD = "Shark";
const SOURCE_MELEE = "Cerberus/Strategies#Equipment";
const SOURCE_RANGED = "Cerberus/Strategies#Equipment";

/**
 * The wiki's melee inventory ({{Cheap prayer}} as prayer potions, {{Cheap food}} as sharks): a spec weapon, a combat
 * potion, the spectral spirit shield (worn while the souls attack, halving their drain) and a one-handed weapon to
 * hold with it, then prayer and food.
 */
const meleeInventory = (spec: string, potion: string, oneHand: string | null): (string | null)[] => [
    spec, potion, PRAYER, PRAYER,
    "Spectral spirit shield", oneHand ?? FOOD, PRAYER, PRAYER,
    FOOD, FOOD, PRAYER, PRAYER,
    FOOD, FOOD, FOOD, FOOD,
    FOOD, FOOD, FOOD, FOOD,
    FOOD, FOOD, FOOD, FOOD,
    "Teleport to house", "Nature rune", "Book of the Dead", "Divine rune pouch",
];

/**
 * The OSRS wiki's Cerberus setups: its melee Recommended equipment rows from the cheapest to the best as three
 * budgets, and its ranged setup with the page's inventory. Items newer than the cache play as their stand-ins
 * (scripts/gen-gear.mjs).
 */
export const GEAR: GearSetup[] = [
    {
        key: "budget-melee",
        name: "Budget melee",
        tier: "budget",
        source: SOURCE_MELEE,
        worn: {
            head: "Black mask (i)",
            cape: "Fire cape",
            neck: "Amulet of fury",
            ammo: "Peaceful blessing",
            weapon: "Arclight",
            body: "Torag's platebody",
            shield: "Dragon defender",
            legs: "Torag's platelegs",
            hands: "Barrows gloves",
            feet: "Dragon boots",
            ring: "Berserker ring (i)",
        },
        inventory: meleeInventory("Dragon warhammer", "Super combat potion(4)", null),
        pouch: POUCH,
    },
    {
        key: "mid-melee",
        name: "Mid melee",
        tier: "mid",
        source: SOURCE_MELEE,
        worn: {
            head: "Slayer helmet (i)",
            cape: "Fire cape",
            neck: "Amulet of torture",
            ammo: "Rada's blessing 3",
            weapon: "Emberlight",
            body: "Bandos chestplate",
            shield: "Avernic defender",
            legs: "Bandos tassets",
            hands: "Ferocious gloves",
            feet: "Primordial boots",
            ring: "Berserker ring (i)",
        },
        inventory: meleeInventory("Bandos godsword", "Divine super combat potion(4)", null),
        pouch: POUCH,
    },
    {
        key: "max-melee",
        name: "Max melee",
        tier: "max",
        source: SOURCE_MELEE,
        worn: {
            head: "Slayer helmet (i)",
            cape: "Infernal cape",
            neck: "Amulet of rancour",
            ammo: "Rada's blessing 4",
            weapon: "Scythe of Vitur",
            body: "Torva platebody",
            legs: "Torva platelegs",
            hands: "Ferocious gloves",
            feet: "Avernic treads (max)",
            ring: "Ultor ring",
        },
        inventory: meleeInventory("Dragon claws", "Divine super combat potion(4)", "Emberlight"),
        pouch: POUCH,
    },
    {
        key: "max-ranged",
        name: "Max ranged",
        tier: "max",
        source: SOURCE_RANGED,
        worn: {
            head: "Slayer helmet (i)",
            cape: "Dizana's quiver",
            neck: "Necklace of rupture",
            ammo: "Seeking dragon arrow",
            weapon: "Twisted bow",
            body: "Masori body (f)",
            legs: "Masori chaps (f)",
            hands: "Zaryte vambraces",
            feet: "Avernic treads (max)",
            ring: "Lightbearer",
        },
        inventory: [
            "Zaryte crossbow", "Spectral spirit shield", "Ruby dragon bolts (e)", "Divine bastion potion(4)",
            PRAYER, PRAYER, PRAYER, PRAYER,
            PRAYER, PRAYER, PRAYER, FOOD,
            FOOD, FOOD, FOOD, FOOD,
            FOOD, FOOD, FOOD, FOOD,
            FOOD, FOOD, FOOD, FOOD,
            "Teleport to house", "Nature rune", "Book of the Dead", "Rune pouch",
        ],
        pouch: ["Fire rune", "Blood rune", "Death rune"],
    },
];
