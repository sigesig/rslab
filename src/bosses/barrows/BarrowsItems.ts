import { ImageLoader, Item, Player, loadLoadoutRegistry } from "osrs-sdk";
import type { ItemName } from "osrs-sdk";
import { gv } from "../../assets";

const SPADE_ICON = `item-icons/${gv("obj.spade")}.png`;

/** What digging does where the player stands; the Barrows sets it. */
export const spadeDigging: { dig: ((player: Player) => void) | null } = { dig: null };

/** A spade: Dig breaks into a brother's crypt from the top of his mound. */
export class Spade extends Item {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(SPADE_ICON);
        this.defaultAction = "Dig";
    }

    override get itemName(): ItemName {
        return "Spade" as ItemName;
    }

    override get cacheItemId() {
        return gv("obj.spade");
    }

    override get inventoryImage() {
        return SPADE_ICON;
    }

    override get hasInventoryLeftClick() {
        return true;
    }

    override inventoryLeftClick(player: Player) {
        if (spadeDigging.dig) spadeDigging.dig(player);
    }
}

void loadLoadoutRegistry().then((registry) => registry.set(gv("obj.spade"), new Spade()));
