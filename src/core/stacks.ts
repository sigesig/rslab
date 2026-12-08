/** Stackable items in an inventory of slots: counting, adding up to a per-slot cap, taking. */
export interface Stackable {
    quantity?: number;
}

export function countStacks<T>(slots: readonly (T | null)[], isStack: (item: T | null) => item is T & Stackable): number {
    return slots.reduce((n, item) => n + (isStack(item) ? (item.quantity ?? 0) : 0), 0);
}

/** Tops up existing stacks to [cap], then fills empty slots; returns how many of [amount] fit. */
export function addToStacks<T>(
    slots: (T | null)[],
    isStack: (item: T | null) => item is T & Stackable,
    make: (quantity: number) => T,
    amount: number,
    cap: number,
): number {
    let left = Math.max(0, Math.floor(amount));
    for (const item of slots) {
        if (left <= 0) break;
        if (!isStack(item)) continue;
        const add = Math.max(0, Math.min(cap - (item.quantity ?? 0), left));
        item.quantity = (item.quantity ?? 0) + add;
        left -= add;
    }
    for (let slot = 0; slot < slots.length && left > 0; slot++) {
        if (slots[slot] !== null) continue;
        const add = Math.min(cap, left);
        slots[slot] = make(add);
        left -= add;
    }
    return Math.max(0, Math.floor(amount)) - left;
}

/** Takes up to [amount] out of the stacks, emptying slots that run out; returns how many it took. */
export function takeFromStacks<T>(slots: (T | null)[], isStack: (item: T | null) => item is T & Stackable, amount: number): number {
    let left = Math.max(0, Math.floor(amount));
    for (let slot = 0; slot < slots.length && left > 0; slot++) {
        const item = slots[slot];
        if (!isStack(item)) continue;
        const take = Math.min(left, item.quantity ?? 0);
        item.quantity = (item.quantity ?? 0) - take;
        left -= take;
        if ((item.quantity ?? 0) <= 0) slots[slot] = null;
    }
    return Math.max(0, Math.floor(amount)) - left;
}
