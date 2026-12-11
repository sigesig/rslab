import type { GearSetup } from "../../site/gear";

const TABLES = "Kree'arra/Strategies#Equipment";

/** n of an item. */
const many = (n: number, item: string): string[] => Array<string>(n).fill(item);

/**
 * The wiki's trip: ranging or bastion potions, brews, restores, then the keys and grapple to get there. [switches] go first;
 * brews fill what's left of 28.
 */
const trip = (potion: string, restores: number, ...switches: string[]): (string | null)[] => {
    const fixed = [...switches, ...many(2, potion), ...many(restores, "Super restore(4)"), "Mith grapple", "Ecumenical key", "Trollheim teleport"];
    return [...fixed.slice(0, switches.length + 2), ...many(28 - fixed.length, "Saradomin brew(4)"), ...fixed.slice(switches.length + 2)];
};

/**
 * Kree'arra's setups by budget, each a row of the OSRS wiki's Kree'arra/Strategies equipment tables: the ranged tank
 * (crossbow), Bow of Faerdhinen and chinchompas, the twisted bow and Tumeken's shadow. Every one prays Protect from
 * Missiles; melee only works with a halberd, so there's no melee setup.
 */
export const GEAR: GearSetup[] = [
    {
        key: "crossbow",
        name: "Ranged tank (dragon crossbow)",
        tier: "budget",
        source: `${TABLES} (Ranged Tank)`,
        worn: {
            head: "Armadyl helmet",
            cape: "Ava's assembler",
            neck: "Amulet of glory",
            ammo: "Ruby bolts (e)",
            weapon: "Dragon crossbow",
            body: "Armadyl d'hide body",
            shield: "Odium ward",
            legs: "Armadyl chaps",
            hands: "Armadyl bracers",
            feet: "Armadyl d'hide boots",
            ring: "Venator ring",
        },
        inventory: trip("Ranging potion(4)", 7, "Diamond bolts (e)"),
    },
    {
        key: "bowfa",
        name: "Bow of Faerdhinen",
        tier: "mid",
        source: `${TABLES} (Tbow / Bowfa)`,
        worn: {
            head: "Crystal helm",
            cape: "Ava's assembler",
            neck: "Necklace of anguish",
            ammo: "Rada's blessing 4",
            weapon: "Bow of Faerdhinen",
            body: "Crystal body",
            legs: "Crystal legs",
            hands: "Barrows gloves",
            feet: "Pegasian boots",
            ring: "Venator ring",
        },
        inventory: trip("Bastion potion(4)", 8, "Toxic blowpipe"),
    },
    {
        key: "chinchompas",
        name: "Black chinchompas",
        tier: "mid",
        source: `${TABLES} (Chinchompas)`,
        worn: {
            head: "Armadyl helmet",
            cape: "Ava's assembler",
            neck: "Necklace of anguish",
            ammo: "Diamond bolts (e)",
            weapon: "Black chinchompa",
            body: "Armadyl chestplate",
            shield: "Twisted buckler",
            legs: "Armadyl chainskirt",
            hands: "Zaryte vambraces",
            feet: "Pegasian boots",
            ring: "Venator ring",
        },
        inventory: trip("Bastion potion(4)", 9, "Bow of Faerdhinen", "Toxic blowpipe"),
    },
    {
        key: "tbow",
        name: "Twisted bow",
        tier: "max",
        source: `${TABLES} (Tbow / Bowfa)`,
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
            ring: "Venator ring",
        },
        inventory: trip("Bastion potion(4)", 8, "Toxic blowpipe"),
    },
    {
        key: "shadow",
        name: "Tumeken's shadow",
        tier: "max",
        source: `${TABLES} (Tumeken's Shadow)`,
        worn: {
            head: "Ancestral hat",
            cape: "Imbued zamorak cape",
            neck: "Occult necklace",
            ammo: "Rada's blessing 4",
            weapon: "Tumeken's shadow",
            body: "Ancestral robe top",
            legs: "Ancestral robe bottom",
            hands: "Confliction gauntlets",
            feet: "Avernic treads (max)",
            ring: "Magus ring",
        },
        inventory: trip("Super restore(4)", 6, "Toxic blowpipe"),
    },
];
