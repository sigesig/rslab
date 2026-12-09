import { ImageLoader, Player, Potion, loadLoadoutRegistry } from "osrs-sdk";
import type { ItemName, Region } from "osrs-sdk";
import { GEAR_ITEMS } from "../../generated/gear-items";
import type { VardorvisFight } from "./vardorvis";

const DRESSING = GEAR_ITEMS["haemostatic dressing (4)"];
const HEAL = 5;

const iconOf = (doses: number) => `item-icons/${DRESSING.doses?.[Math.max(1, Math.min(4, doses)) - 1] ?? DRESSING.id}.png`;
const fightOf = (region: Region) => (region as Region & { controller?: { fight?: VardorvisFight } | null }).controller?.fight;

/** Haemostatic dressing (wiki): stops Vardorvis' bleed and then heals 5; a dose is used even when not bleeding. */
export class HaemostaticDressing extends Potion {
    constructor(doses = 4) {
        super();
        this.doses = doses;
        this.updateInventorySprite();
    }

    override drink(player: Player) {
        super.drink(player);
        if (fightOf(player.region)?.stopBleed()) {
            player.currentStats.hitpoint = Math.min(player.stats.hitpoint, player.currentStats.hitpoint + HEAL);
        }
    }

    override updateInventorySprite() {
        this.inventorySprite = ImageLoader.createImage(iconOf(this.doses));
    }

    override get inventoryImage() {
        return iconOf(this.doses ?? 4);
    }

    override get itemName(): ItemName {
        return "Haemostatic dressing" as ItemName;
    }

    override get cacheItemId() {
        return DRESSING.id;
    }
}

void loadLoadoutRegistry().then((registry) => registry.set(DRESSING.id, new HaemostaticDressing()));
