/** A stack of one kind of rune: its in-game name ("Dust rune") and how many. */
export interface RuneStack {
    name: string;
    count: number;
}

/** What a combination rune counts as (wiki, Combination runes): one rune pays one of each. */
export const COMBINATION_RUNES: Record<string, readonly string[]> = {
    "mist rune": ["air rune", "water rune"],
    "dust rune": ["air rune", "earth rune"],
    "mud rune": ["water rune", "earth rune"],
    "smoke rune": ["air rune", "fire rune"],
    "steam rune": ["water rune", "fire rune"],
    "lava rune": ["earth rune", "fire rune"],
    "aether rune": ["soul rune", "cosmic rune"],
};

/** Kinds of rune each pouch holds (wiki); every kind stacks to 16,000. */
export const POUCH_CAPACITY: Record<string, number> = { "rune pouch": 3, "divine rune pouch": 4 };
export const POUCH_STACK_MAX = 16000;

const key = (name: string) => name.toLowerCase();

/**
 * [stacks] after paying [cost] (rune name to amount), or null when they fall short; [stacks] itself is
 * never changed. Plain runes pay first, then combination runes, each of which pays one of every rune it
 * counts as. Emptied stacks stay in place with a count of 0.
 */
export function payRunes<T extends RuneStack>(stacks: readonly T[], cost: Readonly<Record<string, number>>): T[] | null {
    const left = stacks.map((stack) => ({ ...stack }));
    const need = new Map(Object.entries(cost).map(([name, count]) => [key(name), count]));
    for (const stack of left) {
        const wanted = need.get(key(stack.name)) ?? 0;
        const take = Math.min(wanted, stack.count);
        if (take <= 0) continue;
        stack.count -= take;
        need.set(key(stack.name), wanted - take);
    }
    for (const stack of left) {
        const parts = COMBINATION_RUNES[key(stack.name)];
        if (!parts) continue;
        const take = Math.min(stack.count, Math.max(0, ...parts.map((part) => need.get(part) ?? 0)));
        if (take <= 0) continue;
        stack.count -= take;
        for (const part of parts) if (need.has(part)) need.set(part, Math.max(0, (need.get(part) ?? 0) - take));
    }
    return [...need.values()].every((count) => count <= 0) ? left : null;
}

/** Crumble Undead's runes (wiki): 2 air, 2 earth, 1 chaos. */
export const CRUMBLE_UNDEAD_RUNES = { "Air rune": 2, "Earth rune": 2, "Chaos rune": 1 } as const;
