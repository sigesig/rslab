/** A spell that puts out a segment of Olm's fire wall (wiki: any water spell, ice spell or Humidify). */
export interface DouseSpell {
    name: string;
    level: number;
    runes: Readonly<Record<string, number>>;
}

/** Wiki rune costs, lowest level first; the cheapest one the player can cast is the one used. */
export const DOUSE_SPELLS: readonly DouseSpell[] = [
    { name: "Water Strike", level: 5, runes: { "Water rune": 1, "Air rune": 1, "Mind rune": 1 } },
    { name: "Water Bolt", level: 23, runes: { "Water rune": 2, "Air rune": 2, "Chaos rune": 1 } },
    { name: "Water Blast", level: 47, runes: { "Water rune": 3, "Air rune": 3, "Death rune": 1 } },
    { name: "Ice Rush", level: 58, runes: { "Death rune": 2, "Chaos rune": 2, "Water rune": 2 } },
    { name: "Water Wave", level: 65, runes: { "Water rune": 7, "Air rune": 5, "Blood rune": 1 } },
    { name: "Humidify", level: 68, runes: { "Astral rune": 1, "Water rune": 3, "Fire rune": 1 } },
    { name: "Ice Burst", level: 70, runes: { "Death rune": 2, "Chaos rune": 4, "Water rune": 4 } },
    { name: "Ice Blitz", level: 82, runes: { "Death rune": 2, "Blood rune": 2, "Water rune": 3 } },
    { name: "Water Surge", level: 85, runes: { "Water rune": 10, "Air rune": 7, "Wrath rune": 1 } },
    { name: "Ice Barrage", level: 94, runes: { "Death rune": 4, "Blood rune": 2, "Water rune": 6 } },
];

/** Water carried as an item, and what is left once it is poured out (the server's CoX water sources). */
export const WATER_ITEMS: Readonly<Record<string, string>> = {
    "obj.raids_vial_water": "obj.raids_vial_empty",
    "obj.bucket_water": "obj.bucket_empty",
    "obj.watering_can_8": "obj.watering_can_7",
    "obj.watering_can_7": "obj.watering_can_6",
    "obj.watering_can_6": "obj.watering_can_5",
    "obj.watering_can_5": "obj.watering_can_4",
    "obj.watering_can_4": "obj.watering_can_3",
    "obj.watering_can_3": "obj.watering_can_2",
    "obj.watering_can_2": "obj.watering_can_1",
    "obj.watering_can_1": "obj.watering_can_0",
};

/** Held items that stand in for unlimited runes of an element (wiki: elemental staves, battlestaves, the Kodai wand, tomes). */
const FREE_RUNES: readonly [RegExp, readonly string[]][] = [
    [/^(staff of water|water battlestaff|mystic water staff|kodai wand|tome of water)$/i, ["Water rune"]],
    [/^(staff of air|air battlestaff|mystic air staff)$/i, ["Air rune"]],
    [/^(staff of fire|fire battlestaff|mystic fire staff|tome of fire)$/i, ["Fire rune"]],
    [/^(mystic )?mist (battle)?staff$/i, ["Water rune", "Air rune"]],
    [/^(mystic )?mud (battle)?staff$/i, ["Water rune"]],
    [/^(mystic )?steam (battle)?staff$/i, ["Water rune", "Fire rune"]],
    [/^(mystic )?smoke (battle)?staff$/i, ["Air rune", "Fire rune"]],
    [/^(mystic )?dust (battle)?staff$/i, ["Air rune"]],
];

/** The runes [held] (weapon and shield names) supply without end. */
export function freeRunes(held: readonly string[]): Set<string> {
    const free = new Set<string>();
    for (const name of held) for (const [pattern, runes] of FREE_RUNES) if (pattern.test(name.trim())) runes.forEach((rune) => free.add(rune));
    return free;
}

/** [spell]'s cost once the runes [free] supplies are taken off. */
export function costWith(spell: DouseSpell, free: ReadonlySet<string>): Record<string, number> {
    return Object.fromEntries(Object.entries(spell.runes).filter(([rune]) => !free.has(rune)));
}

export type Douser = { item: number; emptied: string } | { spell: DouseSpell; cost: Record<string, number> };

/**
 * What puts the flames out: the first water item in [inventory] (obj gamevals, null for empty slots), else the
 * lowest-level water or ice spell [magic] reaches whose runes [canPay] says are there. Null when there's nothing.
 */
export function douser(
    inventory: readonly (string | null)[],
    magic: number,
    held: readonly string[],
    canPay: (cost: Readonly<Record<string, number>>) => boolean,
): Douser | null {
    const slot = inventory.findIndex((obj) => obj !== null && obj in WATER_ITEMS);
    if (slot >= 0) return { item: slot, emptied: WATER_ITEMS[inventory[slot]!] };
    const free = freeRunes(held);
    for (const spell of DOUSE_SPELLS) {
        if (spell.level > magic) continue;
        const cost = costWith(spell, free);
        if (canPay(cost)) return { spell, cost };
    }
    return null;
}
