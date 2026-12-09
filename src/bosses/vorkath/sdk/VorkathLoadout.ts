import { CACHE_ASSETS } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { gv } from "../../../assets";
import "./VorkathItems";

const items = CACHE_ASSETS.items;

const SHARK = gv("obj.shark");
const KARAMBWAN = gv("obj.tbwt_cooked_karambwan");
const KARAMBWANS = 4;
const LOOT_SLOTS = 2;

/**
 * A Vorkath trip (wiki inventory setups): slayer's staff for Crumble Undead, the kit's switches,
 * extended super antifire, anti-venom+, two super restores, then sharks and karambwans, with
 * room left for the loot.
 */
function trip(...switches: number[]): (number | null)[] {
    const kit = [gv("obj.slayer_staff"), ...switches, gv("obj._4dose4antidragon"), gv("obj.antivenom_4"), items.superRestore.id, items.superRestore.id];
    const sharks = 28 - LOOT_SLOTS - KARAMBWANS - kit.length;
    return [...kit, ...Array<number>(sharks).fill(SHARK), ...Array<number>(KARAMBWANS).fill(KARAMBWAN), ...Array<null>(LOOT_SLOTS).fill(null)];
}

/*
 * The page's own kit. The budget setups (the wiki's written setups and kits from its equipment
 * tables) are in ../gear.ts, offered by the site's gear picker after this one.
 */

/** Wiki ranged table rows 1-2: dragon hunter crossbow, Masori (f), ward, ruby then diamond dragon bolts (e). */
export const vorkathLoadout: Loadout = {
    name: "Vorkath / Dragon hunter crossbow + Masori",
    equipment: {
        weapon: gv("obj.dragonhunter_xbow"),
        offhand: gv("obj.dragonfire_ward"),
        helmet: items.masoriMaskF.id,
        necklace: gv("obj.nzone_salve_amulet_e"),
        cape: items.dizanasQuiver.id,
        ammo: gv("obj.dragon_bolts_enchanted_ruby"),
        chest: items.masoriBodyF.id,
        legs: items.masoriChapsF.id,
        feet: items.avernicTreadsMax.id,
        gloves: items.zaryteVambraces.id,
        ring: items.venatorRing.id,
    },
    inventory: trip(gv("obj.dragon_bolts_enchanted_diamond"), items.bastionPotion.id),
};

export const VORKATH_LOADOUTS = [vorkathLoadout];
