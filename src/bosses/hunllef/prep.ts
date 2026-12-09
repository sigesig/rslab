import { Rng } from "../../core/rng.js";
import type { Gameval } from "../../generated/gamevals.js";
import type { Mode } from "./hunllef.js";
import { DEMI, MonsterKind, ResourceKind, Tier, tierOf } from "./maze.js";

/**
 * The Gauntlet's preparation phase apart from the map: the items, what the singing bowl makes from
 * what (server GauntletRecipes, wiki Crystal Singing Recipes), what monsters and nodes give (server
 * drop tables and GauntletKillDrops, wiki July 2026), and the item steps with a pestle and vials.
 */

/** Ticks before the Hunllef pulls the player in: 10 minutes, 7:30 in the Corrupted Gauntlet. */
export const PREP_TICKS: Record<Mode, number> = { normal: 1000, corrupted: 750 };

/** Seconds left at which the timer warns in the chatbox (clientscript gauntlet_timer). */
export const TIMER_WARNINGS: readonly number[] = [450, 300, 150, 60, 30, 10];
/** The timer flashes red from this many seconds left (clientscript gauntlet_timer). */
export const TIMER_FLASH_SECONDS = 10;

/** The warning due on the tick that leaves [ticksLeft], or null (a tick is 0.6 s; the client counts in seconds). */
export function timerWarning(ticksLeft: number): string | null {
    const seconds = TIMER_WARNINGS.find((s) => Math.ceil((s * 5) / 3) === ticksLeft);
    if (seconds === undefined) return null;
    return `Time remaining: ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export const ITEMS = [
    "sceptre",
    "axe",
    "pickaxe",
    "harpoon",
    "pestle",
    "teleport_crystal",
    "escape_crystal",
    "crystal_shard",
    "crystal_shard_crushed",
    "ore",
    "bark",
    "fibre",
    "herb",
    "generic_component",
    "melee_component",
    "ranged_component",
    "magic_component",
    "vial_empty",
    "vial_water",
    "potion_unfinished",
    "potion_1",
    "potion_2",
    "potion_3",
    "potion_4",
    "raw_food",
    "burnt_food",
    "food",
    "combo_food",
    "helmet_t1",
    "helmet_t2",
    "helmet_t3",
    "chestplate_t1",
    "chestplate_t2",
    "chestplate_t3",
    "platelegs_t1",
    "platelegs_t2",
    "platelegs_t3",
    "melee_t1",
    "melee_t2",
    "melee_t3",
    "magic_t1",
    "magic_t2",
    "magic_t3",
    "ranged_t1",
    "ranged_t2",
    "ranged_t3",
] as const;
export type PrepItem = (typeof ITEMS)[number];

/** One stack per slot, as many as fit in an int (wiki July 2026: ore, bark and linum stack too; teleport crystals always did). */
export const STACKABLE: ReadonlySet<PrepItem> = new Set(["crystal_shard", "crystal_shard_crushed", "ore", "bark", "fibre", "teleport_crystal"]);
export const MAX_STACK = 2 ** 31 - 1;

/** The cache item behind each prep item; Corrupted runs use the _hm items except the shared ones (server gauntletObj). */
export const OBJS: Record<Mode, Record<PrepItem, Gameval>> = {
    normal: {
        sceptre: "obj.gauntlet_sceptre",
        axe: "obj.gauntlet_axe",
        pickaxe: "obj.gauntlet_pickaxe",
        harpoon: "obj.gauntlet_harpoon",
        pestle: "obj.gauntlet_pestle",
        teleport_crystal: "obj.gauntlet_teleport_crystal",
        escape_crystal: "obj.gauntlet_escape_crystal",
        crystal_shard: "obj.gauntlet_crystal_shard",
        crystal_shard_crushed: "obj.gauntlet_crystal_shard_crushed",
        ore: "obj.gauntlet_ore",
        bark: "obj.gauntlet_bark",
        fibre: "obj.gauntlet_fibre",
        herb: "obj.gauntlet_herb",
        generic_component: "obj.gauntlet_generic_component",
        melee_component: "obj.gauntlet_melee_component",
        ranged_component: "obj.gauntlet_ranged_component",
        magic_component: "obj.gauntlet_magic_component",
        vial_empty: "obj.gauntlet_vial_empty",
        vial_water: "obj.gauntlet_vial_water",
        potion_unfinished: "obj.gauntlet_potion_unfinished",
        potion_1: "obj.gauntlet_potion_1",
        potion_2: "obj.gauntlet_potion_2",
        potion_3: "obj.gauntlet_potion_3",
        potion_4: "obj.gauntlet_potion_4",
        raw_food: "obj.gauntlet_raw_food",
        burnt_food: "obj.gauntlet_burnt_food",
        food: "obj.gauntlet_food",
        combo_food: "obj.gauntlet_combo_food",
        helmet_t1: "obj.gauntlet_helmet_t1",
        helmet_t2: "obj.gauntlet_helmet_t2",
        helmet_t3: "obj.gauntlet_helmet_t3",
        chestplate_t1: "obj.gauntlet_chestplate_t1",
        chestplate_t2: "obj.gauntlet_chestplate_t2",
        chestplate_t3: "obj.gauntlet_chestplate_t3",
        platelegs_t1: "obj.gauntlet_platelegs_t1",
        platelegs_t2: "obj.gauntlet_platelegs_t2",
        platelegs_t3: "obj.gauntlet_platelegs_t3",
        melee_t1: "obj.gauntlet_melee_t1",
        melee_t2: "obj.gauntlet_melee_t2",
        melee_t3: "obj.gauntlet_melee_t3",
        magic_t1: "obj.gauntlet_magic_t1",
        magic_t2: "obj.gauntlet_magic_t2",
        magic_t3: "obj.gauntlet_magic_t3",
        ranged_t1: "obj.gauntlet_ranged_t1",
        ranged_t2: "obj.gauntlet_ranged_t2",
        ranged_t3: "obj.gauntlet_ranged_t3",
    },
    corrupted: {
        sceptre: "obj.gauntlet_sceptre_hm",
        axe: "obj.gauntlet_axe_hm",
        pickaxe: "obj.gauntlet_pickaxe_hm",
        harpoon: "obj.gauntlet_harpoon_hm",
        pestle: "obj.gauntlet_pestle",
        teleport_crystal: "obj.gauntlet_teleport_crystal_hm",
        escape_crystal: "obj.gauntlet_escape_crystal_hm",
        crystal_shard: "obj.gauntlet_crystal_shard_hm",
        crystal_shard_crushed: "obj.gauntlet_crystal_shard_crushed_hm",
        ore: "obj.gauntlet_ore_hm",
        bark: "obj.gauntlet_bark_hm",
        fibre: "obj.gauntlet_fibre_hm",
        herb: "obj.gauntlet_herb_hm",
        generic_component: "obj.gauntlet_generic_component_hm",
        melee_component: "obj.gauntlet_melee_component_hm",
        ranged_component: "obj.gauntlet_ranged_component_hm",
        magic_component: "obj.gauntlet_magic_component_hm",
        vial_empty: "obj.gauntlet_vial_empty_hm",
        vial_water: "obj.gauntlet_vial_water",
        potion_unfinished: "obj.gauntlet_potion_unfinished",
        potion_1: "obj.gauntlet_potion_1",
        potion_2: "obj.gauntlet_potion_2",
        potion_3: "obj.gauntlet_potion_3",
        potion_4: "obj.gauntlet_potion_4",
        raw_food: "obj.gauntlet_raw_food",
        burnt_food: "obj.gauntlet_burnt_food",
        food: "obj.gauntlet_food",
        combo_food: "obj.gauntlet_combo_food_hm",
        helmet_t1: "obj.gauntlet_helmet_t1_hm",
        helmet_t2: "obj.gauntlet_helmet_t2_hm",
        helmet_t3: "obj.gauntlet_helmet_t3_hm",
        chestplate_t1: "obj.gauntlet_chestplate_t1_hm",
        chestplate_t2: "obj.gauntlet_chestplate_t2_hm",
        chestplate_t3: "obj.gauntlet_chestplate_t3_hm",
        platelegs_t1: "obj.gauntlet_platelegs_t1_hm",
        platelegs_t2: "obj.gauntlet_platelegs_t2_hm",
        platelegs_t3: "obj.gauntlet_platelegs_t3_hm",
        melee_t1: "obj.gauntlet_melee_t1_hm",
        melee_t2: "obj.gauntlet_melee_t2_hm",
        melee_t3: "obj.gauntlet_melee_t3_hm",
        magic_t1: "obj.gauntlet_magic_t1_hm",
        magic_t2: "obj.gauntlet_magic_t2_hm",
        magic_t3: "obj.gauntlet_magic_t3_hm",
        ranged_t1: "obj.gauntlet_ranged_t1_hm",
        ranged_t2: "obj.gauntlet_ranged_t2_hm",
        ranged_t3: "obj.gauntlet_ranged_t3_hm",
    },
};

/** What the player holds, by item: counts across slots, and all-or-nothing adds and takes. */
export interface Bag {
    count(item: PrepItem): number;
    /** Adds [amount], or nothing at all when it doesn't fit. */
    add(item: PrepItem, amount: number): boolean;
    /** Takes [amount], or nothing at all when there aren't that many. */
    take(item: PrepItem, amount: number): boolean;
}

/**
 * A 28-slot inventory over any slot type: stackables share one slot, everything else one slot each.
 * The sim runs it over engine items; tests run it over plain stacks.
 */
export class SlotBag<T> implements Bag {
    constructor(
        private readonly slots: (T | null)[],
        private readonly itemOf: (slot: T) => PrepItem | null,
        private readonly quantity: (slot: T) => number,
        private readonly setQuantity: (slot: T, quantity: number) => void,
        private readonly make: (item: PrepItem, quantity: number) => T,
    ) {}

    private holding(item: PrepItem): number[] {
        const out: number[] = [];
        this.slots.forEach((slot, i) => {
            if (slot !== null && slot !== undefined && this.itemOf(slot) === item) out.push(i);
        });
        return out;
    }

    count(item: PrepItem): number {
        return this.holding(item).reduce((n, i) => n + (STACKABLE.has(item) ? this.quantity(this.slots[i]!) : 1), 0);
    }

    free(): number {
        return this.slots.filter((slot) => slot === null || slot === undefined).length;
    }

    /** Whether [amount] more of [item] would fit. */
    fits(item: PrepItem, amount: number): boolean {
        if (amount <= 0) return true;
        if (!STACKABLE.has(item)) return this.free() >= amount;
        const stack = this.holding(item)[0];
        if (stack === undefined) return this.free() >= 1 && amount <= MAX_STACK;
        return this.quantity(this.slots[stack]!) + amount <= MAX_STACK;
    }

    add(item: PrepItem, amount: number): boolean {
        amount = Math.floor(amount);
        if (amount <= 0) return amount === 0;
        if (!this.fits(item, amount)) return false;
        if (STACKABLE.has(item)) {
            const stack = this.holding(item)[0];
            if (stack !== undefined) this.setQuantity(this.slots[stack]!, this.quantity(this.slots[stack]!) + amount);
            else this.slots[this.firstFree()] = this.make(item, amount);
            return true;
        }
        for (let i = 0; i < amount; i++) this.slots[this.firstFree()] = this.make(item, 1);
        return true;
    }

    take(item: PrepItem, amount: number): boolean {
        amount = Math.floor(amount);
        if (amount <= 0) return amount === 0;
        if (this.count(item) < amount) return false;
        let left = amount;
        for (const i of this.holding(item)) {
            if (left <= 0) break;
            const slot = this.slots[i]!;
            const have = STACKABLE.has(item) ? this.quantity(slot) : 1;
            const used = Math.min(have, left);
            left -= used;
            if (have - used > 0) this.setQuantity(slot, have - used);
            else this.slots[i] = null;
        }
        return true;
    }

    private firstFree(): number {
        return this.slots.findIndex((slot) => slot === null || slot === undefined);
    }
}

export interface Recipe {
    product: PrepItem;
    materials: [PrepItem, number][];
    /** Crafting and Smithing experience each: half the shards sung (wiki Singing Bowl; 25 for a teleport crystal since July 2026). */
    xp: number;
}

const recipe = (product: PrepItem, materials: [PrepItem, number][]): Recipe => ({
    product,
    materials,
    xp: (materials.find(([item]) => item === "crystal_shard")?.[1] ?? 0) / 2,
});

const ARMOUR = ["helmet", "chestplate", "platelegs"] as const;
const WEAPONS = [
    ["melee", "melee_component"],
    ["magic", "magic_component"],
    ["ranged", "ranged_component"],
] as const;

const tierItem = (piece: string, tier: number) => `${piece}_t${tier}` as PrepItem;

/** The tier the bowl offers next for [piece]: one above the best held, at most 3 (server GauntletRecipes). */
function nextTier(piece: string, holds: (item: PrepItem) => boolean): number {
    let highest = 0;
    for (let tier = 1; tier <= 3; tier++) if (holds(tierItem(piece, tier))) highest = tier;
    return Math.min(3, highest + 1);
}

/** The singing bowl's menu for what the player holds (server GauntletRecipes.resolve). */
export function recipes(holds: (item: PrepItem) => boolean): Recipe[] {
    const armour = ARMOUR.map((piece): Recipe => {
        const tier = nextTier(piece, holds);
        const heavy = piece === "chestplate";
        const [shards, mats] = tier === 1 ? [50, 1] : tier === 2 ? [heavy ? 100 : 50, heavy ? 2 : 1] : [100, 2];
        const materials: [PrepItem, number][] = [
            ["crystal_shard", shards],
            ["ore", mats],
            ["bark", mats],
            ["fibre", mats],
        ];
        if (tier > 1) materials.push([tierItem(piece, tier - 1), 1]);
        return recipe(tierItem(piece, tier), materials);
    });
    const weapons = WEAPONS.map(([style, component]): Recipe => {
        const tier = nextTier(style, holds);
        const previous = tierItem(style, tier - 1);
        if (tier === 1) return recipe(tierItem(style, 1), [["generic_component", 1]]);
        if (tier === 2) return recipe(tierItem(style, 2), [["crystal_shard", 50], [previous, 1]]);
        return recipe(tierItem(style, 3), [[previous, 1], [component, 1]]);
    });
    return [
        recipe("teleport_crystal", [["crystal_shard", 50]]),
        recipe("vial_empty", [["crystal_shard", 10]]),
        ...armour,
        ...weapons,
        recipe("combo_food", [
            ["crystal_shard", 10],
            ["food", 1],
        ]),
        recipe("escape_crystal", [["crystal_shard", 200]]),
    ];
}

export const canMake = (bag: Bag, recipe: Recipe) => recipe.materials.every(([item, n]) => bag.count(item) >= n);

/**
 * Sings one [recipe]: takes the materials and gives the product, or changes nothing and says why
 * (server craftOne, which puts the materials back when the product doesn't fit).
 */
export function sing(bag: Bag, recipe: Recipe): string | null {
    if (!canMake(bag, recipe)) return "You don't have the materials to make that.";
    const taken: [PrepItem, number][] = [];
    for (const [item, n] of recipe.materials) {
        if (!bag.take(item, n)) {
            for (const [back, m] of taken) bag.add(back, m);
            return "You don't have the materials to make that.";
        }
        taken.push([item, n]);
    }
    if (!bag.add(recipe.product, 1)) {
        for (const [back, m] of taken) bag.add(back, m);
        return "You don't have enough inventory space.";
    }
    return null;
}

/** Shards a pestle crushes at a time, and dust an egniol potion takes (server GauntletItems). */
export const CRUSH_COUNT = 10;
/** Shards a ground-down spike, orb or bowstring gives (wiki). */
export const COMPONENT_SHARDS = 80;

/** Crushes ten shards into ten dust; a message when it can't. */
export function crushShards(bag: Bag): string | null {
    if (bag.count("crystal_shard") < CRUSH_COUNT) return `You need at least ${CRUSH_COUNT} crystal shards to do that.`;
    if (!bag.take("crystal_shard", CRUSH_COUNT)) return `You need at least ${CRUSH_COUNT} crystal shards to do that.`;
    if (!bag.add("crystal_shard_crushed", CRUSH_COUNT)) {
        bag.add("crystal_shard", CRUSH_COUNT);
        return "You don't have enough inventory space.";
    }
    return null;
}

export function grindComponent(bag: Bag, component: "melee_component" | "ranged_component" | "magic_component"): string | null {
    if (!bag.take(component, 1)) return null;
    if (!bag.add("crystal_shard", COMPONENT_SHARDS)) {
        bag.add(component, 1);
        return "You don't have enough inventory space.";
    }
    return null;
}

/** Grym leaf into a vial of water: an unfinished egniol potion. */
export function addGrym(bag: Bag): string | null {
    if (bag.count("herb") < 1 || bag.count("vial_water") < 1) return null;
    bag.take("herb", 1);
    bag.take("vial_water", 1);
    bag.add("potion_unfinished", 1);
    return null;
}

/** Ten crystal dust into an unfinished potion: egniol (3). */
export function mixEgniol(bag: Bag): string | null {
    if (bag.count("crystal_shard_crushed") < CRUSH_COUNT) return `You need ${CRUSH_COUNT} crystal dust to finish the potion.`;
    if (bag.count("potion_unfinished") < 1) return null;
    bag.take("crystal_shard_crushed", CRUSH_COUNT);
    bag.take("potion_unfinished", 1);
    bag.add("potion_3", 1);
    return null;
}

/** Every empty vial filled at once (a fishing spot), or one (the pump, a tick apart). */
export function fillVials(bag: Bag, all: boolean): number {
    const n = all ? bag.count("vial_empty") : Math.min(1, bag.count("vial_empty"));
    if (n === 0 || !bag.take("vial_empty", n)) return 0;
    bag.add("vial_water", n);
    return n;
}

/** Cooks one raw paddlefish. It stops burning at Cooking 47 (wiki); sim players are maxed, so it never burns. */
export function cook(bag: Bag): boolean {
    if (!bag.take("raw_food", 1)) return false;
    bag.add("food", 1);
    return true;
}

export interface Drop {
    item: PrepItem;
    count: number;
}

interface TableEntry {
    weight: number;
    item: PrepItem | null;
    min: number;
    max: number;
}

interface DropTable {
    shards: [number, number];
    total: number;
    entries: TableEntry[];
}

const entry = (weight: number, item: PrepItem | null, min = 1, max = min): TableEntry => ({ weight, item, min, max });

/** Per tier, the same for every kind and both modes (server drop tables, wiki July 2026). */
const TABLES: Record<Tier, DropTable> = {
    weak: {
        shards: [20, 30],
        total: 24,
        entries: [entry(9, null), entry(9, "crystal_shard", 3, 7), entry(3, "raw_food", 1, 3), entry(2, "herb"), entry(1, "teleport_crystal")],
    },
    strong: {
        shards: [80, 100],
        total: 21,
        entries: [entry(6, null), entry(9, "crystal_shard", 7, 14), entry(3, "raw_food", 2, 4), entry(2, "herb"), entry(1, "teleport_crystal")],
    },
    demi: {
        shards: [50, 60],
        total: 18,
        entries: [entry(3, null), entry(9, "crystal_shard", 10, 21), entry(3, "raw_food", 3, 5), entry(2, "herb"), entry(1, "teleport_crystal")],
    },
};

const STRONG_FRAME_NUMERATOR = 2;
const STRONG_FRAME_DENOMINATOR = 7;
const STRONG_GUARANTEE_AFTER = 2;
const COMPONENTS = ["melee_component", "ranged_component", "magic_component"] as const;
const OWN_COMPONENT: Partial<Record<MonsterKind, (typeof COMPONENTS)[number]>> = {
    bear: "melee_component",
    dark_beast: "ranged_component",
    dragon: "magic_component",
};

/** Odds a gathered resource also gives shards, and how many (wiki: 1/3 for 10-30). */
const SHARD_ODDS = 3;
const SHARD_RANGE: [number, number] = [10, 30];

/** What a run remembers between kills: frames handed out, components owned. */
export class PrepLoot {
    weakFrameGiven = false;
    strongKillsWithoutFrame = 0;
    componentsObtained = 0;

    constructor(private readonly rng: Rng) {}

    private roll([min, max]: [number, number]) {
        return min + this.rng.nextInt(max - min + 1);
    }

    /**
     * A kill's drops: shards straight into the pack (wiki), then the frame and component rules and one
     * roll on the tier's table (server GauntletKillDrops).
     */
    kill(kind: MonsterKind): Drop[] {
        const tier = tierOf(kind);
        const table = TABLES[tier];
        const drops: Drop[] = [{ item: "crystal_shard", count: this.roll(table.shards) }];
        if (this.frameDrops(tier)) drops.push({ item: "generic_component", count: 1 });
        if (DEMI.includes(kind)) {
            const component = this.componentFor(kind);
            if (component) drops.push({ item: component, count: 1 });
        }
        let pick = this.rng.nextInt(table.total);
        for (const e of table.entries) {
            if (pick < e.weight) {
                if (e.item) drops.push({ item: e.item, count: this.roll([e.min, e.max]) });
                break;
            }
            pick -= e.weight;
        }
        return drops;
    }

    private frameDrops(tier: Tier): boolean {
        if (tier === "weak") {
            const drop = !this.weakFrameGiven || this.rng.nextInt(4) === 0;
            this.weakFrameGiven = true;
            return drop;
        }
        if (tier === "strong") {
            const drop = this.strongKillsWithoutFrame >= STRONG_GUARANTEE_AFTER || this.rng.nextInt(STRONG_FRAME_DENOMINATOR) < STRONG_FRAME_NUMERATOR;
            this.strongKillsWithoutFrame = drop ? 0 : this.strongKillsWithoutFrame + 1;
            return drop;
        }
        return true;
    }

    /** A demi-boss's own component first; once owned, any not yet owned (wiki). */
    private componentFor(kind: MonsterKind): (typeof COMPONENTS)[number] | null {
        const own = OWN_COMPONENT[kind];
        if (!own) return null;
        let pick = COMPONENTS.indexOf(own);
        if (this.componentsObtained & (1 << pick)) {
            const missing = COMPONENTS.map((_, i) => i).filter((i) => !(this.componentsObtained & (1 << i)));
            if (!missing.length) return null;
            pick = this.rng.pick(missing);
        }
        this.componentsObtained |= 1 << pick;
        return COMPONENTS[pick];
    }

    /** Shards that come with one gathered resource, or 0. */
    gatherShards(): number {
        return this.rng.nextInt(SHARD_ODDS) === 0 ? this.roll(SHARD_RANGE) : 0;
    }
}

/** Gathering: what each node gives, the tool it needs and its experience (server GauntletGathering, wiki). */
export const GATHER: Record<ResourceKind, { product: PrepItem; tool: PrepItem | null; option: string; xp: number; full: string; start: string; last: string }> = {
    deposit: { product: "ore", tool: "pickaxe", option: "Mine", xp: 10, full: "You can't carry any more ore.", start: "You swing your pickaxe at the rock.", last: "The deposit is depleted." },
    phren: { product: "bark", tool: "axe", option: "Chop", xp: 10, full: "You can't carry any more bark.", start: "You swing your axe at the roots.", last: "The roots are depleted." },
    linum: { product: "fibre", tool: null, option: "Pick", xp: 1, full: "You can't carry any more fibre.", start: "You pick some fibre from the plant.", last: "You pick some fibre from the plant." },
    grym: { product: "herb", tool: null, option: "Pick", xp: 1, full: "You can't carry any more herbs.", start: "You pick a herb from the roots.", last: "You pick a herb from the roots." },
    fishing: { product: "raw_food", tool: "harpoon", option: "Fish", xp: 10, full: "You can't carry any more fish.", start: "You start harpooning fish.", last: "You catch the last of the fish." },
};

/** Ticks between gathers (server CYCLE). */
export const GATHER_CYCLE = 3;

/** Starting kit (wiki): the tools, a pestle and a teleport crystal, the sceptre in hand. */
export const STARTING_KIT: readonly PrepItem[] = ["axe", "pickaxe", "harpoon", "pestle", "teleport_crystal"];
/** What the tool storage gives back when it is missing (server GauntletStations). */
export const TOOLS: readonly PrepItem[] = ["axe", "pickaxe", "harpoon", "pestle", "sceptre"];
