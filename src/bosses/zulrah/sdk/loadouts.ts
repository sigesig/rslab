import { CACHE_ASSETS } from "osrs-sdk";
import type { Loadout, LoadoutItemId } from "osrs-sdk";
import { gv } from "../../../assets";
import "./ZulrahItems";

const items = CACHE_ASSETS.items;

/**
 * Fills a 28-slot inventory: [switches] first, then [count] of each supply in order. Hybrid kits leave a slot
 * free: going back from a staff and book to a two-handed bow needs one.
 */
function pack(switches: LoadoutItemId[], supplies: [LoadoutItemId, number][]): LoadoutItemId[] {
    const slots = [...switches];
    for (const [id, count] of supplies) for (let i = 0; i < count; i++) slots.push(id);
    while (slots.length < 28) slots.push(null);
    return slots.slice(0, 28);
}

const SHARK = gv("obj.shark");
const KARAMBWAN = gv("obj.tbwt_cooked_karambwan");
const ANTI_VENOM = gv("obj.antivenom_4");
const TRIDENT = gv("obj.toxic_tots_charged");
const RECOIL = gv("obj.ring_of_recoil");

/** The wiki's max hybrid: twisted bow and Masori for green and blue, Tumeken's shadow and Ancestral for green and red. */
export const maxLoadout: Loadout = {
    name: "Zulrah / Max: twisted bow + shadow",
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
            [ANTI_VENOM, 1],
            [items.bastionPotion.id, 1],
            [items.superRestore.id, 4],
            [SHARK, 10],
            [KARAMBWAN, 7],
        ],
    ),
};

/**
 * The budget hybrid from the wiki's cheaper columns: blowpipe and black d'hide for green and blue, Trident of the swamp
 * and mystic for green and red, a ring of recoil (and a spare) in place of suffering.
 */
export const budgetLoadout: Loadout = {
    name: "Zulrah / Budget: blowpipe + trident",
    equipment: {
        weapon: items.toxicBlowpipe.id,
        offhand: null,
        helmet: items.saradominCoif.id,
        necklace: gv("obj.amulet_of_glory_4"),
        cape: items.avasAccumulator.id,
        ammo: null,
        chest: items.blackDhideBody.id,
        legs: items.blackDhideChaps.id,
        feet: items.saradominDhideBoots.id,
        gloves: items.barrowsGloves.id,
        ring: RECOIL,
    },
    inventory: pack(
        [TRIDENT, gv("obj.mystic_robe_top"), gv("obj.mystic_robe_bottom"), gv("obj.ma2_saradomin_cape"), items.magesBook.id, RECOIL],
        [
            [ANTI_VENOM, 1],
            [items.bastionPotion.id, 1],
            [items.superRestore.id, 3],
            [SHARK, 11],
            [KARAMBWAN, 5],
        ],
    ),
};

/** The mid hybrid: Bow of Faerdhinen and crystal for green and blue, Trident of the swamp and Ahrim's for green and red. */
export const midLoadout: Loadout = {
    name: "Zulrah / Mid: Bow of Faerdhinen + trident",
    equipment: {
        weapon: items.bowOfFaerdhinen.id,
        offhand: null,
        helmet: items.crystalHelm.id,
        necklace: items.necklaceOfAnguish.id,
        cape: items.avasAssembler.id,
        ammo: null,
        chest: items.crystalBody.id,
        legs: items.crystalLegs.id,
        feet: items.pegasianBoots.id,
        gloves: items.barrowsGloves.id,
        ring: items.ringOfSufferingI.id,
    },
    inventory: pack(
        [TRIDENT, items.ahrimsRobeTop.id, items.ahrimsRobeSkirt.id, items.occultNecklace.id, gv("obj.ma2_saradomin_cape"), items.magesBook.id],
        [
            [ANTI_VENOM, 1],
            [items.bastionPotion.id, 1],
            [items.superRestore.id, 4],
            [SHARK, 9],
            [KARAMBWAN, 6],
        ],
    ),
};

/** The wiki's ranged setup: Bow of Faerdhinen and crystal armour for every form, no switches. */
export const rangedLoadout: Loadout = {
    name: "Zulrah / Ranged only: Bow of Faerdhinen",
    equipment: {
        weapon: items.bowOfFaerdhinen.id,
        offhand: null,
        helmet: items.crystalHelm.id,
        necklace: items.necklaceOfAnguish.id,
        cape: items.avasAssembler.id,
        ammo: null,
        chest: items.crystalBody.id,
        legs: items.crystalLegs.id,
        feet: items.pegasianBoots.id,
        gloves: items.zaryteVambraces.id,
        ring: items.ringOfSufferingI.id,
    },
    inventory: pack(
        [],
        [
            [ANTI_VENOM, 1],
            [items.bastionPotion.id, 2],
            [items.superRestore.id, 5],
            [SHARK, 12],
            [KARAMBWAN, 8],
        ],
    ),
};

/** Setups by budget, cheapest first; `?gear=<key>` picks one. */
export const ZULRAH_GEAR = { budget: budgetLoadout, mid: midLoadout, max: maxLoadout, ranged: rangedLoadout } as const;

export const ZULRAH_LOADOUTS = Object.values(ZULRAH_GEAR);
