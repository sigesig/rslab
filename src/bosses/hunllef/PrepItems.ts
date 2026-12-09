import { AttackStyle, AttackStyleTypes, ImageLoader, Item, MeleeWeapon, Player, Unit, loadLoadoutRegistry } from "osrs-sdk";
import type { AttackBonuses, ItemName, ProjectileOptions } from "osrs-sdk";
import { gv } from "../../assets";
import { chat } from "../../app/chat";
import type { Mode } from "./hunllef";
import {
    CorruptedPaddlefish,
    CrystalBody,
    CrystalBow,
    CrystalHalberd,
    CrystalHelm,
    CrystalLegs,
    CrystalPaddlefish,
    CrystalStaff,
    EgniolPotion,
    Paddlefish,
    Tier,
} from "./GauntletItems";
import { Bag, ITEMS, OBJS, PrepItem, STACKABLE, SlotBag, addGrym, crushShards, grindComponent, mixEgniol } from "./prep";

const NAMES: Record<Mode, Partial<Record<PrepItem, string>>> = {
    normal: {
        sceptre: "Crystal sceptre",
        axe: "Crystal axe",
        pickaxe: "Crystal pickaxe",
        harpoon: "Crystal harpoon",
        pestle: "Pestle and mortar",
        teleport_crystal: "Teleport crystal",
        escape_crystal: "Escape crystal",
        crystal_shard: "Crystal shards",
        crystal_shard_crushed: "Crystal dust",
        ore: "Crystal ore",
        bark: "Phren bark",
        fibre: "Linum tirinum",
        herb: "Grym leaf",
        generic_component: "Weapon frame",
        melee_component: "Crystal spike",
        ranged_component: "Crystalline bowstring",
        magic_component: "Crystal orb",
        vial_empty: "Vial",
        vial_water: "Water-filled vial",
        potion_unfinished: "Grym potion (unf)",
        raw_food: "Raw paddlefish",
        burnt_food: "Burnt fish",
    },
    corrupted: {
        sceptre: "Corrupted sceptre",
        axe: "Corrupted axe",
        pickaxe: "Corrupted pickaxe",
        harpoon: "Corrupted harpoon",
        pestle: "Pestle and mortar",
        teleport_crystal: "Corrupted teleport crystal",
        escape_crystal: "Corrupted escape crystal",
        crystal_shard: "Corrupted shards",
        crystal_shard_crushed: "Corrupted dust",
        ore: "Corrupted ore",
        bark: "Phren bark",
        fibre: "Linum tirinum",
        herb: "Grym leaf",
        generic_component: "Weapon frame",
        melee_component: "Corrupted spike",
        ranged_component: "Corrupted bowstring",
        magic_component: "Corrupted orb",
        vial_empty: "Vial",
        vial_water: "Water-filled vial",
        potion_unfinished: "Grym potion (unf)",
        raw_food: "Raw paddlefish",
        burnt_food: "Burnt fish",
    },
};

/**
 * An item that only matters inside the Gauntlet's prep phase (a tool, a resource, a vial): left click
 * is "Use", and using one on another (or on a node or station) does the Gauntlet's item steps.
 */
export class PrepThing extends Item {
    constructor(
        readonly key: PrepItem,
        readonly mode: Mode,
        quantity?: number,
    ) {
        super();
        if (quantity !== undefined) this.quantity = quantity;
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
    }

    override get cacheItemId() {
        return this.key ? gv(OBJS[this.mode][this.key]) : null;
    }

    override get itemName(): ItemName {
        return (this.key ? (NAMES[this.mode][this.key] ?? this.key) : "") as ItemName;
    }

    override get inventoryImage() {
        return this.key ? `item-icons/${gv(OBJS[this.mode][this.key])}.png` : "";
    }

    override get hasInventoryLeftClick() {
        return true;
    }

    override inventoryLeftClick(player: Player) {
        prepUse.click(player, this);
    }
}

const SCEPTRE_BONUSES = {
    attack: { stab: 8, slash: 10, crush: 16, magic: 0, range: 0 },
    defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    other: { meleeStrength: 20, rangedStrength: 0, magicDamage: 0, prayer: 0 },
    targetSpecific: { undead: 0, slayer: 0 },
};

