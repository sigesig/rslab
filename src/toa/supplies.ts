import type { Rng } from "../core/rng.js";

export type SupplyKind = "nectar" | "silk" | "tears" | "scarab" | "adrenaline" | "salts" | "ambrosia";

export interface SupplyInfo {
    name: string;
    /** Obj names by dose, one dose first. */
    objs: readonly string[];
    /** The inventory option that uses one dose. */
    action: string;
}

export const SUPPLIES: Record<SupplyKind, SupplyInfo> = {
    nectar: { name: "Nectar", objs: ["obj.toa_supply_heal_1", "obj.toa_supply_heal_2", "obj.toa_supply_heal_3", "obj.toa_supply_heal_4"], action: "Drink" },
    silk: { name: "Silk dressing", objs: ["obj.toa_supply_heal_overtime_1", "obj.toa_supply_heal_overtime_2"], action: "Apply" },
    tears: { name: "Tears of Elidinis", objs: ["obj.toa_supply_prayer_1", "obj.toa_supply_prayer_2", "obj.toa_supply_prayer_3", "obj.toa_supply_prayer_4"], action: "Drink" },
    scarab: { name: "Blessed crystal scarab", objs: ["obj.toa_supply_prayer_overtime_1", "obj.toa_supply_prayer_overtime_2"], action: "Crack" },
    adrenaline: { name: "Liquid adrenaline", objs: ["obj.toa_supply_energy_1", "obj.toa_supply_energy_2"], action: "Drink" },
    salts: { name: "Smelling salts", objs: ["obj.toa_supply_stats_1", "obj.toa_supply_stats_2"], action: "Crush" },
    ambrosia: { name: "Ambrosia", objs: ["obj.toa_supply_panicheal_1", "obj.toa_supply_panicheal_2"], action: "Drink" },
};

export const maxDoses = (kind: SupplyKind) => SUPPLIES[kind].objs.length;

export interface SupplyStack {
    kind: SupplyKind;
    count: number;
}

export const BUNDLE_NAMES = ["Life", "Chaos", "Power"] as const;
const CHAOS_RARE_ONE_IN = 8;

/** The spirit's three bundles (server ToaSupplies.roll): life, chaos and power, cut by the help invocations. */
export function rollBundles(rng: Rng, has: (key: string) => boolean): SupplyStack[][] {
    const factor = has("no_help_needed") ? 0.1 : has("need_less_help") ? 0.33 : has("need_some_help") ? 0.66 : 1;
    const amount = (base: number, guaranteed: boolean) => {
        const scaled = Math.floor(base * factor);
        return guaranteed ? Math.max(1, scaled) : scaled;
    };
    const rare = () => (rng.nextInt(CHAOS_RARE_ONE_IN) === 0 ? amount(1, false) : 0);
    const between = (min: number, max: number) => min + rng.nextInt(max - min + 1);
    const diet = has("on_a_diet");
    const life: SupplyStack[] = [
        { kind: "nectar", count: amount(5, true) },
        { kind: "tears", count: amount(5, true) },
        { kind: "silk", count: diet ? 0 : amount(3, false) },
        { kind: "scarab", count: amount(diet ? 5 : 3, true) },
        { kind: "ambrosia", count: amount(diet ? 3 : 2, true) },
    ];
    const chaos: SupplyStack[] = [
        { kind: "nectar", count: amount(between(1, 8), true) },
        { kind: "tears", count: amount(between(0, 6), false) },
        { kind: "salts", count: amount(between(0, 2), false) },
        { kind: "ambrosia", count: rare() },
        { kind: "adrenaline", count: rare() },
    ];
    const power: SupplyStack[] = [
        { kind: "salts", count: amount(2, true) },
        { kind: "adrenaline", count: amount(1, true) },
    ];
    return [life, chaos, power].map((bundle) => bundle.filter((s) => s.count > 0));
}

// ---- effects

export type CombatStat = "attack" | "strength" | "defence" | "range" | "magic";
export const COMBAT_STATS: readonly CombatStat[] = ["attack", "strength", "defence", "range", "magic"];

export interface StatBlock {
    hitpoint: number;
    prayer: number;
    attack: number;
    strength: number;
    defence: number;
    range: number;
    magic: number;
}

