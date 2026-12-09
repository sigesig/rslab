import type { GearSetup, PouchRune } from "../../site/gear";

/** The wiki's {{Rune pouch}}: thralls and Death Charge. */
const POUCH: PouchRune[] = ["Blood rune", "Fire rune", "Aether rune", "Death rune"];

const PRAYER = "Prayer potion(4)";
const FOOD = "Dark crab";
const SOURCE_MELEE = "Araxxor/Strategies#Equipment";

/** The wiki's melee inventory ({{Cheap prayer}}/{{Cheap food}} as the templates read today), with [switches] in its first slots. */
const meleeInventory = (spec: string, claws: string, potion: string, araxytes: string): (string | null)[] => [
    spec, potion, PRAYER, PRAYER,
    claws, "Extended anti-venom+(4)", PRAYER, PRAYER,
    araxytes, "Surge potion(4)", FOOD, FOOD,
    FOOD, FOOD, FOOD, FOOD,
    FOOD, FOOD, FOOD, FOOD,
    FOOD, FOOD, FOOD, "Spider cave teleport",
    "Anglerfish", "Teleport to house", "Book of the Dead", "Divine rune pouch",
];

/**
 * The OSRS wiki's Araxxor setups: its Recommended equipment rows, best to cheapest, as three melee budgets, and
 * its ranged setup.
 */
export const GEAR: GearSetup[] = [
    {
        key: "budget-melee",
        name: "Budget melee",
        tier: "budget",
        source: SOURCE_MELEE,
        worn: {
            head: "Slayer helmet (i)",
            cape: "Fire cape",
            neck: "Amulet of fury",
            ammo: "Rada's blessing 2",
            weapon: "Sarachnis cudgel",
            body: "Fighter torso",
            shield: "Dragon defender",
            legs: "Torag's platelegs",
            hands: "Barrows gloves",
            feet: "Dragon boots",
            ring: "Berserker ring (i)",
        },
        inventory: meleeInventory("Dragon warhammer", "Bandos godsword", "Super combat potion(4)", FOOD),
        pouch: POUCH,
    },
    {
        key: "mid-melee",
        name: "Mid melee (aranea boots)",
        tier: "mid",
        source: SOURCE_MELEE,
        worn: {
            head: "Slayer helmet (i)",
            cape: "Fire cape",
            neck: "Amulet of torture",
            ammo: "Rada's blessing 3",
            weapon: "Abyssal bludgeon",
            body: "Bandos chestplate",
            legs: "Bandos tassets",
            hands: "Barrows gloves",
            feet: "Aranea boots",
            ring: "Berserker ring (i)",
        },
        inventory: meleeInventory("Dragon warhammer", "Dragon claws", "Super combat potion(4)", "Noxious halberd"),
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
            body: "Inquisitor's hauberk",
            legs: "Inquisitor's plateskirt",
            hands: "Ferocious gloves",
            feet: "Avernic treads (max)",
            ring: "Ultor ring",
        },
        inventory: meleeInventory("Elder maul", "Dragon claws", "Divine super combat potion(4)", "Noxious halberd"),
        pouch: POUCH,
    },
    {
        key: "max-ranged",
        name: "Max ranged",
        tier: "max",
        source: "Araxxor/Strategies#Equipment",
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
            "Elder maul", "Heavy ballista", "Dragon javelin", "Divine ranging potion(4)",
            "Extended anti-venom+(4)", PRAYER, PRAYER, PRAYER,
            "Surge potion(4)", "Spider cave teleport", FOOD, FOOD,
            FOOD, FOOD, FOOD, FOOD,
            FOOD, FOOD, FOOD, FOOD,
            FOOD, FOOD, FOOD, FOOD,
            FOOD, "Book of the Dead", "Divine rune pouch", "Teleport to house",
        ],
        pouch: POUCH,
    },
];
