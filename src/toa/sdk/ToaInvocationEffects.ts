import { Eating, Player, Projectile, UnitTypes } from "osrs-sdk";
import type { Item } from "osrs-sdk";
import { chat } from "../../app/chat";
import { prayerRules } from "../../cox/sdk/FxBridge";
import { Invocations, deadlyPrayersDrain, overlyDrainingCost } from "../invocations";
import { QUIET_PRAYERS_LEAK } from "../scaling";

/** Potions Dehydration refuses: the ones that restore hitpoints (ToaConsumableGate restoresHitpoints). */
const HEALING_POTION = /saradomin brew|nectar|ambrosia|guthix rest/i;

export const NO_FOOD = "You've been prevented from consuming food within the Tombs of Amascut";
export const NO_POTION = "You've been prevented from drinking this potion within the Tombs of Amascut";

/** The raid's invocations for the page; null outside ToA, where every hook below stands aside. */
const raid = { invocations: null as Invocations | null };
const has = (key: string) => raid.invocations?.has(key) ?? false;

let installed = false;

/**
 * Turns on the raid-wide invocations that live outside any one room: Quiet Prayers (prayed npc hits leak
 * 10%), Deadly Prayers (hits drain prayer), On a Diet (no food), Dehydration (no healing potions) and
 * Overly Draining (with armPlayer). Room invocations are read by each room's own logic.
 */
export function installInvocationEffects(invocations: Invocations) {
    raid.invocations = invocations;
    prayerRules.leak = invocations.has("quiet_prayers") ? QUIET_PRAYERS_LEAK : 0;
    if (installed) return;
    installed = true;

    const beforeHit = Projectile.prototype.beforeHit;
    Projectile.prototype.beforeHit = function (this: Projectile) {
        beforeHit.call(this);
        const to = this.to as Player;
        if (!has("deadly_prayers") || to?.type !== UnitTypes.PLAYER || !(this.damage > 0)) return;
        const drain = deadlyPrayersDrain(this.damage);
        if (drain > 0) to.currentStats.prayer = Math.max(0, (to.currentStats.prayer ?? 0) - drain);
    };

    const eatFood = Eating.prototype.eatFood;
    Eating.prototype.eatFood = function (this: Eating, food) {
        if (has("on_a_diet") && food) return chat.push(NO_FOOD);
        return eatFood.call(this, food);
    };
    const eatComboFood = Eating.prototype.eatComboFood;
    Eating.prototype.eatComboFood = function (this: Eating, karambwan) {
        if (has("on_a_diet") && karambwan) return chat.push(NO_FOOD);
        return eatComboFood.call(this, karambwan);
    };
    const drinkPotion = Eating.prototype.drinkPotion;
    Eating.prototype.drinkPotion = function (this: Eating, potion) {
        if (has("dehydration") && potion && HEALING_POTION.test(String((potion as Item).itemName))) {
            chat.push(NO_POTION);
            return false;
        }
        return drinkPotion.call(this, potion);
    };
}

const armed = new WeakSet<Player>();

/**
 * Overly Draining on [player]: every special attack reads its cost through specialAttackCostDivisor
 * (the engine, the site's specials, liquid adrenaline setting it to 2), so the divisor turns any
 * weapon's cost into the whole bar, or half of it on adrenaline.
 */
export function armPlayer(player: Player) {
    if (armed.has(player)) return;
    armed.add(player);
    let divisor = player.specialAttackCostDivisor ?? 1;
    Object.defineProperty(player, "specialAttackCostDivisor", {
        configurable: true,
        get() {
            const drain = player.equipment.weapon?.specialAttackDrain?.() ?? 0;
            if (!has("overly_draining") || drain <= 0) return divisor;
            return drain / overlyDrainingCost(divisor);
        },
        set(value: number) {
            divisor = value;
        },
    });
}
