import type { Loadout } from "osrs-sdk";
import { GEAR_ITEMS, GearItem } from "../generated/gear-items";
import type { DpsItem, GearSlot } from "../core/dps";
import { INVENTORY_SIZE, Kit, SLOT_OF_WEAR, WORN_SLOTS, decodeKit, emptyKit } from "../core/kit";
import type { GearSetup } from "./gear";
import { gearItem } from "./gearCatalog";

/** Every item the sim can play (the gear setups' items and the builder's extras), by cache id. */
export const ITEM_BY_ID: ReadonlyMap<number, GearItem> = new Map(Object.values(GEAR_ITEMS).map((item) => [item.id, item]));

/** The slot an item is worn in; undefined for things that only go in the inventory. */
export const slotOf = (item: GearItem): GearSlot | undefined => (item.slot === null ? undefined : SLOT_OF_WEAR[item.slot]);

export const isTwoHanded = (id: number) => ITEM_BY_ID.get(id)?.twoHanded === true;

/** [setup] (item names) as a kit (item ids). */
export function kitOf(setup: GearSetup): Kit {
    const kit = emptyKit(setup.name);
    for (const [slot, name] of Object.entries(setup.worn) as [GearSlot, string][]) kit.worn[slot] = gearItem(name).id;
    kit.inventory = Array.from({ length: INVENTORY_SIZE }, (_, i) => (setup.inventory[i] ? gearItem(setup.inventory[i] as string).id : null));
    return kit;
}

/** What [kit] wears, as the DPS maths reads it. */
export function wornItems(kit: Kit): Partial<Record<GearSlot, DpsItem>> {
    const worn: Partial<Record<GearSlot, DpsItem>> = {};
    for (const slot of WORN_SLOTS) {
        const item = kit.worn[slot] === undefined ? undefined : ITEM_BY_ID.get(kit.worn[slot] as number);
        if (item) worn[slot] = item;
    }
    return worn;
}

/** The engine loadout name a built kit plays under. */
export const kitTitle = (kit: Kit) => `Custom: ${kit.name}`;

/** [kit] as an engine loadout. */
export function kitLoadout(kit: Kit): Loadout {
    const id = (slot: GearSlot) => kit.worn[slot] ?? null;
    return {
        name: kitTitle(kit),
        equipment: {
            helmet: id("head"),
            cape: id("cape"),
            necklace: id("neck"),
            ammo: id("ammo"),
            weapon: id("weapon"),
            chest: id("body"),
            offhand: id("shield"),
            legs: id("legs"),
            gloves: id("hands"),
            feet: id("feet"),
            ring: id("ring"),
        },
        inventory: Array.from({ length: INVENTORY_SIZE }, (_, i) => kit.inventory[i] ?? null),
    };
}

/**
 * The built kit a page address carries (&kit=), if any, keeping only items the sims know and worn items
 * in their own slot: a shared link can name any id.
 */
export function kitFromAddress(params: URLSearchParams): Kit | undefined {
    const kit = decodeKit(params.get("kit"));
    if (!kit) return undefined;
    const worn: Kit["worn"] = {};
    for (const slot of WORN_SLOTS) {
        const item = kit.worn[slot] === undefined ? undefined : ITEM_BY_ID.get(kit.worn[slot] as number);
        if (item && slotOf(item) === slot) worn[slot] = item.id;
    }
    return { ...kit, worn, inventory: kit.inventory.map((id) => (id !== null && ITEM_BY_ID.has(id) ? id : null)) };
}

const STORE = "rs-lab-kits";

/** Kits saved in this browser, newest first. */
export function savedKits(): Kit[] {
    try {
        const kits = JSON.parse(window.localStorage.getItem(STORE) ?? "[]");
        return Array.isArray(kits) ? kits.filter((kit) => kit && typeof kit.name === "string" && kit.worn && Array.isArray(kit.inventory)) : [];
    } catch {
        return [];
    }
}

/** Saves [kit] under its name, replacing a saved kit of the same name. */
export function saveKit(kit: Kit): Kit[] {
    const kits = [kit, ...savedKits().filter((saved) => saved.name !== kit.name)];
    window.localStorage.setItem(STORE, JSON.stringify(kits));
    return kits;
}

export function deleteKit(name: string): Kit[] {
    const kits = savedKits().filter((saved) => saved.name !== name);
    window.localStorage.setItem(STORE, JSON.stringify(kits));
    return kits;
}