/** The crystal sceptre: lights nodes, and a weak blunt weapon until a better one is sung (wiki). */
export class Sceptre extends MeleeWeapon {
    constructor(readonly mode: Mode) {
        super();
        this.bonuses = SCEPTRE_BONUSES;
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
    }

    get key(): PrepItem {
        return "sceptre";
    }

    override get cacheItemId() {
        return this.mode ? gv(OBJS[this.mode].sceptre) : null;
    }

    override get itemName(): ItemName {
        return (this.mode ? NAMES[this.mode].sceptre : "") as ItemName;
    }

    override get inventoryImage() {
        return this.mode ? `item-icons/${gv(OBJS[this.mode].sceptre)}.png` : "";
    }

    override attackStyles() {
        return [AttackStyle.ACCURATE, AttackStyle.AGGRESSIVECRUSH, AttackStyle.DEFENSIVE];
    }

    override attackStyleCategory(): AttackStyleTypes {
        return AttackStyleTypes.BLUNT;
    }

    override defaultStyle(): AttackStyle {
        return AttackStyle.AGGRESSIVECRUSH;
    }

    override hasSpecialAttack() {
        return false;
    }

    override get attackRange() {
        return 1;
    }

    override get attackSpeed() {
        return 5;
    }

    override attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}) {
        return super.attack(from, to, { ...bonuses, attackStyle: bonuses.attackStyle ?? "crush" }, options);
    }

    override get attackAnimationId() {
        return gv("seq.human_blunt_pound");
    }
}

/** The teleport crystal, a stack: back to the start room (the region decides where that is). */
export class TeleportCrystal extends PrepThing {
    constructor(mode: Mode, quantity = 1) {
        super("teleport_crystal", mode, quantity);
        this.defaultAction = "Activate";
    }

    override inventoryLeftClick(player: Player) {
        if (prepUse.pending) return prepUse.click(player, this);
        if (!prepUse.teleport?.(player)) return;
        bagOf(player, this.mode).take("teleport_crystal", 1);
    }
}

/** The escape crystal: leaves the Gauntlet at once (wiki Escape crystal (The Gauntlet)). */
export class EscapeCrystal extends PrepThing {
    constructor(mode: Mode) {
        super("escape_crystal", mode);
        this.defaultAction = "Activate";
    }

    override inventoryLeftClick(player: Player) {
        if (prepUse.pending) return prepUse.click(player, this);
        if (!prepUse.escape?.(player)) return;
        bagOf(player, this.mode).take("escape_crystal", 1);
    }
}

const TIER = (item: PrepItem) => Number(item.slice(-1)) as Tier;

/** A fresh engine item for [item] in [mode]: crystal gear, food and potions are the boss fight's own items. */
export function makePrepItem(item: PrepItem, mode: Mode, quantity = 1): Item {
    const corrupted = mode === "corrupted";
    if (item.startsWith("melee_t")) return new CrystalHalberd(TIER(item), corrupted);
    if (item.startsWith("ranged_t")) return new CrystalBow(TIER(item), corrupted);
    if (item.startsWith("magic_t")) return new CrystalStaff(TIER(item), corrupted);
    if (item.startsWith("helmet_t")) return new CrystalHelm(TIER(item), corrupted);
    if (item.startsWith("chestplate_t")) return new CrystalBody(TIER(item), corrupted);
    if (item.startsWith("platelegs_t")) return new CrystalLegs(TIER(item), corrupted);
    if (item.startsWith("potion_") && item !== "potion_unfinished") return new EgniolPotion(Number(item.slice(-1)));
    if (item === "food") return new Paddlefish();
    if (item === "combo_food") return corrupted ? new CorruptedPaddlefish() : new CrystalPaddlefish();
    if (item === "sceptre") return new Sceptre(mode);
    if (item === "teleport_crystal") return new TeleportCrystal(mode, quantity);
    if (item === "escape_crystal") return new EscapeCrystal(mode);
    return new PrepThing(item, mode, quantity > 1 || STACKABLE.has(item) ? quantity : undefined);
}

