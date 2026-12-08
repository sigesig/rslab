import { Item, Player, Potion, loadLoadoutRegistry } from "osrs-sdk";
import type { UnitEquipment } from "osrs-sdk";

export interface CarriedItem {
    id: number;
    doses?: number;
    quantity?: number;
}

/** What a raider takes from one room to the next: what they hold and wear, and how they are. */
export interface Carry {
    stats: Record<string, number>;
    inventory: (CarriedItem | null)[];
    equipment: Record<string, CarriedItem | null>;
    stamina: number;
    ticks: number;
    extras?: Record<string, unknown>;
}

/** State beyond items and stats that rides along between rooms (a ToA supplies bag), by name. */
export const carryExtras = new Map<string, { save(player: Player): unknown; load(player: Player, saved: unknown): void }>();

function carryItem(item: Item | null | undefined): CarriedItem | null {
    if (!item || typeof item.cacheItemId !== "number") return null;
    const out: CarriedItem = { id: item.cacheItemId };
    if (item instanceof Potion) out.doses = item.doses;
    if (item.quantity !== undefined) out.quantity = item.quantity;
    return out;
}

export function snapshot(player: Player, ticks: number): Carry {
    const equipment: Record<string, CarriedItem | null> = {};
    for (const [slot, item] of Object.entries(player.equipment)) equipment[slot] = carryItem(item as Item | null);
    return {
        stats: { ...(player.currentStats as unknown as Record<string, number>) },
        inventory: player.inventory.map((item) => carryItem(item)),
        equipment,
        stamina: player.effects.stamina,
        ticks,
        extras: Object.fromEntries([...carryExtras].map(([name, extra]) => [name, extra.save(player)])),
    };
}

/** Puts [carry] back on a raider who just entered the next room (after the room's loadout). */
export async function restore(player: Player, carry: Carry) {
    const registry = await loadLoadoutRegistry();
    const make = (carried: CarriedItem | null): Item | null => {
        if (!carried) return null;
        const known = registry.get(carried.id);
        if (!known) return null;
        const item = new (known.constructor as new () => Item)();
        if (item instanceof Potion && carried.doses !== undefined) {
            item.doses = carried.doses;
            item.updateInventorySprite();
        }
        if (carried.quantity !== undefined) item.quantity = carried.quantity;
        return item;
    };
    const equipment = {} as Record<string, Item | null>;
    for (const [slot, carried] of Object.entries(carry.equipment)) equipment[slot] = make(carried);
    player.setUnitOptions({ equipment: equipment as unknown as UnitEquipment, inventory: carry.inventory.map(make) as Item[] });
    Object.assign(player.currentStats, carry.stats);
    player.effects.stamina = carry.stamina;
    for (const [name, saved] of Object.entries(carry.extras ?? {})) carryExtras.get(name)?.load(player, saved);
}
