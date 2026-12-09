import { CACHE_ASSETS } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";

const I = CACHE_ASSETS.items;

/** Upstream trainer's restore/brew block: 16 doses of each, two bastions, a stamina. */
const SUPPLIES = [
  I.saradominBrew.id, I.saradominBrew.id, I.superRestore.id, I.superRestore.id,
  I.saradominBrew.id, I.saradominBrew.id, I.superRestore.id, I.superRestore.id,
  I.saradominBrew.id, I.saradominBrew.id, I.superRestore.id, I.superRestore.id,
  I.saradominBrew.id, I.saradominBrew.id, I.superRestore.id, I.superRestore.id,
  I.bastionPotion.id, I.staminaPotion.id, I.superRestore.id, I.superRestore.id,
];

/** Upstream's "max_tbow": kodai + crystal shield for magers, tbow and blowpipe switches. */
export const maxTbowLoadout: Loadout = {
  name: "Inferno / Max twisted bow",
  equipment: {
    weapon: I.kodaiWand.id,
    offhand: I.crystalShield.id,
    helmet: I.masoriMaskF.id,
    necklace: I.occultNecklace.id,
    cape: I.dizanasQuiver.id,
    ammo: I.dragonArrows.id,
    chest: I.ancestralRobeTop.id,
    legs: I.ancestralRobeBottom.id,
    feet: I.pegasianBoots.id,
    gloves: I.zaryteVambraces.id,
    ring: I.ringOfSufferingI.id,
  },
  inventory: [
    I.toxicBlowpipe.id, I.masoriBodyF.id, I.twistedBow.id, I.justiciarChestguard.id,
    I.necklaceOfAnguish.id, I.masoriChapsF.id, null, I.justiciarLegguards.id,
    ...SUPPLIES,
  ],
};

/** Upstream's "max_fbow": the same with Bow of Faerdhinen and crystal armour. */
export const fbowLoadout: Loadout = {
  name: "Inferno / Bow of Faerdhinen",
  equipment: {
    weapon: I.kodaiWand.id,
    offhand: I.crystalShield.id,
    helmet: I.crystalHelm.id,
    necklace: I.occultNecklace.id,
    cape: I.avasAssembler.id,
    ammo: I.holyBlessing.id,
    chest: I.ancestralRobeTop.id,
    legs: I.ancestralRobeBottom.id,
    feet: I.pegasianBoots.id,
    gloves: I.barrowsGloves.id,
    ring: I.ringOfSufferingI.id,
  },
  inventory: [
    I.toxicBlowpipe.id, I.crystalBody.id, I.bowOfFaerdhinen.id, I.justiciarChestguard.id,
    I.necklaceOfAnguish.id, I.crystalLegs.id, null, I.justiciarLegguards.id,
    ...SUPPLIES,
  ],
};

/** Jad and Zuk start: the bow worn, as upstream swaps it in for waves 67-69. */
export const zukLoadout: Loadout = {
  name: "Jad + Zuk / Max twisted bow",
  equipment: {
    ...maxTbowLoadout.equipment,
    weapon: I.twistedBow.id,
    offhand: null,
    necklace: I.necklaceOfAnguish.id,
    chest: I.masoriBodyF.id,
    legs: I.masoriChapsF.id,
  },
  inventory: [
    I.toxicBlowpipe.id, I.ancestralRobeTop.id, I.kodaiWand.id, I.justiciarChestguard.id,
    I.occultNecklace.id, I.ancestralRobeBottom.id, I.crystalShield.id, I.justiciarLegguards.id,
    ...SUPPLIES,
  ],
};

export const INFERNO_LOADOUTS = [maxTbowLoadout, fbowLoadout, zukLoadout];