/** The parts of a raider the supplies touch. Run energy is in hundredths of a percent (0-10000). */
export interface SupplyBody {
    base: StatBlock;
    current: StatBlock;
    energy: number;
    /** Cures poison and keeps it off for [ticks]. */
    curePoison(ticks: number): void;
}

const NECTAR_HEAL = { percent: 15, constant: 3 };
const NECTAR_DRAIN = { percent: 5, constant: 5 };
const AMBROSIA_HP = { percent: 25, constant: 2 };
const AMBROSIA_PRAYER = { percent: 20, constant: 5 };
/** Ambrosia's poison immunity (wiki: 12 minutes). */
export const AMBROSIA_POISON_IMMUNITY = 1200;
const TEARS_STATS = { percent: 25, constant: 3 };
const TEARS_PRAYER = { percent: 25, constant: 10 };
const SILK = { interval: 5, pulses: 20, heal: 5, overMax: 5 };
const SCARAB = { interval: 4, pulses: 9, restore: 8 };
const SALTS = { interval: 25, duration: 800, percent: 16, constant: 11, energy: 2500 };
export const ADRENALINE_DURATION = 250;
const MAX_ENERGY = 10000;
const WARNING_LEAD = 17;

const amountOf = (base: number, p: { percent: number; constant: number }) => Math.floor((base * p.percent) / 100) + p.constant;

/** A boost: up by [amount], to at most base + amount, never lowering a higher level. */
function boost(body: SupplyBody, stat: keyof StatBlock, amount: number) {
    const cap = body.base[stat] + amount;
    if (body.current[stat] >= cap) return;
    body.current[stat] = Math.min(cap, body.current[stat] + amount);
}

/** A restore: only when drained, up by [amount] to at most base. */
function restoreDrained(body: SupplyBody, stat: keyof StatBlock, amount: number) {
    if (body.current[stat] >= body.base[stat]) return;
    body.current[stat] = Math.min(body.base[stat], body.current[stat] + amount);
}

/** The timed supply effects on one raider: silk dressing, scarab, smelling salts and adrenaline. */
export class SupplyEffects {
    ticks = 0;
    private silkLeft = 0;
    private silkNext = 0;
    private scarabLeft = 0;
    private scarabNext = 0;
    private saltsUntil = -1;
    private saltsNext = 0;
    private saltsWarned = false;
    private adrenalineUntil = -1;
    private adrenalineWarned = false;

    get specialCostDivisor(): number {
        return this.adrenalineUntil > this.ticks ? 2 : 1;
    }

    get saltsActive(): boolean {
        return this.saltsUntil > this.ticks;
    }

    /** Uses one dose of [kind]; returns the game message. */
    use(kind: SupplyKind, body: SupplyBody): string {
        switch (kind) {
            case "nectar":
                boost(body, "hitpoint", amountOf(body.base.hitpoint, NECTAR_HEAL));
                for (const stat of COMBAT_STATS) {
                    const current = body.current[stat];
                    if (current <= 1) continue;
                    body.current[stat] = current - Math.min(amountOf(current, NECTAR_DRAIN), current - 1);
                }
                return "You drink some of the nectar. It hurts! This was not made for mortals.";
            case "ambrosia":
                for (const [stat, p] of [["hitpoint", AMBROSIA_HP], ["prayer", AMBROSIA_PRAYER]] as const) {
                    const target = body.base[stat] + amountOf(body.base[stat], p);
                    body.current[stat] = Math.max(body.current[stat], target);
                }
                body.energy = MAX_ENERGY;
                body.curePoison(AMBROSIA_POISON_IMMUNITY);
                return "You drink the ambrosia. You feel reborn.";
            case "tears":
                for (const stat of COMBAT_STATS) restoreDrained(body, stat, amountOf(body.base[stat], TEARS_STATS));
                restoreDrained(body, "prayer", amountOf(body.base.prayer, TEARS_PRAYER));
                return "You drink some of the tears of Elidinis.";
            case "silk":
                this.silkLeft = SILK.pulses;
                this.silkNext = this.ticks;
                this.pulseSilk(body);
                return "You apply the silk dressing.";
            case "scarab":
                this.scarabLeft = SCARAB.pulses;
                this.scarabNext = this.ticks;
                this.pulseScarab(body);
                return "You crack the blessed crystal scarab.";
            case "salts":
                this.saltsUntil = this.ticks + SALTS.duration;
                this.saltsNext = this.ticks + SALTS.interval;
                this.saltsWarned = false;
                this.refreshSalts(body);
                return "You crush the smelling salts.";
            case "adrenaline":
                this.adrenalineUntil = this.ticks + ADRENALINE_DURATION;
                this.adrenalineWarned = false;
                return "You drink the liquid adrenaline.";
        }
    }

