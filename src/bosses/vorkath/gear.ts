import type { GearSetup } from "../../site/gear";

const SETUPS = "Vorkath/Strategies#Inventory setups";
const TABLES = "Vorkath/Strategies#Equipment";

/** A table kit's trip: Crumble Undead staff, switches, antifire, anti-venom+, restores, food, two loot slots, the rune pouch. */
const trip = (...switches: string[]): (string | null)[] => {
    const kit = ["Slayer's staff", ...switches, "Extended super antifire(4)", "Anti-venom+(4)", "Super restore(4)", "Super restore(4)"];
    const sharks = 28 - 2 - 1 - 4 - kit.length;
    return [...kit, ...Array<string>(sharks).fill("Shark"), ...Array<string>(4).fill("Cooked karambwan"), null, null, "Rune pouch"];
};

/** Every setup's pouch on the wiki: Crumble Undead (dust, chaos) and Teleport to House (law). */
const POUCH = ["Law rune", "Dust rune", "Chaos rune"];

/**
 * Vorkath's setups by budget. Three are the wiki's written inventory setups as they stand ({{Cheap
 * food}} as sharks, {{Cheap prayer}} as prayer potions); the other three are kits built from rows of
 * the wiki's recommended equipment tables, filling the budgets between them.
 */
export const GEAR: GearSetup[] = [
    {
        key: "blowpipe",
        name: "Blowpipe",
        tier: "budget",
        source: SETUPS,
        worn: {
            head: "Ancient coif",
            cape: "Ava's assembler",
            neck: "Salve amulet(ei)",
            ammo: "Rada's blessing 4",
            weapon: "Toxic blowpipe",
            body: "Ancient d'hide body",
            legs: "Ancient chaps",
            hands: "Barrows gloves",
            feet: "Ancient d'hide boots",
            ring: "Lightbearer",
        },
        inventory: [
            "Bandos godsword", "Dragon boots", "Extended super antifire(4)", "Extended anti-venom+(4)",
            "Fire cape", "Berserker ring (i)", "Divine ranging potion(4)", "Prayer potion(4)",
            "Shark", "Shark", "Prayer potion(4)", "Prayer potion(4)",
            "Cooked karambwan", "Cooked karambwan", "Cooked karambwan", "Cooked karambwan",
            "Shark", "Shark", "Shark", "Shark",
            "Shark", "Shark", "Shark", "Shark",
            "Super combat potion(4)", "Shark", "Heavy bonesack", "Rune pouch",
        ],
        pouch: POUCH,
    },
    {
        key: "rune-crossbow",
        name: "Rune crossbow",
        tier: "budget",
        source: TABLES,
        worn: {
            head: "Saradomin coif",
            cape: "Ava's accumulator",
            neck: "Salve amulet(ei)",
            ammo: "Ruby bolts (e)",
            weapon: "Rune crossbow",
            body: "Saradomin d'hide body",
            shield: "Anti-dragon shield",
            legs: "Saradomin chaps",
            hands: "Barrows gloves",
            feet: "Saradomin d'hide boots",
        },
        inventory: trip("Diamond bolts (e)", "Ranging potion(4)"),
        pouch: POUCH,
    },
    {
        key: "bowfa",
        name: "Bow of Faerdhinen",
        tier: "mid",
        source: TABLES,
        worn: {
            head: "Crystal helm",
            cape: "Ava's assembler",
            neck: "Salve amulet(ei)",
            weapon: "Bow of faerdhinen",
            body: "Crystal body",
            legs: "Crystal legs",
            hands: "Barrows gloves",
            feet: "Pegasian boots",
            ring: "Ring of suffering (i)",
        },
        inventory: trip("Ranging potion(4)"),
        pouch: POUCH,
    },
    {
        key: "justiciar",
        name: "Lance + Justiciar",
        tier: "mid",
        source: TABLES,
        worn: {
            head: "Justiciar faceguard",
            cape: "Fire cape",
            neck: "Salve amulet(ei)",
            ammo: "Holy blessing",
            weapon: "Dragon hunter lance",
            body: "Justiciar chestguard",
            shield: "Dragon defender",
            legs: "Justiciar legguards",
            hands: "Barrows gloves",
            feet: "Dragon boots",
            ring: "Berserker ring (i)",
        },
        inventory: trip("Super combat potion(4)"),
        pouch: POUCH,
    },
    {
        key: "void",
        name: "Crossbow (elite void)",
        tier: "max",
        source: SETUPS,
        worn: {
            head: "Void ranger helm",
            cape: "Dizana's quiver",
            neck: "Salve amulet(ei)",
            ammo: "Ruby dragon bolts (e)",
            weapon: "Dragon hunter crossbow",
            body: "Elite void top",
            shield: "Dragonfire ward",
            legs: "Elite void robe",
            hands: "Void knight gloves",
            feet: "Avernic treads (max)",
            ring: "Lightbearer",
        },
        inventory: [
            "Diamond dragon bolts (e)", "Divine ranging potion(3)", "Extended super antifire(2)", "Extended anti-venom+(4)",
            "Zaryte crossbow", "Prayer potion(4)", "Prayer potion(4)", "Prayer potion(4)",
            "Cooked karambwan", "Shark", "Shark", "Shark",
            "Shark", "Shark", "Cooked karambwan", "Cooked karambwan",
            "Cooked karambwan", "Cooked karambwan", "Cooked karambwan", "Cooked karambwan",
            "Cooked karambwan", "Cooked karambwan", "Cooked karambwan", "Heavy bonesack",
            "Guthix rest(4)", "Guthix rest(4)", "Guthix rest(4)", "Divine rune pouch",
        ],
        pouch: POUCH,
    },
    {
        key: "melee",
        name: "Lance + Torva",
        tier: "max",
        source: SETUPS,
        worn: {
            head: "Torva full helm",
            cape: "Infernal cape",
            neck: "Salve amulet(ei)",
            ammo: "Rada's blessing 4",
            weapon: "Dragon hunter lance",
            body: "Torva platebody",
            shield: "Avernic defender",
            legs: "Torva platelegs",
            hands: "Ferocious gloves",
            feet: "Avernic treads (max)",
            ring: "Ultor ring",
        },
        inventory: [
            "Slayer's staff", "Divine super combat potion(4)", "Extended super antifire(4)", "Extended anti-venom+(4)",
            "Voidwaker", "Prayer potion(4)", "Prayer potion(4)", "Prayer potion(4)",
            "Anglerfish", "Surge potion(2)", "Shark", "Shark",
            "Shark", "Shark", "Shark", "Shark",
            "Shark", "Shark", "Shark", "Shark",
            "Shark", null, null, null,
            null, null, "Heavy bonesack", "Rune pouch",
        ],
        pouch: POUCH,
    },
];
