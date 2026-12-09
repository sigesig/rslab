import { DelayedAction, Food, ImageLoader, Karambwan, Player, Shark, loadLoadoutRegistry } from "osrs-sdk";
import type { ItemName } from "osrs-sdk";
import { gv } from "../assets";
import { PLAYER_POISON } from "../cox/sdk/FxBridge";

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

const ANTELOPE_ICON = `item-icons/${gv("obj.antelopemoon_cooked")}.png`;
const pendingMeat = new WeakMap<Player, DelayedAction>();

/**
 * Cooked moonlight antelope (wiki): heals 14 now and 12 more 7 ticks later, never past full; the later
 * heal cures poison. Eating another before then replaces the pending heal.
 */
export class CookedMoonlightAntelope extends Food {
    static readonly NOW = 14;
    static readonly LATER = 12;
    static readonly DELAY = 7;

    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(ANTELOPE_ICON);
    }

    override eat(player: Player) {
        player.interruptCombat();
        player.playAnimation(EAT_ANIMATION, false);
        const heal = (amount: number) => {
            player.currentStats.hitpoint = Math.max(player.currentStats.hitpoint, Math.min(player.currentStats.hitpoint + amount, player.stats.hitpoint));
        };
        heal(CookedMoonlightAntelope.NOW);
        const later = new DelayedAction(() => {
            if (pendingMeat.get(player) !== later || player.dying > -1) return;
            pendingMeat.delete(player);
            heal(CookedMoonlightAntelope.LATER);
            PLAYER_POISON.get(player)?.cure(0);
        }, CookedMoonlightAntelope.DELAY);
        pendingMeat.set(player, later);
        DelayedAction.registerDelayedAction(later);
    }

    override get inventoryImage() {
        return ANTELOPE_ICON;
    }

    override get itemName(): ItemName {
        return "Cooked moonlight antelope" as ItemName;
    }

    override get cacheItemId() {
        return gv("obj.antelopemoon_cooked");
    }
}

void loadLoadoutRegistry().then((registry) => {
    registry.set(gv("obj.antelopemoon_cooked"), new CookedMoonlightAntelope());
    registry.set(gv("obj.anglerfish"), new Anglerfish());
    registry.set(gv("obj.tbwt_cooked_karambwan"), new CookedKarambwan());
    registry.set(gv("obj.shark"), new CookedShark());
});

export const FOOD = {
    anglerfish: gv("obj.anglerfish"),
    karambwan: gv("obj.tbwt_cooked_karambwan"),
    shark: gv("obj.shark"),
    antelope: gv("obj.antelopemoon_cooked"),
};
