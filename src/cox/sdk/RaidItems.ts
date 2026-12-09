import { AttackStyle, AttackStyleTypes, ImageLoader, Item, MeleeWeapon, Player, Potion, Unit, loadLoadoutRegistry } from "osrs-sdk";
import type { AttackBonuses, ItemName, ProjectileOptions } from "osrs-sdk";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { PLAYER_POISON } from "./FxBridge";
import { addToStacks, countStacks, takeFromStacks } from "../../core/stacks";

const AXE_ICON = `item-icons/${gv("obj.dragon_axe")}.png`;

/** A dragon axe, for felling the Muttadiles' meat tree. */
export class Axe extends Item {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(AXE_ICON);
    }

    override get itemName(): ItemName {
        return "Dragon axe" as ItemName;
    }

    override get cacheItemId() {
        return gv("obj.dragon_axe");
    }

    override get inventoryImage() {
        return AXE_ICON;
    }
}

/** Raid items loadouts can name; the engine already holds its registry, so this resolves at once. */
void loadLoadoutRegistry().then((registry) => registry.set(gv("obj.dragon_axe"), new Axe()));

const PICKAXE_ICON = `item-icons/${gv("obj.dragon_pickaxe")}.png`;
/** Mining requirement of a dragon pickaxe (the Guardians' damage formula reads it). */
export const DRAGON_PICKAXE_LEVEL = 61;

/**
 * A dragon pickaxe as a weapon (wiki bonuses): stabs with Spike/Impale/Block, crushes with Smash.
 * The engine has no pickaxe combat-tab icons, so the tab borrows the axe's.
 */
export class DragonPickaxe extends MeleeWeapon {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(PICKAXE_ICON);
        this.bonuses = {
            attack: { stab: 38, slash: -2, crush: 32, magic: 0, range: 0 },
            defence: { stab: 0, slash: 1, crush: 0, magic: 0, range: 0 },
            other: { meleeStrength: 42, rangedStrength: 0, magicDamage: 0, prayer: 0 },
            targetSpecific: { undead: 0, slayer: 0 },
        };
    }

    override get cacheItemId() {
        return gv("obj.dragon_pickaxe");
    }

    override get itemName(): ItemName {
        return "Dragon pickaxe" as ItemName;
    }

    override get inventoryImage() {
        return PICKAXE_ICON;
    }

    override get weight() {
        return 2.4;
    }

    override attackStyles() {
        return [AttackStyle.ACCURATE, AttackStyle.STAB, AttackStyle.AGGRESSIVECRUSH, AttackStyle.DEFENSIVE];
    }

    override attackStyleCategory(): AttackStyleTypes {
        return AttackStyleTypes.PICKAXE;
    }

    override defaultStyle(): AttackStyle {
        return AttackStyle.STAB;
    }

    override get isTwoHander() {
        return false;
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

    private get smashing() {
        return this.attackStyle() === AttackStyle.AGGRESSIVECRUSH;
    }

    override attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}) {
        return super.attack(from, to, { ...bonuses, attackStyle: bonuses.attackStyle ?? (this.smashing ? "crush" : "stab") }, options);
    }

    override get attackAnimationId() {
        return gv(this.smashing ? "seq.human_blunt_spike" : "seq.human_blunt_pound");
    }
}

void loadLoadoutRegistry().then((registry) => registry.set(gv("obj.dragon_pickaxe"), new DragonPickaxe()));

const ANTIVENOM_DOSES: Gameval[] = ["obj.antivenom_1", "obj.antivenom_2", "obj.antivenom_3", "obj.antivenom_4"];
const doseIcon = (doses: number) => `item-icons/${gv(ANTIVENOM_DOSES[doses - 1])}.png`;
/** Anti-venom+ keeps poison off for 15 minutes (wiki). */
const ANTIVENOM_IMMUNITY = 1500;

/** Anti-venom+: cures poison at once and stops new poison for fifteen minutes. */
export class AntiVenomPlus extends Potion {
    constructor(doses = 4) {
        super();
        this.doses = doses;
        this.updateInventorySprite();
    }

    override get cacheItemId() {
        return gv(ANTIVENOM_DOSES[Math.max(1, this.doses) - 1]);
    }

    override get itemName(): ItemName {
        return "Anti-venom+" as ItemName;
    }

    override get inventoryImage() {
        return doseIcon(Math.max(1, this.doses ?? 4));
    }

    override drink(player: Player) {
        super.drink(player);
        PLAYER_POISON.get(player)?.cure(ANTIVENOM_IMMUNITY);
        chat.push("You drink some of your anti-venom potion.");
    }

