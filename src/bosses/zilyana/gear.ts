import type { GearSetup } from "../../site/gear";

const SOURCE = "Commander Zilyana/Strategies#Equipment";
const BREW = "Saradomin brew(4)";
const RESTORE = "Super restore(4)";
const PRAYER = "Prayer potion(4)";
const FOOD = "Shark";
/** The wiki's divine rune pouch: Trollheim/house teleports, High Alchemy, Bones to Peaches. */
const POUCH = ["Law rune", "Nature rune", "Dust rune", "Steam rune"];

/** The wiki's ranged inventory (stamina potions, a 3:1 brew/restore mix, a blowpipe for the bodyguards), [boost] first. */
const inventory = (boost: string): (string | null)[] => [
    "Toxic blowpipe", boost, "Stamina potion(4)", "Stamina potion(4)",
    boost, PRAYER, PRAYER, PRAYER,
    BREW, BREW, PRAYER, PRAYER,
    BREW, RESTORE, PRAYER, PRAYER,
    BREW, BREW, FOOD, FOOD,
    FOOD, FOOD, FOOD, FOOD,
    FOOD, FOOD, null, "Divine rune pouch",
];

/** The OSRS wiki's ranged setups for Zilyana (kiting with Protect from Magic on), cheapest to best. */
export const GEAR: GearSetup[] = [
    {
        key: "budget-ranged",
        name: "Budget ranged (rune crossbow)",
        tier: "budget",
        source: SOURCE,
        worn: {
            head: "Saradomin coif",
            cape: "Ava's accumulator",
            neck: "Amulet of fury",
            ammo: "Diamond bolts (e)",
            weapon: "Rune crossbow",
            body: "Saradomin d'hide body",
            shield: "Odium ward",
            legs: "Saradomin chaps",
            hands: "Barrows gloves",
            feet: "Saradomin d'hide boots",
            ring: "Archers ring (i)",
        },
        pouch: POUCH,
        inventory: inventory("Ranging potion(4)"),
    },
    {
        key: "mid-ranged",
        name: "Bow of Faerdhinen + crystal",
        tier: "mid",
        source: SOURCE,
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
        pouch: POUCH,
        inventory: inventory("Divine ranging potion(4)"),
    },
    {
        key: "max-ranged",
        name: "Max ranged (twisted bow)",
        tier: "max",
        source: SOURCE,
        worn: {
            head: "Masori mask (f)",
            cape: "Dizana's quiver",
            neck: "Necklace of anguish",
            ammo: "Dragon arrow",
            weapon: "Twisted bow",
            body: "Masori body (f)",
            legs: "Masori chaps (f)",
            hands: "Zaryte vambraces",
            feet: "Pegasian boots",
            ring: "Ring of suffering (ri)",
        },
        pouch: POUCH,
        inventory: inventory("Divine bastion potion(4)"),
    },
];
