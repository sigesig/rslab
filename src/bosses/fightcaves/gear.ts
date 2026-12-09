import type { GearSetup, PouchRune } from "../../site/gear";

/** The wiki's {{Rune pouch}} for its inventory. */
const POUCH: PouchRune[] = ["Blood rune", "Death rune", "Soul rune"];

const SOURCE = "TzHaar Fight Cave/Strategies#Equipment";

/** The wiki's Ranged inventory: Kodai wand for blood spells, bastions, brews, the rest restores. */
const RANGED_INVENTORY = [
    "Kodai wand", "Bastion potion(4)", "Bastion potion(4)", "Bastion potion(4)",
    "Super restore(4)", "Super restore(4)", "Super restore(4)", "Super restore(4)",
    "Super restore(4)", "Super restore(4)", "Super restore(4)", "Super restore(4)",
    "Super restore(4)", "Super restore(4)", "Super restore(4)", "Super restore(4)",
    "Super restore(4)", "Super restore(4)", "Super restore(4)", "Super restore(4)",
    "Saradomin brew(4)", "Saradomin brew(4)", "Saradomin brew(4)", "Super restore(4)",
    "Saradomin brew(4)", "Saradomin brew(4)", "Saradomin brew(4)", "Rune pouch",
];

/** The wiki's cheaper inventory note: 4 brews, 4 restores, 3 ranging potions, the rest prayer potions. */
const BUDGET_INVENTORY = [
    "Ranging potion(4)", "Ranging potion(4)", "Ranging potion(4)", "Saradomin brew(4)",
    "Saradomin brew(4)", "Saradomin brew(4)", "Saradomin brew(4)", "Super restore(4)",
    "Super restore(4)", "Super restore(4)", "Super restore(4)", "Prayer potion(4)",
    "Prayer potion(4)", "Prayer potion(4)", "Prayer potion(4)", "Prayer potion(4)",
    "Prayer potion(4)", "Prayer potion(4)", "Prayer potion(4)", "Prayer potion(4)",
    "Prayer potion(4)", "Prayer potion(4)", "Prayer potion(4)", "Prayer potion(4)",
    "Prayer potion(4)", "Prayer potion(4)", "Prayer potion(4)", "Prayer potion(4)",
];

/** Rows of the wiki's Ranged recommended equipment: best, blowpipe, and a rune crossbow start. */
export const GEAR: GearSetup[] = [
    {
        key: "budget",
        name: "Rune crossbow",
        tier: "budget",
        source: SOURCE,
        worn: {
            head: "Helm of Neitiznot",
            cape: "Ava's accumulator",
            neck: "Amulet of glory",
            ammo: "Diamond bolts (e)",
            weapon: "Rune crossbow",
            body: "Black d'hide body",
            shield: "Guthix kiteshield",
            legs: "Black d'hide chaps",
            hands: "Regen bracelet",
            feet: "Mixed hide boots",
            ring: "Explorer's ring 4",
        },
        inventory: BUDGET_INVENTORY,
    },
    {
        key: "mid",
        name: "Toxic blowpipe",
        tier: "mid",
        source: SOURCE,
        worn: {
            head: "Ancient coif",
            cape: "Ava's assembler",
            neck: "Necklace of anguish",
            ammo: "Rada's blessing 4",
            weapon: "Toxic blowpipe",
            body: "Ancient d'hide body",
            shield: "Odium ward",
            legs: "Ancient chaps",
            hands: "Barrows gloves",
            feet: "Ancient d'hide boots",
            ring: "Ring of suffering (i)",
        },
        inventory: RANGED_INVENTORY,
        pouch: POUCH,
    },
    {
        key: "max",
        name: "Twisted bow",
        tier: "max",
        source: SOURCE,
        worn: {
            head: "Masori mask (f)",
            cape: "Dizana's quiver",
            neck: "Necklace of rupture",
            ammo: "Seeking dragon arrow",
            weapon: "Twisted bow",
            body: "Masori body (f)",
            legs: "Masori chaps (f)",
            hands: "Zaryte vambraces",
            feet: "Pegasian boots",
            ring: "Venator ring",
        },
        inventory: RANGED_INVENTORY,
        pouch: POUCH,
    },
];