    /** One game tick; returns any messages (an effect wearing off or about to). */
    tick(body: SupplyBody): string[] {
        this.ticks++;
        const out: string[] = [];
        if (this.silkLeft > 0 && this.ticks >= this.silkNext) {
            this.pulseSilk(body);
            if (this.silkLeft === 0) out.push("The effects of the silk dressing have worn off.");
        }
        if (this.scarabLeft > 0 && this.ticks >= this.scarabNext) {
            this.pulseScarab(body);
            if (this.scarabLeft === 0) out.push("The effects of the blessed crystal scarab have worn off.");
        }
        if (this.saltsUntil >= 0) {
            const remaining = this.saltsUntil - this.ticks;
            if (remaining <= 0) {
                this.saltsUntil = -1;
                for (const stat of COMBAT_STATS) body.current[stat] = Math.min(body.current[stat], body.base[stat]);
                out.push("The effects of the smelling salts have worn off.");
            } else {
                if (!this.saltsWarned && remaining <= WARNING_LEAD) {
                    this.saltsWarned = true;
                    out.push("The effects of the smelling salts will wear off in 10 seconds.");
                }
                if (this.ticks >= this.saltsNext) {
                    this.saltsNext = this.ticks + SALTS.interval;
                    this.refreshSalts(body);
                }
            }
        }
        if (this.adrenalineUntil >= 0) {
            const remaining = this.adrenalineUntil - this.ticks;
            if (remaining <= 0) {
                this.adrenalineUntil = -1;
                out.push("The effects of the liquid adrenaline have worn off.");
            } else if (!this.adrenalineWarned && remaining <= WARNING_LEAD) {
                this.adrenalineWarned = true;
                out.push("The effects of the liquid adrenaline will wear off in 10 seconds.");
            }
        }
        return out;
    }

    private pulseSilk(body: SupplyBody) {
        this.silkLeft--;
        this.silkNext = this.ticks + SILK.interval;
        const cap = body.base.hitpoint + SILK.overMax;
        if (body.current.hitpoint < cap) body.current.hitpoint = Math.min(cap, body.current.hitpoint + SILK.heal);
    }

    private pulseScarab(body: SupplyBody) {
        this.scarabLeft--;
        this.scarabNext = this.ticks + SCARAB.interval;
        restoreDrained(body, "prayer", SCARAB.restore);
    }

    private refreshSalts(body: SupplyBody) {
        for (const stat of COMBAT_STATS) boost(body, stat, amountOf(body.base[stat], SALTS));
        body.energy = Math.min(MAX_ENERGY, body.energy + SALTS.energy);
    }
}

// ---- the supplies bag

export const BAG_SIZE = 28;

export interface Held {
    kind: SupplyKind;
    doses: number;
}

/** How the bag sees the raider's inventory slots: which hold supplies or the bag, and how to make them. */
export interface SlotAdapter<T> {
    supply(item: T | null): Held | null;
    isBag(item: T | null): boolean;
    make(held: Held): T;
    makeBag(): T;
}

export type BagResult = "ok" | "no-inventory-space" | "no-bag-space" | "claimed" | "empty";

export const BAG_MESSAGES: Record<Exclude<BagResult, "ok">, string> = {
    "no-inventory-space": "You do not have enough space in your inventory to withdraw your supplies.",
    "no-bag-space": "You need more space in your supply bag for additional supplies.",
    claimed: "The spirit gives you a strange look. You've clearly claimed all you can for now.",
    empty: "The bag disintegrates.",
};

/** The supplies bag's contents and every move in and out of it, over an inventory of [T]. */
export class SupplyBag<T> {
    readonly slots: (Held | null)[] = Array.from({ length: BAG_SIZE }, () => null);

    constructor(
        private readonly slotsOf: () => (T | null)[],
        private readonly adapter: SlotAdapter<T>,
    ) {}

