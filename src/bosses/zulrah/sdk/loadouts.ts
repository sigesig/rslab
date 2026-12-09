import { CACHE_ASSETS } from "osrs-sdk";
import type { Loadout, LoadoutItemId } from "osrs-sdk";
import { gv } from "../../../assets";
import "./ZulrahItems";

const items = CACHE_ASSETS.items;

/** Fills a 28-slot inventory: [switches] first, then [count] of each supply in order. */
function pack(switches: LoadoutItemId[], supplies: [LoadoutItemId, number][]): LoadoutItemId[] {
    const slots = [...switches];
    for (const [id, count] of supplies) for (let i = 0; i < count; i++) slots.push(id);
    while (slots.length < 28) slots.push(null);
    return slots.slice(0, 28);
}

/** The wiki's max hybrid: twisted bow and Masori for green and blue, Tumeken's shadow and Ancestral for green and red. */
export const maxLoadout: Loadout = {
    name: "Zulrah / Max hybrid",
    equipment: {
        weapon: items.twistedBow.id,
        offhand: null,
        helmet: items.masoriMaskF.id,
        necklace: items.necklaceOfRupture.id,
        cape: items.dizanasQuiver.id,
        ammo: items.dragonArrows.id,
        chest: items.masoriBodyF.id,
        legs: items.masoriChapsF.id,
        feet: items.avernicTreadsMax.id,
        gloves: items.zaryteVambraces.id,
        ring: items.ringOfSufferingI.id,
    },
    inventory: pack(
        [items.tumekensShadow.id, items.ancestralRobeTop.id, items.ancestralRobeBottom.id, items.occultNecklace.id, items.conflictionGauntlets.id],
        [
            [gv("obj.antivenom_4"), 1],
            [items.bastionPotion.id, 1],
            [items.superRestore.id, 4],
            [gv("obj.shark"), 10],
            [gv("obj.tbwt_cooked_karambwan"), 7],
        ],
    ),
};

/** The sim's own kit; gear.ts holds the wiki's setups by budget, which the sidebar's Gear picker offers. */
export const ZULRAH_LOADOUTS = [maxLoadout];
