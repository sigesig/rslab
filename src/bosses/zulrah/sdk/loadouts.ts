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

const SHARK = gv("obj.shark");
const KARAMBWAN = gv("obj.tbwt_cooked_karambwan");
const ANTI_VENOM = gv("obj.antivenom_4");

/** The wiki's max hybrid: twisted bow and Masori for green and blue, Tumeken's shadow and Ancestral for green and red. */
export const maxLoadout: Loadout = {
    name: "Zulrah / Max hybrid",
    equipment: {
        weapon: items.twistedBow.id,
        offhand: null,
        helmet: items.masoriMaskF.id,
        necklace: items.necklaceOfAnguish.id,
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

/** A mid-level hybrid: blowpipe and black d'hide, Kodai wand and Ahrim's, as many players learn Zulrah with. */
export const midLoadout: Loadout = {
    name: "Zulrah / Blowpipe + Kodai",
    equipment: {
        weapon: items.toxicBlowpipe.id,
        offhand: null,
        helmet: items.saradominCoif.id,
        necklace: items.necklaceOfAnguish.id,
        cape: items.avasAssembler.id,
        ammo: null,
        chest: items.blackDhideBody.id,
        legs: items.blackDhideChaps.id,
        feet: items.pegasianBoots.id,
        gloves: items.blackDhideVambraces.id,
        ring: items.ringOfSufferingI.id,
    },
    inventory: pack(
        [items.kodaiWand.id, items.magesBook.id, items.ahrimsRobeTop.id, items.ahrimsRobeSkirt.id, items.occultNecklace.id],
        [
            [ANTI_VENOM, 1],
            [items.bastionPotion.id, 1],
            [items.superRestore.id, 4],
            [SHARK, 10],
            [KARAMBWAN, 7],
        ],
    ),
};

/** Ranged only: Bow of Faerdhinen and crystal armour for every form, no switches. */
export const rangedLoadout: Loadout = {
    name: "Zulrah / Bow of Faerdhinen",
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

export const ZULRAH_LOADOUTS = [maxLoadout, midLoadout, rangedLoadout];
