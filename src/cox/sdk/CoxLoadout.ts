import { CACHE_ASSETS } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { gv } from "../../assets";
import "./RaidItems";

const items = CACHE_ASSETS.items;

/** A solo Olm setup: twisted bow for the head, melee for the left claw, a staff for the right, and two gourd vials of water (the raid's geysers fill them) to douse a fire wall. */
export const olmLoadout: Loadout = {
    name: "Olm / Max",
    equipment: {
        weapon: items.twistedBow.id,
        offhand: null,
        helmet: items.masoriMaskF.id,
        necklace: items.necklaceOfAnguish.id,
        cape: items.dizanasQuiver.id,
        ammo: items.dragonArrows.id,
        chest: items.masoriBodyF.id,
        legs: items.masoriChapsF.id,
        feet: items.pegasianBoots.id,
        gloves: items.zaryteVambraces.id,
        ring: items.venatorRing.id,
    },
    inventory: [
        items.scytheOfVitur.id,
        items.avernicDefender.id,
        items.tumekensShadow.id,
        items.occultNecklace.id,
        items.torvaFullHelm.id,
        items.torvaPlatebody.id,
        items.torvaPlatelegs.id,
        items.ferociousGloves.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.superRestore.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.bastionPotion.id,
        items.superCombatPotion.id,
        null,
        null,
        null,
        null,
        gv("obj.raids_vial_water"),
        gv("obj.raids_vial_water"),
    ],
};

/** Melee for Tekton: scythe and Torva, brews and restores for the sparks and stray swings. */
export const tektonLoadout: Loadout = {
    name: "Tekton / Max melee",
    equipment: {
        weapon: items.scytheOfVitur.id,
        offhand: null,
        helmet: items.torvaFullHelm.id,
        necklace: items.amuletOfTorture.id,
        cape: items.infernalCape.id,
        ammo: null,
        chest: items.torvaPlatebody.id,
        legs: items.torvaPlatelegs.id,
        feet: items.primordialBoots.id,
        gloves: items.ferociousGloves.id,
        ring: items.ultorRing.id,
    },
    inventory: [
        items.superCombatPotion.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.staminaPotion.id,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
    ],
};

/** Vasa: twisted bow for Vasa himself, noxious halberd (stab) for the glowing crystals. */
export const vasaLoadout: Loadout = {
    ...olmLoadout,
    name: "Vasa / Max",
    inventory: [
        items.noxiousHalberd.id,
        items.torvaFullHelm.id,
        items.torvaPlatebody.id,
        items.torvaPlatelegs.id,
        items.ferociousGloves.id,
        items.amuletOfTorture.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.saradominBrew.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.superRestore.id,
        items.bastionPotion.id,
        items.superCombatPotion.id,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
    ],
};

/** Vanguards: shadow for the melee one, scythe for the ranged one, twisted bow for the magic one. */
export const vanguardsLoadout: Loadout = { ...olmLoadout, name: "Vanguards / Max" };

/** Vespula: twisted bow for her, noxious halberd for her in melee and for the grounded fight, anti-venom+ for her stings. */
export const vespulaLoadout: Loadout = {
    ...vasaLoadout,
    name: "Vespula / Max",
    inventory: vasaLoadout.inventory.map((id, slot) => (slot === 18 ? gv("obj.antivenom_4") : id)),
};

/** Muttadiles: twisted bow from the shore; a dragon axe for the meat tree. */
export const muttadilesLoadout: Loadout = {
    ...olmLoadout,
    name: "Muttadiles / Max",
    inventory: olmLoadout.inventory.map((id, slot) => (slot === 22 ? gv("obj.dragon_axe") : id)),
};

/** Guardians: only pickaxes hurt them, so a dragon pickaxe and avernic defender over Torva. */
export const guardiansLoadout: Loadout = {
    ...tektonLoadout,
    name: "Guardians / Max melee",
    equipment: { ...tektonLoadout.equipment, weapon: gv("obj.dragon_pickaxe"), offhand: items.avernicDefender.id },
};

/** Skeletal Mystics: scythe on undead (and Torva), shadow as an option, brews for their magic. */
export const mysticsLoadout: Loadout = { ...tektonLoadout, name: "Skeletal Mystics / Max melee" };

/** Lizardman Shamans: twisted bow from range, anti-venom+ against their spit and acid. */
export const shamansLoadout: Loadout = {
    ...olmLoadout,
    name: "Lizardman Shamans / Max",
    inventory: olmLoadout.inventory.map((id, slot) => (slot === 22 ? gv("obj.antivenom_4") : id)),
};

/** Ice demon: twisted bow for the demon, a dragon axe and tinderbox for saplings and braziers. */
export const iceDemonLoadout: Loadout = {
    ...olmLoadout,
    name: "Ice demon / Max",
    inventory: olmLoadout.inventory.map((id, slot) => (slot === 22 ? gv("obj.dragon_axe") : slot === 23 ? gv("obj.tinderbox") : id)),
};

/** Tightrope: twisted bow to pick off the deathly mages and rangers from cover before crossing. */
export const tightropeLoadout: Loadout = { ...olmLoadout, name: "Tightrope / Max" };

/** Jewelled crabs: scythe paints red, twisted bow green, shadow blue; the room's hammer stuns them. */
export const crabsLoadout: Loadout = { ...olmLoadout, name: "Jewelled crabs / Max" };

/** Thieving: room to carry grubs, so the Olm kit with its spare slots. */
export const thievingLoadout: Loadout = { ...olmLoadout, name: "Thieving / Max" };

/**
 * A whole solo raid: the Olm kit plus the room tools (pickaxe for Guardians, axe for the meat tree
 * and saplings, tinderbox for braziers) and an anti-venom+, since the sim has no prep rooms.
 */
export const raidLoadout: Loadout = {
    ...olmLoadout,
    name: "Solo raid / Max",
    inventory: olmLoadout.inventory.map((id, slot) =>
        slot === 22 ? gv("obj.dragon_pickaxe") : slot === 23 ? gv("obj.dragon_axe") : slot === 24 ? gv("obj.tinderbox") : slot === 25 ? gv("obj.antivenom_4") : id,
    ),
};
