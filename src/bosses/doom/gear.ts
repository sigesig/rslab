import type { GearSetup, PouchRune } from "../../site/gear";

/** The wiki's {{Rune pouch}}: Death Charge and thralls (Arceuus). */
const POUCH: PouchRune[] = ["Death rune", "Aether rune", "Blood rune", "Fire rune"];
const SOURCE = "Doom of Mokhaiotl/Strategies#Inventory setups";

/** The supplies under both wiki setups (slots 8-25). */
const SUPPLIES: string[] = [
    "Ranging potion(4)", "Anglerfish", "Anglerfish", "Anglerfish",
    "Ranging potion(4)", "Saradomin brew(4)", "Saradomin brew(4)", "Saradomin brew(4)",
    "Saradomin brew(4)", "Saradomin brew(4)", "Saradomin brew(4)", "Saradomin brew(4)",
    "Super restore(4)", "Super restore(4)", "Super restore(4)", "Super restore(4)",
    "Super restore(4)", "Extended anti-venom+(4)",
];

/**
 * The OSRS wiki's Doom setups. Max Ranged wears the Zaryte crossbow with the twisted bow in the pack; the sim has no
 * second quiver slot, so the twisted bow is worn with its arrows and the crossbow, its ruby bolts and the Book of the
 * Dead go in the pack instead of the house tablet and the waystone (no use in the sim).
 */
export const GEAR: GearSetup[] = [
    {
        key: "max-ranged",
        name: "Max ranged",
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
            feet: "Avernic treads (max)",
            ring: "Lightbearer",
        },
        inventory: [
            "Darklight", "Slayer's staff (e)", "Scorching bow", "Divine ranging potion(4)",
            "Scythe of Vitur", "Zaryte crossbow", "Noxious halberd",
            ...SUPPLIES,
            "Ruby bolts (e)", "Book of the Dead", "Divine rune pouch",
        ],
        pouch: POUCH,
    },
    {
        key: "budget-ranged",
        name: "Budget ranged (void)",
        tier: "budget",
        source: SOURCE,
        worn: {
            head: "Void ranger helm",
            cape: "Ava's assembler",
            neck: "Necklace of anguish",
            ammo: "Amethyst arrow",
            weapon: "Scorching bow",
            body: "Elite void top",
            legs: "Elite void robe",
            hands: "Void knight gloves",
            feet: "Aranea boots",
            ring: "Lightbearer",
        },
        inventory: [
            "Darklight", "Slayer's staff (e)", "Rosewood blowpipe", "Divine ranging potion(4)",
            "Crystal halberd", "Book of the Dead", "Anglerfish",
            ...SUPPLIES,
            "Teleport to house", "Pendant of ates", "Divine rune pouch",
        ],
        pouch: POUCH,
    },
];
