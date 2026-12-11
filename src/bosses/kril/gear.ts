import type { GearSetup } from "../../site/gear";

const TABLES = "K'ril Tsutsaroth/Strategies#Equipment";

const many = (n: number, item: string): string[] => Array<string>(n).fill(item);

/** The wiki's trip: [switches], a combat potion, an antidote, restores and brews, food for the rest, the key and a teleport. */
const trip = (potion: string, ...switches: string[]): (string | null)[] => {
    const kit = [...switches, potion, potion, "Antidote++(4)", ...many(6, "Super restore(4)"), ...many(4, "Saradomin brew(4)")];
    return [...kit, ...many(28 - kit.length - 2, "Anglerfish"), "Ecumenical key", "Trollheim teleport"];
};

/**
 * K'ril's setups by budget, each a row of the OSRS wiki's K'ril Tsutsaroth/Strategies equipment tables. Demonbane
 * (Arclight, Emberlight) works on him and all three bodyguards. The tank pairs justiciar with a spectral spirit
 * shield, which halves what the prayer smash drains.
 */
export const GEAR: GearSetup[] = [
    {
        key: "arclight",
        name: "Arclight (budget melee)",
        tier: "budget",
        source: `${TABLES} (Melee)`,
        worn: {
            head: "Helm of neitiznot",
            cape: "Fire cape",
            neck: "Amulet of fury",
            ammo: "Unholy blessing",
            weapon: "Arclight",
            body: "Fighter torso",
            shield: "Dragon defender",
            legs: "Obsidian platelegs",
            hands: "Barrows gloves",
            feet: "Dragon boots",
            ring: "Berserker ring (i)",
        },
        inventory: trip("Super combat potion(4)"),
    },
    {
        key: "tank",
        name: "Melee tank (justiciar)",
        tier: "mid",
        source: `${TABLES} (Melee Tank)`,
        worn: {
            head: "Justiciar faceguard",
            cape: "Infernal cape",
            neck: "Amulet of torture",
            ammo: "Unholy blessing",
            weapon: "Arclight",
            body: "Justiciar chestguard",
            shield: "Spectral spirit shield",
            legs: "Justiciar legguards",
            hands: "Barrows gloves",
            feet: "Primordial boots",
            ring: "Ring of suffering (ri)",
        },
        inventory: trip("Super combat potion(4)"),
    },
    {
        key: "bowfa",
        name: "Bow of Faerdhinen",
        tier: "mid",
        source: `${TABLES} (Ranged)`,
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
        inventory: trip("Bastion potion(4)"),
    },
    {
        key: "emberlight",
        name: "Emberlight (max melee)",
        tier: "max",
        source: `${TABLES} (Melee)`,
        worn: {
            head: "Torva full helm",
            cape: "Infernal cape",
            neck: "Amulet of rancour",
            ammo: "Rada's blessing 4",
            weapon: "Emberlight",
            body: "Torva platebody",
            shield: "Avernic defender",
            legs: "Torva platelegs",
            hands: "Ferocious gloves",
            feet: "Avernic treads (max)",
            ring: "Bellator ring",
        },
        inventory: trip("Super combat potion(4)"),
    },
    {
        key: "tbow",
        name: "Twisted bow",
        tier: "max",
        source: `${TABLES} (Ranged)`,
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
        inventory: trip("Bastion potion(4)"),
    },
    {
        key: "shadow",
        name: "Tumeken's shadow",
        tier: "max",
        source: `${TABLES} (Magic)`,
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
        inventory: trip("Super restore(4)"),
    },
];
