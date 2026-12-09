import type { GearSetup, PouchRune } from "../../site/gear";

/** The wiki's {{Rune pouch}} for its inventory: High Level Alchemy and teleports. */
const POUCH: PouchRune[] = [["Nature rune", 1000], ["Lava rune", 5000], ["Law rune", 1000], ["Dust rune", 1000]];

/**
 * Alchemical Hydra setups from the wiki's Alchemical Hydra/Strategies page, all ranged (its weakest
 * style): worn items from the Ranged recommended equipment table (max from the first column, cheaper
 * tiers from later ones), the pack from its inventory (prayer potions and cooked moonlight antelope,
 * which cures the poison). The Hydra is a Slayer boss, so the head is a slayer helmet or black mask;
 * the sim doesn't count the on-task bonus.
 */
export const GEAR: GearSetup[] = [
    {
        key: "budget",
        name: "Toxic blowpipe + blessed d'hide",
        tier: "budget",
        source: "Alchemical Hydra/Strategies#Equipment",
        worn: {
            head: "Black mask (i)",
            cape: "Ava's accumulator",
            neck: "Amulet of glory(4)",
            ammo: "Peaceful blessing",
            weapon: "Toxic blowpipe",
            body: "Ancient d'hide body",
            legs: "Ancient chaps",
            hands: "Ancient bracers",
            feet: "Ancient d'hide boots",
            ring: "Archers ring (i)",
        },
        inventory: [
            "Ranging potion(4)",
            ...Array<string>(12).fill("Prayer potion(4)"),
            ...Array<string>(12).fill("Cooked moonlight antelope"),
            "Teleport to house",
            null,
            null,
        ],
    },
    {
        key: "mid",
        name: "Bow of Faerdhinen + crystal",
        tier: "mid",
        source: "Alchemical Hydra/Strategies#Equipment",
        worn: {
            head: "Slayer helmet (i)",
            cape: "Ava's assembler",
            neck: "Necklace of anguish",
            ammo: "Rada's blessing 4",
            weapon: "Bow of faerdhinen",
            body: "Crystal body",
            legs: "Crystal legs",
            hands: "Barrows gloves",
            feet: "Pegasian boots",
            ring: "Venator ring",
        },
        inventory: [
            "Toxic blowpipe",
            "Divine ranging potion(4)",
            "Divine ranging potion(4)",
            ...Array<string>(10).fill("Prayer potion(4)"),
            ...Array<string>(11).fill("Cooked moonlight antelope"),
            "Divine rune pouch",
            null,
            null,
            null,
        ],
        pouch: POUCH,
    },
    {
        key: "max",
        name: "Twisted bow + Masori",
        tier: "max",
        source: "Alchemical Hydra/Strategies#Inventory",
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
            "Zaryte crossbow",
            "Divine ranging potion(4)",
            "Divine ranging potion(4)",
            "Divine ranging potion(4)",
            "Ruby bolts (e)",
            ...Array<string>(10).fill("Prayer potion(4)"),
            ...Array<string>(11).fill("Cooked moonlight antelope"),
            null,
            "Divine rune pouch",
        ],
        pouch: POUCH,
    },
];
