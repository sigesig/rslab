import { Food, ImageLoader, Karambwan, Player, Shark, loadLoadoutRegistry } from "osrs-sdk";
import type { ItemName } from "osrs-sdk";
import { gv } from "../assets";

/** PlayerAnimationIndices.Eat (not exported by the engine). */
const EAT_ANIMATION = 12;
const ANGLERFISH_ICON = `item-icons/${gv("obj.anglerfish")}.png`;

/** Anglerfish: heals a tenth of hitpoints plus a bonus by level, past the maximum by the same amount. */
export class Anglerfish extends Food {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(ANGLERFISH_ICON);
    }

    static heal(level: number): number {
        const bonus = level < 25 ? 2 : level < 50 ? 4 : level < 75 ? 6 : level < 93 ? 8 : 13;
        return Math.floor(level / 10) + bonus;
    }

    override eat(player: Player) {
        player.interruptCombat();
        player.playAnimation(EAT_ANIMATION, false);
        const level = player.stats.hitpoint;
        const heal = Anglerfish.heal(level);
        const now = player.currentStats.hitpoint;
        player.currentStats.hitpoint = Math.max(now, Math.min(now + heal, level + heal));
    }

    override get inventoryImage() {
        return ANGLERFISH_ICON;
    }

    override get itemName(): ItemName {
        return "Anglerfish" as ItemName;
    }

    override get cacheItemId() {
        return gv("obj.anglerfish");
    }
}

/** The engine's karambwan and shark, with their cache ids so loadouts can list them. */
export class CookedKarambwan extends Karambwan {
    override get cacheItemId() {
        return gv("obj.tbwt_cooked_karambwan");
    }
}

export class CookedShark extends Shark {
    override get cacheItemId() {
        return gv("obj.shark");
    }
}

void loadLoadoutRegistry().then((registry) => {
    registry.set(gv("obj.anglerfish"), new Anglerfish());
    registry.set(gv("obj.tbwt_cooked_karambwan"), new CookedKarambwan());
    registry.set(gv("obj.shark"), new CookedShark());
});

export const FOOD = {
    anglerfish: gv("obj.anglerfish"),
    karambwan: gv("obj.tbwt_cooked_karambwan"),
    shark: gv("obj.shark"),
};
