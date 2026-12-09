import { CACHE_ASSETS } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { FOOD } from "../../boss-kit/food";

const items = CACHE_ASSETS.items;

/**
 * Tormented Demon/Strategies "Max Melee/Range", with what the engine has: the abyssal tentacle stands in for
 * Emberlight (neither loses 20% to the shield), the bow of faerdhinen for the scorching bow and a rune crossbow
 * on accurate for the heavy ballista punish (X² − 16 when the shield is down).
 */
export const meleeRangeLoadout: Loadout = {
    name: "Tormented Demons / melee + range",
    equipment: {
        weapon: items.abyssalTentacle.id,
        offhand: items.avernicDefender.id,
        helmet: items.torvaFullHelm.id,
        necklace: items.amuletOfRancour.id,
        cape: items.infernalCape.id,
        ammo: items.rubyBoltsE.id,
        chest: items.torvaPlatebody.id,
        legs: items.torvaPlatelegs.id,
        feet: items.avernicTreadsMax.id,
        gloves: items.ferociousGloves.id,
        ring: items.ultorRing.id,
    },
    inventory: [
        items.bowOfFaerdhinen.id,
        items.masoriBodyF.id,
        items.masoriChapsF.id,
        items.necklaceOfAnguish.id,
        items.runeCrossbow.id,
        items.crystalHelm.id,
        items.zaryteVambraces.id,
        items.dragonClaws.id,
        items.superCombatPotion.id,
        items.bastionPotion.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        FOOD.anglerfish,
        FOOD.anglerfish,
        FOOD.anglerfish,
        FOOD.anglerfish,
        FOOD.shark,
        FOOD.shark,
        FOOD.shark,
        FOOD.shark,
        FOOD.karambwan,
        FOOD.karambwan,
        FOOD.karambwan,
        null,
    ],
};

/** "Max Melee/Mage" with what the engine has: tentacle and Tumeken's shadow, Ice Barrage cast by hand to punish (spells get X² − 16). */
export const meleeMageLoadout: Loadout = {
    name: "Tormented Demons / melee + mage",
    equipment: { ...meleeRangeLoadout.equipment, ammo: null },
    inventory: [
        items.tumekensShadow.id,
        items.ancestralRobeTop.id,
        items.ancestralRobeBottom.id,
        items.occultNecklace.id,
        items.kodaiWand.id,
        items.conflictionGauntlets.id,
        items.eyeOfAyak.id,
        items.dragonClaws.id,
        items.superCombatPotion.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.saradominBrew.id,
        FOOD.anglerfish,
        FOOD.anglerfish,
        FOOD.anglerfish,
        FOOD.anglerfish,
        FOOD.shark,
        FOOD.shark,
        FOOD.shark,
        FOOD.shark,
        FOOD.karambwan,
        FOOD.karambwan,
        FOOD.karambwan,
        null,
    ],
};

export const tormentedLoadouts = [meleeRangeLoadout, meleeMageLoadout];
