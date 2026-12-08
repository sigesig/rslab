import { ImageLoader, Item, Player } from "osrs-sdk";
import type { ItemName } from "osrs-sdk";
import { gv } from "../../assets";
import type { MirrorHands } from "../rooms/het";
import { DragonPickaxe, Hammer, addHammer } from "../../cox/sdk/RaidItems";
import { addToStacks, countStacks, takeFromStacks } from "../../core/stacks";
import type { ApmekenPack } from "../rooms/apmeken";
import type { CrondisPack } from "../rooms/crondis";

const MIRROR_ICON = `item-icons/${gv("obj.toa_het_mirror")}.png`;

/** Where a carried Het mirror goes when the player uses it; the Het room sets this. */
export const mirrorPlacing: { place: ((player: Player) => void) | null } = { place: null };

/** A loose mirror from the Path of Het, carried to be placed on the player's tile. */
export class HetMirrorItem extends Item {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(MIRROR_ICON);
        this.defaultAction = "Place";
    }

    override get itemName(): ItemName {
        return "Mirror" as ItemName;
    }

    override get cacheItemId() {
        return gv("obj.toa_het_mirror");
    }

    override get inventoryImage() {
        return MIRROR_ICON;
    }

    override get hasInventoryLeftClick() {
        return true;
    }

    override inventoryLeftClick(player: Player) {
        mirrorPlacing.place?.(player);
    }

    /** No Drop: a mirror only leaves the hands by being placed (or when the room drafts anew). */
    override contextActions(player: Player) {
        return super.contextActions(player).filter((option) => option.text[0].text !== "Drop ");
    }
}

/** The player's inventory as the Het room's mirror hands. */
export function mirrorHands(player: Player): MirrorHands {
    const slots = () => player.inventory;
    return {
        count: () => slots().filter((item) => item instanceof HetMirrorItem).length,
        add: () => {
            const free = slots().findIndex((item) => !item);
            if (free < 0) return false;
            slots()[free] = new HetMirrorItem();
            return true;
        },
        take: () => {
            const at = slots().findIndex((item) => item instanceof HetMirrorItem);
            if (at < 0) return false;
            slots()[at] = null as never;
            return true;
        },
        clear: () => {
            slots().forEach((item, i) => {
                if (item instanceof HetMirrorItem) slots()[i] = null as never;
            });
        },
    };
}

/** The best pickaxe the player has on them, for the Het barriers and seal. */
export function pickaxeTier(player: Player): "dragon" | null {
    const all = [...player.inventory, player.equipment.weapon];
    return all.some((item) => item instanceof DragonPickaxe) ? "dragon" : null;
}

const POTION_ICON = `item-icons/${gv("obj.toa_path_apmeken_potion")}.png`;
const POTION_CAP = 2_147_483_647;

/** What a neutralising potion's Pour does; the Apmeken room sets this. */
export const potionPouring: { pour: ((player: Player) => void) | null } = { pour: null };

/** The Path of Apmeken's neutralising potions, one stack, poured on a vent the Sight points at. */
export class NeutralisingPotion extends Item {
    constructor(quantity = 1) {
        super();
        this.quantity = quantity;
        this.inventorySprite = ImageLoader.createImage(POTION_ICON);
        this.defaultAction = "Pour";
    }

    override get itemName(): ItemName {
        return "Neutralising potion" as ItemName;
    }

    override get cacheItemId() {
        return gv("obj.toa_path_apmeken_potion");
    }

    override get inventoryImage() {
        return POTION_ICON;
    }

    override get hasInventoryLeftClick() {
        return true;
    }

    override inventoryLeftClick(player: Player) {
        potionPouring.pour?.(player);
    }
}

const isPotion = (item: Item | null): item is NeutralisingPotion => item instanceof NeutralisingPotion;

/** The player's inventory as the Apmeken room's hammers and potions. */
export function apmekenPack(player: Player): ApmekenPack {
    const slots = () => player.inventory as (Item | null)[];
    const named = (item: Item | null | undefined, name: string) => (item?.itemName as string | undefined) === name;
    return {
        canRepair: () =>
            slots().some((item) => item instanceof Hammer || named(item, "Dragon warhammer")) || named(player.equipment.weapon, "Dragon warhammer"),
        addHammer: () => addHammer(player),
        takeHammer: () => {
            const at = slots().findIndex((item) => item instanceof Hammer);
            if (at < 0) return false;
            slots()[at] = null;
            return true;
        },
        potions: () => countStacks(slots(), isPotion),
        addPotions: (amount) => addToStacks(slots(), isPotion, (n) => new NeutralisingPotion(n), amount, POTION_CAP),
        takePotion: () => takeFromStacks(slots(), isPotion, 1) === 1,
        clearPotions: () => takeFromStacks(slots(), isPotion, POTION_CAP),
    };
}

const CONTAINER_ICON = `item-icons/${gv("obj.toa_crondis_water_container")}.png`;

/** What a water container's Check and Empty do; the Crondis room sets these. */
export const containerActions: { check: (() => void) | null; empty: (() => void) | null } = { check: null, empty: null };

/** The Path of Crondis water container; its water (0-100) rides on the item like the server's obj vars. */
export class WaterContainer extends Item {
    water = 0;

    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(CONTAINER_ICON);
        this.defaultAction = "Check";
    }

    override get itemName(): ItemName {
        return "Water container" as ItemName;
    }

    override get cacheItemId() {
        return gv("obj.toa_crondis_water_container");
    }

    override get inventoryImage() {
        return CONTAINER_ICON;
    }

    override get hasInventoryLeftClick() {
        return true;
    }

    override inventoryLeftClick() {
        containerActions.check?.();
    }

    /** Check and Empty; no Drop (the room hands out another and takes them all back). */
    override contextActions(player: Player) {
        const rest = super.contextActions(player).filter((option) => !["Drop ", "Check "].includes(option.text[0].text));
        const named = (verb: string, action: () => void) => ({
            text: [
                { text: `${verb} `, fillStyle: "white" },
                { text: "Water container", fillStyle: "#FF981F" },
            ],
            action,
        });
        return [named("Check", () => containerActions.check?.()), named("Empty", () => containerActions.empty?.()), ...rest];
    }
}

/** The player's inventory as the Crondis room's water container. */
export function crondisPack(player: Player): CrondisPack {
    const slots = () => player.inventory as (Item | null)[];
    const container = () => slots().find((item): item is WaterContainer => item instanceof WaterContainer);
    return {
        hasContainer: () => container() !== undefined,
        addContainer: () => {
            const free = slots().findIndex((item) => !item);
            if (free < 0) return false;
            slots()[free] = new WaterContainer();
            return true;
        },
        water: () => container()?.water ?? 0,
        setWater: (amount) => {
            const item = container();
            if (item) item.water = Math.max(0, Math.min(100, amount));
        },
        removeContainers: () => {
            let removed = 0;
            slots().forEach((item, i) => {
                if (!(item instanceof WaterContainer)) return;
                slots()[i] = null;
                removed++;
            });
            return removed;
        },
    };
}