const nameCache = new Map<string, string>();

/** What the game calls [item] in [mode]. */
export function prepName(item: PrepItem, mode: Mode): string {
    const known = NAMES[mode][item];
    if (known) return known;
    const key = `${mode}:${item}`;
    let name = nameCache.get(key);
    if (name === undefined) {
        name = String(makePrepItem(item, mode).itemName);
        nameCache.set(key, name);
    }
    return name;
}

/** Which prep item an engine item is, by its cache id, or null for anything else. */
export function prepItemOf(item: Item | null | undefined, mode: Mode): PrepItem | null {
    if (!item) return null;
    if (item instanceof PrepThing) return item.key;
    if (item instanceof Sceptre) return "sceptre";
    const id = item.cacheItemId;
    return ITEMS.find((key) => gv(OBJS[mode][key]) === id) ?? null;
}

/** The player's inventory as a [Bag] of prep items. */
export function bagOf(player: Player, mode: Mode): SlotBag<Item> & Bag {
    return new SlotBag<Item>(
        player.inventory as (Item | null)[],
        (item) => prepItemOf(item, mode),
        (item) => item.quantity ?? 1,
        (item, n) => {
            item.quantity = n;
        },
        (item, n) => makePrepItem(item, mode, n),
    );
}

/** Whether [player] holds or wields [item]. */
export function holds(player: Player, item: PrepItem, mode: Mode): boolean {
    return bagOf(player, mode).count(item) > 0 || prepItemOf(player.equipment.weapon, mode) === item;
}

/**
 * "Use" from the inventory: the first click picks an item, the next one decides what it is used on.
 * Nodes and stations read [pending] for their "Use X ->" option. [teleport] and [escape] are set by the region.
 */
export const prepUse: {
    pending: PrepThing | null;
    mode: Mode;
    teleport: ((player: Player) => boolean) | null;
    escape: ((player: Player) => boolean) | null;
    click(player: Player, item: PrepThing): void;
    clear(): void;
} = {
    pending: null,
    mode: "corrupted",
    teleport: null,
    escape: null,
    click(player, item) {
        const first = this.pending;
        if (!first || first === item || !first.selected || !player.inventory.includes(first)) {
            this.pending = item;
            item.selected = true;
            return;
        }
        this.clear();
        combine(player, first.key, item.key, this.mode);
    },
    clear() {
        if (this.pending) this.pending.selected = false;
        this.pending = null;
    },
};

/** Item on item, either way round (server GauntletItems). */
function combine(player: Player, a: PrepItem, b: PrepItem, mode: Mode) {
    const pair = (x: PrepItem, y: PrepItem) => (a === x && b === y) || (a === y && b === x);
    const bag = bagOf(player, mode);
    const say = (message: string | null, done: string) => chat.push(message ?? done);
    if (pair("pestle", "crystal_shard")) {
        const failed = crushShards(bag);
        say(failed, "You crush some of your shards down to a powdery form.");
        if (!failed) void player.playAnimation(gv("seq.human_herbing_grind"));
        return;
    }
    for (const component of ["melee_component", "ranged_component", "magic_component"] as const) {
        if (pair("pestle", component)) {
            say(grindComponent(bag, component), "You grind the component down into crystal shards.");
            return;
        }
    }
    if (pair("herb", "vial_water")) {
        say(addGrym(bag), "You put the grym leaf into the vial of water.");
        void player.playAnimation(gv("seq.human_herbing_vial"));
        return;
    }
    if (pair("crystal_shard_crushed", "potion_unfinished")) {
        say(mixEgniol(bag), "You mix the crystal dust into your potion.");
        void player.playAnimation(gv("seq.human_herbing_vial"));
        return;
    }
    chat.push("Nothing interesting happens.");
}


/** The sceptre rides along to the boss with the rest of the kit, so the loadout registry must know it. */
void loadLoadoutRegistry().then((registry) => {
    for (const mode of ["normal", "corrupted"] as const)
        registry.set(
            gv(OBJS[mode].sceptre),
            new (class extends Sceptre {
                constructor() {
                    super(mode);
                }
            })(),
        );
});
