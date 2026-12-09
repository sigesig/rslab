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
 * The kits follow the tiers of the wiki's Vorkath/Strategies "Recommended equipment" tables, best
 * row first. Ascension crossbows (top ranged row) are newer than the rev 236 cache, so the ranged
 * ladder starts at the dragon hunter crossbow. Kits without a shield rely on Protect from Magic.
 */

/** Wiki ranged row 2: dragon hunter crossbow, Masori (f), ward, ruby dragon bolts (e). */
export const vorkathLoadout: Loadout = {
    name: "Vorkath / Ranged max: dragon hunter crossbow",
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

/** Wiki ranged row 3: Bow of Faerdhinen with crystal armour; two-handed, so pray Protect from Magic. */
export const vorkathBowfaLoadout: Loadout = {
    name: "Vorkath / Ranged mid: Bow of Faerdhinen",
    equipment: {
        weapon: items.bowOfFaerdhinen.id,
        offhand: null,
        helmet: items.crystalHelm.id,
        necklace: gv("obj.nzone_salve_amulet_e"),
        cape: items.avasAssembler.id,
        ammo: null,
        chest: items.crystalBody.id,
        legs: items.crystalLegs.id,
        feet: items.pegasianBoots.id,
        gloves: items.barrowsGloves.id,
        ring: items.ringOfSufferingI.id,
    },
    inventory: trip(gv("obj._4doserangerspotion")),
};

/** The wiki's "premier budget option": toxic blowpipe with blessed d'hide; pray Protect from Magic. */
export const vorkathBlowpipeLoadout: Loadout = {
    name: "Vorkath / Ranged budget: toxic blowpipe",
    equipment: {
        weapon: items.toxicBlowpipe.id,
        offhand: null,
        helmet: items.saradominCoif.id,
        necklace: gv("obj.nzone_salve_amulet_e"),
        cape: items.avasAccumulator.id,
        ammo: null,
        chest: items.saradominDhideBody.id,
        legs: items.saradominChaps.id,
        feet: items.saradominDhideBoots.id,
        gloves: items.barrowsGloves.id,
        ring: null,
    },
    inventory: trip(gv("obj._4doserangerspotion")),
};

/** Wiki ranged rows 4-5: rune crossbow, ruby bolts (e) then diamond bolts (e), anti-dragon shield. */
export const vorkathRuneCrossbowLoadout: Loadout = {
    name: "Vorkath / Ranged starter: rune crossbow",
    equipment: {
        weapon: items.runeCrossbow.id,
        offhand: gv("obj.antidragonbreathshield"),
        helmet: items.saradominCoif.id,
        necklace: gv("obj.nzone_salve_amulet_e"),
        cape: items.avasAccumulator.id,
        ammo: items.rubyBoltsE.id,
        chest: items.saradominDhideBody.id,
        legs: items.saradominChaps.id,
        feet: items.saradominDhideBoots.id,
        gloves: items.barrowsGloves.id,
        ring: null,
    },
    inventory: trip(items.diamondBoltsE.id, gv("obj._4doserangerspotion")),
};

/** Wiki melee row 1: dragon hunter lance, Torva, avernic defender; pray Protect from Magic. */
export const vorkathMeleeLoadout: Loadout = {
    name: "Vorkath / Melee max: dragon hunter lance + Torva",
    equipment: {
        weapon: gv("obj.dragonhunter_lance"),
        offhand: items.avernicDefender.id,
        helmet: items.torvaFullHelm.id,
        necklace: gv("obj.nzone_salve_amulet_e"),
        cape: items.infernalCape.id,
        ammo: items.holyBlessing.id,
        chest: items.torvaPlatebody.id,
        legs: items.torvaPlatelegs.id,
        feet: items.avernicTreadsMax.id,
        gloves: items.ferociousGloves.id,
        ring: items.ultorRing.id,
    },
    inventory: trip(items.superCombatPotion.id),
};

/** Wiki melee row 3: the lance with Justiciar for its defence, dragon defender, fire cape. */
export const vorkathJusticiarLoadout: Loadout = {
    name: "Vorkath / Melee mid: dragon hunter lance + Justiciar",
    equipment: {
        weapon: gv("obj.dragonhunter_lance"),
        offhand: items.dragonDefender.id,
        helmet: items.justiciarFaceguard.id,
        necklace: gv("obj.nzone_salve_amulet_e"),
        cape: gv("obj.tzhaar_cape_fire"),
        ammo: items.holyBlessing.id,
        chest: items.justiciarChestguard.id,
        legs: items.justiciarLegguards.id,
        feet: gv("obj.dragon_boots"),
        gloves: items.barrowsGloves.id,
        ring: items.berserkerRingI.id,
    },
    inventory: trip(items.superCombatPotion.id),
};

export const VORKATH_LOADOUTS = [
    vorkathLoadout,
    vorkathBowfaLoadout,
    vorkathBlowpipeLoadout,
    vorkathRuneCrossbowLoadout,
    vorkathMeleeLoadout,
    vorkathJusticiarLoadout,
];