    private get inventory(): (T | null)[] {
        return this.slotsOf();
    }

    get count(): number {
        return this.slots.filter(Boolean).length;
    }

    get held(): boolean {
        return this.inventory.some((item) => this.adapter.isBag(item));
    }

    private freeInventory(): number {
        return this.inventory.findIndex((item) => item === null || item === undefined);
    }

    /** Puts a whole bundle in the bag; a raider without a bag needs one free slot for it. */
    claim(bundle: SupplyStack[]): BagResult {
        const items = bundle.reduce((n, s) => n + s.count, 0);
        if (!this.held) {
            const free = this.freeInventory();
            if (free < 0) return "no-inventory-space";
            this.slots.fill(null);
            this.inventory[free] = this.adapter.makeBag();
        } else if (BAG_SIZE - this.count < items) return "no-bag-space";
        for (const stack of bundle) {
            for (let i = 0; i < stack.count; i++) {
                const at = this.slots.indexOf(null);
                if (at < 0) break;
                this.slots[at] = { kind: stack.kind, doses: maxDoses(stack.kind) };
            }
        }
        return "ok";
    }

    /** Moves bag slot [slot] into the first free inventory slot; the last item can take the bag's own slot. */
    withdraw(slot: number): BagResult {
        const held = this.slots[slot];
        if (!held) return "ok";
        let free = this.freeInventory();
        if (free < 0) {
            if (this.count !== 1) return "no-inventory-space";
            free = this.inventory.findIndex((item) => this.adapter.isBag(item));
            if (free < 0) return "no-inventory-space";
        }
        this.slots[slot] = null;
        this.inventory[free] = this.adapter.make(held);
        return this.disintegrateIfEmpty(free) ? "empty" : "ok";
    }

    withdrawFirst(): BagResult {
        const at = this.slots.findIndex(Boolean);
        return at < 0 ? "ok" : this.withdraw(at);
    }

    withdrawAll(): BagResult {
        for (let slot = 0; slot < BAG_SIZE; slot++) {
            if (!this.slots[slot]) continue;
            const result = this.withdraw(slot);
            if (result !== "ok") return result;
            if (this.count === 0) return "ok";
        }
        return "ok";
    }

    /** Tops up part-used supplies in the inventory from the bag, smallest bag doses first. */
    resupply(): BagResult {
        for (let i = 0; i < this.inventory.length; i++) {
            const held = this.adapter.supply(this.inventory[i]);
            if (!held) continue;
            const max = maxDoses(held.kind);
            let doses = held.doses;
            while (doses < max) {
                let source = -1;
                for (let s = 0; s < BAG_SIZE; s++) {
                    const b = this.slots[s];
                    if (b?.kind === held.kind && (source < 0 || b.doses < this.slots[source]!.doses)) source = s;
                }
                if (source < 0) break;
                const available = this.slots[source]!.doses;
                const taken = Math.min(available, max - doses);
                doses += taken;
                this.slots[source] = available > taken ? { kind: held.kind, doses: available - taken } : null;
            }
            if (doses !== held.doses) this.inventory[i] = this.adapter.make({ kind: held.kind, doses });
        }
        return this.disintegrateIfEmpty(-1) ? "empty" : "ok";
    }

    /** Puts the supply in inventory slot [invSlot] back into the bag. */
    store(invSlot: number): BagResult {
        const held = this.adapter.supply(this.inventory[invSlot]);
        if (!held || !this.held) return "ok";
        const at = this.slots.indexOf(null);
        if (at < 0) return "no-bag-space";
        this.slots[at] = { ...held };
        this.inventory[invSlot] = null;
        return "ok";
    }

    /** Drops bag slot [slot] (gone for good). */
    drop(slot: number): BagResult {
        if (!this.slots[slot]) return "ok";
        this.slots[slot] = null;
        return this.disintegrateIfEmpty(-1) ? "empty" : "ok";
    }

    /** The bag item vanishes once nothing is left inside; [keep] is a slot just filled from it. */
    private disintegrateIfEmpty(keep: number): boolean {
        if (this.count > 0) return false;
        const at = this.inventory.findIndex((item, i) => i !== keep && this.adapter.isBag(item));
        if (at >= 0) this.inventory[at] = null;
        return true;
    }
}
