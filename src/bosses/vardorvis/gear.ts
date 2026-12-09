import type { GearSetup, PouchRune } from "../../site/gear";

/** The wiki's normal-mode {{Rune pouch}}: thralls and Death Charge, full stacks. */
const POUCH: PouchRune[] = [["Fire rune", 16000], ["Blood rune", 16000], ["Aether rune", 16000], ["Death rune", 16000]];

/** The wiki's normal-mode inventory around a special attack weapon and a combat potion. */
const INVENTORY = (spec: string, combat: string): string[] => [
    spec,
    combat,
    "Super restore(4)",
    "Super restore(4)",
    "Anglerfish",
    "Anglerfish",
    "Haemostatic dressing (4)",
    "Saradomin brew(4)",
    "Anglerfish",
    ...Array<string>(9).fill("Cooked moonlight antelope"),
    ...Array<string>(6).fill("Cooked karambwan"),
    "Book of the Dead",
    "Divine rune pouch",
    "Ring of shadows",
    "Teleport to house",
];

/**
 * Vardorvis setups from the wiki's Vardorvis/Strategies page: worn items from the recommended equipment
 * table (max from its first column, budget from its last), the inventory from its normal-mode setup.
 */
export const GEAR: GearSetup[] = [
    {
        key: "budget",
        name: "Whip + Barrows",
        tier: "budget",
        source: "Vardorvis/Strategies#Equipment",
        worn: {
            head: "Serpentine helm",
            cape: "Fire cape",
            neck: "Amulet of fury",
            ammo: "Peaceful blessing",
            weapon: "Abyssal whip",
            body: "Torag's platebody",
            shield: "Dragon defender",
            legs: "Torag's platelegs",
            hands: "Barrows gloves",
            feet: "Dragon boots",
            ring: "Berserker ring (i)",
        },
        inventory: INVENTORY("Dragon dagger", "Super combat potion(4)"),
        pouch: POUCH,
    },
    {
        key: "mid",
        name: "Blade of Saeldor + Bandos",
        tier: "mid",
        source: "Vardorvis/Strategies#Equipment",
        worn: {
            head: "Neitiznot faceguard",
            cape: "Fire cape",
            neck: "Amulet of torture",
            ammo: "Rada's blessing 3",
            weapon: "Blade of saeldor (c)",
            body: "Bandos chestplate",
            shield: "Dragon defender",
            legs: "Bandos tassets",
            hands: "Barrows gloves",
            feet: "Primordial boots",
            ring: "Berserker ring (i)",
        },
        inventory: INVENTORY("Voidwaker", "Divine super combat potion(4)"),
        pouch: POUCH,
    },
    {
        key: "max",
        name: "Soulreaper axe + Oathplate",
        tier: "max",
        source: "Vardorvis/Strategies#Equipment",
        worn: {
            head: "Oathplate helm",
            cape: "Infernal cape",
            neck: "Amulet of rancour",
            ammo: "Rada's blessing 4",
            weapon: "Soulreaper axe",
            body: "Oathplate chest",
            legs: "Oathplate legs",
            hands: "Ferocious gloves",
            feet: "Avernic treads (max)",
            ring: "Bellator ring",
        },
        inventory: INVENTORY("Dragon claws", "Divine super combat potion(4)"),
        pouch: POUCH,
    },
];