    override updateInventorySprite() {
        this.inventorySprite = this.doses > 0 ? ImageLoader.createImage(doseIcon(this.doses)) : this.vial;
    }
}

void loadLoadoutRegistry().then((registry) => registry.set(gv("obj.antivenom_4"), new AntiVenomPlus()));

const KINDLING_ICON = `item-icons/${gv("obj.raids_wood")}.png`;
const TINDERBOX_ICON = `item-icons/${gv("obj.tinderbox")}.png`;

/** Raid kindling, stackable to 28 a slot (wiki), for the ice demon's braziers. */
export class Kindling extends Item {
    constructor(quantity = 1) {
        super();
        this.quantity = quantity;
        this.inventorySprite = ImageLoader.createImage(KINDLING_ICON);
    }

    override get cacheItemId() {
        return gv("obj.raids_wood");
    }

    override get itemName(): ItemName {
        return "Kindling" as ItemName;
    }

    override get inventoryImage() {
        return KINDLING_ICON;
    }
}

/** A tinderbox, for lighting braziers. */
export class Tinderbox extends Item {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(TINDERBOX_ICON);
    }

    override get cacheItemId() {
        return gv("obj.tinderbox");
    }

    override get itemName(): ItemName {
        return "Tinderbox" as ItemName;
    }

    override get inventoryImage() {
        return TINDERBOX_ICON;
    }
}

void loadLoadoutRegistry().then((registry) => registry.set(gv("obj.tinderbox"), new Tinderbox()));

const isKindling = (item: Item | null): item is Kindling => item instanceof Kindling;

export function kindlingCount(player: Player): number {
    return countStacks(player.inventory, isKindling);
}

/** Adds up to [amount] kindling (stacks of [stack]); returns how many fit. */
export function addKindling(player: Player, amount: number, stack: number): number {
    return addToStacks(player.inventory, isKindling, (n) => new Kindling(n), amount, stack);
}

/** Takes up to [amount] kindling out of the inventory; returns how many it took. */
export function takeKindling(player: Player, amount: number): number {
    return takeFromStacks(player.inventory, isKindling, amount);
}

const KEYSTONE_ICON = `item-icons/${gv("obj.raids_tightrope_keystone")}.png`;

/** The keystone crystal from past the tightrope; it dispels the room's barrier. */
export class KeystoneCrystal extends Item {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(KEYSTONE_ICON);
    }

    override get cacheItemId() {
        return gv("obj.raids_tightrope_keystone");
    }

    override get itemName(): ItemName {
        return "Keystone crystal" as ItemName;
    }

    override get inventoryImage() {
        return KEYSTONE_ICON;
    }
}

const isKeystone = (item: Item | null): item is KeystoneCrystal => item instanceof KeystoneCrystal;

/** Puts the keystone in a free slot; false when the inventory is full. */
export function addKeystone(player: Player): boolean {
    const slot = player.inventory.findIndex((item) => !item);
    if (slot < 0) return false;
    player.inventory[slot] = new KeystoneCrystal();
    return true;
}

/** Takes the keystone out of the inventory; false when the player has none. */
export function takeKeystone(player: Player): boolean {
    const slot = player.inventory.findIndex(isKeystone);
    if (slot < 0) return false;
    (player.inventory as (Item | null)[])[slot] = null;
    return true;
}

const HAMMER_ICON = `item-icons/${gv("obj.hammer")}.png`;

/** A hammer, for stunning jewelled crabs. */
export class Hammer extends Item {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(HAMMER_ICON);
    }

    override get cacheItemId() {
        return gv("obj.hammer");
    }

    override get itemName(): ItemName {
        return "Hammer" as ItemName;
    }

    override get inventoryImage() {
        return HAMMER_ICON;
    }
}

/** Puts a hammer in a free slot; false when the inventory is full. */
export function addHammer(player: Player): boolean {
    const slot = player.inventory.findIndex((item) => !item);
    if (slot < 0) return false;
    player.inventory[slot] = new Hammer();
    return true;
}

/** Blunt weapons that smash a crab as well as a hammer does (wiki). */
const BLUNT_WEAPONS = ["Elder maul", "Dragon warhammer", "Abyssal bludgeon", "Granite maul", "Torag's hammers"];

/** Whether the player can smash a crab: a hammer in the pack or a blunt weapon in hand. */
export function canSmash(player: Player): boolean {
    const weapon = player.equipment.weapon?.itemName as string | undefined;
    return player.inventory.some((item) => item instanceof Hammer) || (!!weapon && BLUNT_WEAPONS.includes(weapon));
}

