import { CACHE_ASSETS } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { gv } from "../../../assets";
import "./VorkathItems";

const items = CACHE_ASSETS.items;

/** The usual Vorkath trip (wiki strategy page): dragon hunter crossbow, ruby bolts, salve, ward, Crumble Undead staff. */
export const vorkathLoadout: Loadout = {
    name: "Vorkath / Dragon hunter crossbow",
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
    inventory: [
        gv("obj.slayer_staff"),
        gv("obj.dragon_bolts_enchanted_diamond"),
        items.bastionPotion.id,
        gv("obj._4dose4antidragon"),
        gv("obj.antivenom_4"),
        items.superRestore.id,
        items.superRestore.id,
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.tbwt_cooked_karambwan"),
        gv("obj.tbwt_cooked_karambwan"),
        gv("obj.tbwt_cooked_karambwan"),
        gv("obj.tbwt_cooked_karambwan"),
        null,
        null,
    ],
};

/** Melee: dragon hunter lance and Torva, the same supplies. */
export const vorkathMeleeLoadout: Loadout = {
    name: "Vorkath / Dragon hunter lance",
    equipment: {
        weapon: gv("obj.dragonhunter_lance"),
        offhand: gv("obj.dragonfire_ward"),
        helmet: items.torvaFullHelm.id,
        necklace: gv("obj.nzone_salve_amulet_e"),
        cape: items.infernalCape.id,
        ammo: null,
        chest: items.torvaPlatebody.id,
        legs: items.torvaPlatelegs.id,
        feet: items.primordialBoots.id,
        gloves: items.ferociousGloves.id,
        ring: items.ultorRing.id,
    },
    inventory: [
        gv("obj.slayer_staff"),
        items.superCombatPotion.id,
        gv("obj._4dose4antidragon"),
        gv("obj.antivenom_4"),
        items.superRestore.id,
        items.superRestore.id,
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.shark"),
        gv("obj.tbwt_cooked_karambwan"),
        gv("obj.tbwt_cooked_karambwan"),
        gv("obj.tbwt_cooked_karambwan"),
        gv("obj.tbwt_cooked_karambwan"),
        null,
        null,
    ],
};

export const VORKATH_LOADOUTS = [vorkathLoadout, vorkathMeleeLoadout];
