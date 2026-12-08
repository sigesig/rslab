import { ImageLoader, Item, Player } from "osrs-sdk";
import type { ItemName } from "osrs-sdk";
import { gv } from "../../assets";
import type { MirrorHands } from "../rooms/het";
import { DragonPickaxe } from "../../cox/sdk/RaidItems";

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
