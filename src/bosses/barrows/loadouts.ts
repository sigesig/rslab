import { CACHE_ASSETS } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { gv } from "../../assets";

const items = CACHE_ASSETS.items;

/**
 * The sim's own kit, from what the engine models fully: a powered staff for the melee brothers (low Magic
 * defence), a blowpipe for Ahrim, brews and restores, and the spade. The wiki's setups by budget follow it.
 */
export const barrowsLoadouts: Loadout[] = [
    {
        name: "Barrows / Practice kit (shadow + blowpipe)",
        equipment: {
            weapon: items.tumekensShadow.id,
            offhand: null,
            helmet: null,
            necklace: items.occultNecklace.id,
            cape: items.infernalCape.id,
            ammo: items.holyBlessing.id,
            chest: items.ancestralRobeTop.id,
            legs: items.ancestralRobeBottom.id,
            feet: items.avernicTreadsMax.id,
            gloves: items.conflictionGauntlets.id,
            ring: items.ringOfSufferingI.id,
        },
        inventory: [
            items.toxicBlowpipe.id,
            gv("obj.spade"),
            null,
            null,
            ...Array.from({ length: 12 }, () => items.superRestore.id),
            ...Array.from({ length: 12 }, () => items.saradominBrew.id),
        ],
    },
];
