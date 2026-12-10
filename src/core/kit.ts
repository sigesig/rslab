import type { GearSlot } from "./dps.js";

/** The equipment tab's slots in the order a kit address lists them. */
export const WORN_SLOTS: GearSlot[] = ["head", "cape", "neck", "ammo", "weapon", "body", "shield", "legs", "hands", "feet", "ring"];

/** Cache wear position to equipment slot (src/generated/gear-items.ts `slot`). */
export const SLOT_OF_WEAR: Record<number, GearSlot> = { 0: "head", 1: "cape", 2: "neck", 3: "weapon", 4: "body", 5: "shield", 7: "legs", 9: "hands", 10: "feet", 12: "ring", 13: "ammo" };

export const INVENTORY_SIZE = 28;

/** A gear setup someone built: item ids per worn slot and the 28 inventory slots. */
export interface Kit {
    name: string;
    worn: Partial<Record<GearSlot, number>>;
    inventory: (number | null)[];
}

export const emptyKit = (name = "My setup"): Kit => ({ name, worn: {}, inventory: Array(INVENTORY_SIZE).fill(null) });

/**
 * [kit] as one address value: `name~worn~inventory`. Worn is the 11 slots' ids joined by dots (empty for
 * none); the inventory is its slots the same way with repeats written `id*count`, trailing empties dropped.
 */
export function encodeKit(kit: Kit): string {
    const worn = WORN_SLOTS.map((slot) => kit.worn[slot] ?? "").join(".");
    const cells: string[] = [];
    const slots = [...kit.inventory];
    while (slots.length && slots[slots.length - 1] === null) slots.pop();
    for (let i = 0; i < slots.length; ) {
        let run = 1;
        while (i + run < slots.length && slots[i + run] === slots[i]) run++;
        const id = slots[i] === null ? "" : String(slots[i]);
        if (run > 1 && id) cells.push(`${id}*${run}`);
        else for (let n = 0; n < run; n++) cells.push(id);
        i += run;
    }
    return `${kit.name.replace(/~/g, "-").trim()}~${worn.replace(/\.+$/, "")}~${cells.join(".")}`;
}

/** The longest kit name an address may carry; a shared link otherwise puts any amount of text on the page. */
export const MAX_KIT_NAME = 40;

const idOf = (text: string): number | null => (/^\d{1,6}$/.test(text) ? Number(text) : null);

/** The kit an address value names; undefined when it isn't one. */
export function decodeKit(value: string | null): Kit | undefined {
    if (!value) return undefined;
    const parts = value.split("~");
    if (parts.length !== 3) return undefined;
    const [name, worn, inventory] = parts;
    const kit = emptyKit(name.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, MAX_KIT_NAME).trim() || "Custom");
    worn.split(".").forEach((text, i) => {
        const id = idOf(text);
        const slot = WORN_SLOTS[i];
        if (slot && id !== null) kit.worn[slot] = id;
    });
    let at = 0;
    for (const cell of inventory ? inventory.split(".") : []) {
        const [text, count] = cell.split("*");
        const times = count ? Math.min(INVENTORY_SIZE, Math.max(1, Number(count) || 1)) : 1;
        for (let n = 0; n < times && at < INVENTORY_SIZE; n++) kit.inventory[at++] = idOf(text);
    }
    return kit;
}

/**
 * [kit] with [id] worn in [slot]: a two-handed weapon takes the shield off, a shield takes a two-handed
 * weapon off, as the game does.
 */
export function wear(kit: Kit, slot: GearSlot, id: number | null, twoHanded: (id: number) => boolean): Kit {
    const worn = { ...kit.worn };
    if (id === null) delete worn[slot];
    else worn[slot] = id;
    if (id !== null && slot === "weapon" && twoHanded(id)) delete worn.shield;
    if (id !== null && slot === "shield" && worn.weapon !== undefined && twoHanded(worn.weapon)) delete worn.weapon;
    return { ...kit, worn };
}

/** [kit] with inventory slot [index] set to [id] (null empties it). */
export function stow(kit: Kit, index: number, id: number | null): Kit {
    const inventory = [...kit.inventory];
    inventory[index] = id;
    return { ...kit, inventory };
}

/** [kit] with inventory slots [from] and [to] swapped, as dragging does. */
export function swapSlots(kit: Kit, from: number, to: number): Kit {
    const inventory = [...kit.inventory];
    [inventory[from], inventory[to]] = [inventory[to], inventory[from]];
    return { ...kit, inventory };
}
