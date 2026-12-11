import type { Loadout, Player } from "osrs-sdk";
import { POUCH_CAPACITY, POUCH_STACK_MAX, PouchRune, PouchSetup, RuneStack, borrowPouchRunes, payRunes } from "../core/runes";
import { GEAR_ITEMS } from "../generated/gear-items";

/** A rune in a pouch: its name, cache id (for the icon) and count. */
export interface PouchSlot extends RuneStack {
    id: number;
}

/** What a pouch holds when the wiki names the rune but not how many. */
export const POUCH_DEFAULT_COUNT = 1000;

/** [runes] as pouch slots: the wiki's count or the default, capped at a full stack. */
export function pouchSlots(runes: readonly PouchRune[]): PouchSlot[] {
    return runes.map((rune) => {
        const [name, count] = Array.isArray(rune) ? rune : [rune, POUCH_DEFAULT_COUNT];
        const item = GEAR_ITEMS[name.toLowerCase()];
        if (!item) throw new Error(`Unknown rune "${name}": run npm run gen`);
        return { name: item.name, id: item.id, count: Math.min(count, POUCH_STACK_MAX) };
    });
}

const byLoadout = new Map<string, PouchSlot[]>();

/** The runes a pouch carried in the loadout named [loadout] starts with. */
export function setPouchRunes(loadout: string, runes: readonly PouchRune[]) {
    byLoadout.set(loadout, pouchSlots(runes));
}

/** The name of the rune pouch [loadout] carries, if any. */
function pouchIn(loadout: Loadout): string | undefined {
    for (const id of loadout.inventory) {
        const item = id === null ? undefined : POUCH_ITEMS.get(id);
        if (item) return item;
    }
    return undefined;
}

const POUCH_ITEMS = new Map(Object.keys(POUCH_CAPACITY).map((name) => [GEAR_ITEMS[name].id, GEAR_ITEMS[name].name]));

/**
 * Gives every kit in [loadouts] that carries a rune pouch but names no runes for it (a built kit, a page's
 * own kit) the runes [setups]' pouches hold, so no pouch starts empty by accident.
 */
export function fillPouches(loadouts: readonly Loadout[], setups: readonly PouchSetup[]) {
    for (const loadout of loadouts) {
        const pouch = pouchIn(loadout);
        if (pouch && !byLoadout.has(loadout.name)) setPouchRunes(loadout.name, borrowPouchRunes(setups, pouch));
    }
}

export const pouchRunesFor = (loadout: string): PouchSlot[] => (byLoadout.get(loadout) ?? []).map((slot) => ({ ...slot }));

/** The runes in one carried pouch; spells pay from it. */
export class Pouch {
    constructor(
        readonly name: string,
        readonly capacity: number,
        public runes: PouchSlot[],
    ) {}

    has(cost: Readonly<Record<string, number>>) {
        return payRunes(this.runes, cost) !== null;
    }

    /** Takes [cost] if the pouch holds it; a rune used up leaves its slot, as in game. */
    pay(cost: Readonly<Record<string, number>>) {
        const left = payRunes(this.runes, cost);
        if (!left) return false;
        this.runes = left.filter((slot) => slot.count > 0);
        pouchView.changed();
        return true;
    }
}

/** The first rune pouch in [player]'s inventory. */
export function pouchOf(player: Player): Pouch | undefined {
    for (const item of player.inventory) {
        const pouch = (item as { pouch?: unknown } | null)?.pouch;
        if (pouch instanceof Pouch) return pouch;
    }
    return undefined;
}

/** Which pouch is open on screen (its Open option), for the panel drawn over the game. */
class PouchView {
    private current: { pouch: Pouch; version: number } | null = null;
    private readonly listeners = new Set<() => void>();

    open(pouch: Pouch) {
        this.current = { pouch, version: 0 };
        this.emit();
    }

    close() {
        if (!this.current) return;
        this.current = null;
        this.emit();
    }

    changed() {
        if (this.current) this.current = { ...this.current, version: this.current.version + 1 };
        this.emit();
    }

    private emit() {
        this.listeners.forEach((listener) => listener());
    }

    readonly subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    readonly snapshot = () => this.current;
}

export const pouchView = new PouchView();
