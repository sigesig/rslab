import type { GearSetup, PouchRune } from "../../site/gear";

/** The wiki's normal-mode {{Rune pouch}}. */
const POUCH: PouchRune[] = ["Blood rune", "Death rune", "Aether rune", "Smoke rune"];

const EQUIPMENT = "Duke Sucellus/Strategies#Equipment";

/**
 * The wiki's normal-mode inventory: a special weapon, an anglerfish to overheal, moonlight antelope,
 * a brew, prayer regeneration and restores, divine super combats, a stamina, the book, the ring of
 * shadows to come back, a pickaxe for the salt, the rune pouch for Arceuus spells and a house teleport.
 * The page has you drop 4-5 supplies on entering to make room for the pestle, mushrooms, salt and poison;
 * the sim has no drop, so those five antelope are left out and their slots start empty.
 */
function inventory(special: string): (string | null)[] {
    return [
        special,
        "Anglerfish",
        ...Array.from({ length: 8 }, () => "Cooked moonlight antelope"),
        "Saradomin brew(4)",
        "Prayer regeneration potion(4)",
        "Super restore(4)",
        "Super restore(4)",
        "Super restore(4)",
        "Divine super combat potion(4)",
        "Divine super combat potion(4)",
        "Stamina potion(4)",
        "Book of the dead",
        "Ring of shadows",
        "Crystal pickaxe",
        "Divine rune pouch",
        "Teleport to house",
        ...Array.from({ length: 5 }, () => null),
    ];
}

/**
 * Rows of the wiki's melee {{Recommended equipment}} table (he is weakest to slash), one setup per
 * budget. Oathplate is newer than this cache, so the best row starts at Torva.
 */
export const GEAR: GearSetup[] = [
    {
        key: "max-scythe",
        name: "Scythe of vitur",
        tier: "max",
        source: EQUIPMENT,
        worn: {
            head: "Torva full helm",
            cape: "Infernal cape",
            neck: "Amulet of rancour",
            ammo: "Rada's blessing 4",
            weapon: "Scythe of vitur",
            body: "Torva platebody",
            legs: "Torva platelegs",
            hands: "Ferocious gloves",
            feet: "Avernic treads (max)",
            ring: "Bellator ring",
        },
        inventory: inventory("Bandos godsword"),
        pouch: POUCH,
    },
    {
        key: "mid-emberlight",
        name: "Emberlight",
        tier: "mid",
        source: EQUIPMENT,
        worn: {
            head: "Neitiznot faceguard",
            cape: "Fire cape",
            neck: "Amulet of torture",
            ammo: "Peaceful blessing",
            weapon: "Emberlight",
            body: "Bandos chestplate",
            shield: "Avernic defender",
            legs: "Bandos tassets",
            hands: "Ferocious gloves",
            feet: "Primordial boots",
            ring: "Ultor ring",
        },
        inventory: inventory("Bandos godsword"),
        pouch: POUCH,
    },
    {
        key: "budget-whip",
        name: "Abyssal whip",
        tier: "budget",
        source: EQUIPMENT,
        worn: {
            head: "Helm of neitiznot",
            cape: "Fire cape",
            neck: "Amulet of fury",
            ammo: "Peaceful blessing",
            weapon: "Abyssal whip",
            body: "Fighter torso",
            shield: "Dragon defender",
            legs: "Obsidian platelegs",
            hands: "Barrows gloves",
            feet: "Dragon boots",
            ring: "Berserker ring (i)",
        },
        inventory: inventory("Bandos godsword"),
        pouch: POUCH,
    },
];