const GRUBS_ICON = `item-icons/${gv("obj.raids_thievingchest_grubs")}.png`;
const BAT_ICON = `item-icons/${gv("obj.raids_bat6_raw")}.png`;

/** Cavern grubs, stackable to 28 a slot (wiki), for the corrupted scavenger's trough. */
export class CavernGrubs extends Item {
    constructor(quantity = 1) {
        super();
        this.quantity = quantity;
        this.inventorySprite = ImageLoader.createImage(GRUBS_ICON);
    }

    override get cacheItemId() {
        return gv("obj.raids_thievingchest_grubs");
    }

    override get itemName(): ItemName {
        return "Cavern grubs" as ItemName;
    }

    override get inventoryImage() {
        return GRUBS_ICON;
    }
}

/** A raw psykk bat from the thieving room's roost chest. */
export class RawPsykkBat extends Item {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(BAT_ICON);
    }

    override get cacheItemId() {
        return gv("obj.raids_bat6_raw");
    }

    override get itemName(): ItemName {
        return "Raw psykk bat" as ItemName;
    }

    override get inventoryImage() {
        return BAT_ICON;
    }
}

const isGrubs = (item: Item | null): item is CavernGrubs => item instanceof CavernGrubs;

export function grubCount(player: Player): number {
    return countStacks(player.inventory, isGrubs);
}

/** Adds up to [amount] grubs (stacks of [stack]); returns how many fit. */
export function addGrubs(player: Player, amount: number, stack: number): number {
    return addToStacks(player.inventory, isGrubs, (n) => new CavernGrubs(n), amount, stack);
}

export function takeGrubs(player: Player, amount: number): number {
    return takeFromStacks(player.inventory, isGrubs, amount);
}

/** Puts up to [amount] raw bats in free slots; returns how many fit. */
export function addBats(player: Player, amount: number): number {
    let added = 0;
    for (let slot = 0; slot < player.inventory.length && added < amount; slot++) {
        if (player.inventory[slot]) continue;
        player.inventory[slot] = new RawPsykkBat();
        added++;
    }
    return added;
}

/** Room items a chained raid carries from one room to the next. */
void loadLoadoutRegistry().then((registry) => {
    for (const item of [new Kindling(), new KeystoneCrystal(), new Hammer(), new CavernGrubs(), new RawPsykkBat()]) registry.set(item.cacheItemId as number, item);
});

/** Items that hold water for dousing Olm's fire wall, and what they are once poured out. */
const WATER_ITEM_NAMES: Record<string, string> = {
    "obj.raids_vial_water": "Water-filled gourd vial",
    "obj.raids_vial_empty": "Empty gourd vial",
    "obj.bucket_water": "Bucket of water",
    "obj.bucket_empty": "Bucket",
    "obj.watering_can_8": "Watering can(8)",
    "obj.watering_can_7": "Watering can(7)",
    "obj.watering_can_6": "Watering can(6)",
    "obj.watering_can_5": "Watering can(5)",
    "obj.watering_can_4": "Watering can(4)",
    "obj.watering_can_3": "Watering can(3)",
    "obj.watering_can_2": "Watering can(2)",
    "obj.watering_can_1": "Watering can(1)",
    "obj.watering_can_0": "Watering can",
};

/** A water container (gourd vial, bucket, watering can) or its empty self; one class per item, as loadouts rebuild items with no arguments. */
export abstract class WaterItem extends Item {
    abstract get obj(): Gameval;

    override get cacheItemId() {
        return gv(this.obj);
    }

    override get itemName(): ItemName {
        return WATER_ITEM_NAMES[this.obj] as ItemName;
    }

    override get inventoryImage() {
        return `item-icons/${gv(this.obj)}.png`;
    }
}

const waterItemClass = (obj: Gameval) =>
    class extends WaterItem {
        override get obj() {
            return obj;
        }

        constructor() {
            super();
            this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        }
    };

const WATER_ITEMS = new Map<Gameval, new () => WaterItem>(Object.keys(WATER_ITEM_NAMES).map((obj) => [obj as Gameval, waterItemClass(obj as Gameval)]));

/** A fresh [obj] water item. */
export const waterItem = (obj: Gameval): WaterItem => new (WATER_ITEMS.get(obj)!)();

/** The obj gameval of a water item the player carries, by cache id. */
export const WATER_OBJ_BY_ID = new Map<number, Gameval>([...WATER_ITEMS.keys()].map((obj) => [gv(obj), obj]));

void loadLoadoutRegistry().then((registry) => {
    for (const obj of WATER_ITEMS.keys()) registry.set(gv(obj), waterItem(obj));
});
