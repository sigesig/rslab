import { MagicWeapon, MeleeWeapon, Random, RangedWeapon } from "osrs-sdk";
import { PROJANIMS } from "../../core/projanims";
import { fixedMax } from "../../cox/sdk/MonsterMob";
import { GwdChamber, GwdMember, rangeHit } from "../../boss-kit/gwd/chamber";
import { BREE_SEQS, GROWLER_SEQS, STARLIGHT_SEQS, ZILYANA_SEQS } from "./assets";

/** Commander Zilyana's infobox: max hit 27 melee, magic 10-20 (Mod Ash), attack speed 2, 255 hitpoints. */
export const ZILYANA_HP = 255;
export const MELEE_MAX = 27;
export const MAGIC_MIN = 10;
export const MAGIC_MAX = 20;
export const ATTACK_SPEED = 2;
/**
 * Guess: the wiki gives no split between her two attacks (both only from melee distance); the OpenRune port's
 * weights are 3 melee : 2 magic.
 */
export const MAGIC_ODDS = 2 / 5;
/** Guess: her magic graphic shows on you at once and the hit lands a tick later. */
export const MAGIC_HIT_DELAY = 1;

/** Captured on Graardor's sergeants (10 tiles); assumed the same here. */
const BODYGUARD_REACH = 10;

const melee = fixedMax(new MeleeWeapon(), MELEE_MAX);
const magic = rangeHit(new MagicWeapon(), MAGIC_MIN, MAGIC_MAX);
const starlightMelee = fixedMax(new MeleeWeapon(), 15);
const growlerMagic = fixedMax(new MagicWeapon(), 16);
const breeRanged = fixedMax(new RangedWeapon(), 16);

/** Wiki infobox defences: one value per style; the engine has one ranged defence (light/standard, not heavy). */
const defence = (stab: number, slash: number, crush: number, magicDef: number, range: number) => ({ stab, slash, crush, magic: magicDef, range });
const other = (meleeStrength: number, rangedStrength = 0) => ({ meleeStrength, rangedStrength, magicDamage: 1, prayer: 0 });

export const ZILYANA: GwdMember = {
    role: "general",
    name: "Commander Zilyana",
    npc: "npc.godwars_saradomin_avatar",
    seqs: ZILYANA_SEQS,
    size: 2,
    hitpoints: ZILYANA_HP,
    spawn: { x: 17, z: 21 },
    stats: { attack: 280, strength: 196, defence: 300, range: 250, magic: 300 },
    bonuses: {
        attack: { stab: 195, slash: 195, crush: 195, magic: 200, range: 0 },
        defence: defence(100, 100, 100, 100, 100),
        other: other(20),
    },
    attackSpeed: ATTACK_SPEED,
    reach: 1,
    idle: "seq.godwars_saradomin_ready",
    walk: "seq.godwars_saradomin_walk",
    death: "seq.godwars_saradomin_death",
    deathTicks: 15,
    attack: (c, mob) => {
        if (Random.get() < MAGIC_ODDS)
            return c.strike(mob, magic, "magic", "magic", "seq.godwars_saradomin_magic_attack", "spotanim.godwars_saradomin_light_attk_spot", MAGIC_HIT_DELAY, "synth.godwars_saradomin_magic_impact");
        return c.melee(mob, melee, "crush", "seq.godwars_saradomin_attack");
    },
};

export const STARLIGHT: GwdMember = {
    role: "bodyguard",
    name: "Starlight",
    npc: "npc.godwars_saradomin_unicorn",
    seqs: STARLIGHT_SEQS,
    size: 2,
    hitpoints: 160,
    spawn: { x: 23, z: 13 },
    stats: { attack: 120, strength: 125, defence: 120, range: 1, magic: 125 },
    bonuses: {
        attack: { stab: 60, slash: 60, crush: 60, magic: 0, range: 0 },
        defence: defence(12, 14, 13, 5, 13),
        other: other(10),
    },
    attackSpeed: 5,
    reach: 1,
    idle: "seq.unicorn_rework_ready",
    walk: "seq.unicorn_rework_walk",
    death: "seq.unicorn_rework_death",
    deathTicks: 16,
    attack: (c, mob) => c.melee(mob, starlightMelee, "crush", "seq.unicorn_rework_attack"),
};

export const GROWLER: GwdMember = {
    role: "bodyguard",
    name: "Growler",
    npc: "npc.godwars_saradomin_lion",
    seqs: GROWLER_SEQS,
    size: 3,
    hitpoints: 146,
    spawn: { x: 16, z: 16 },
    stats: { attack: 100, strength: 101, defence: 120, range: 1, magic: 150 },
    bonuses: {
        attack: { stab: 10, slash: 10, crush: 10, magic: 0, range: 0 },
        defence: defence(12, 14, 14, 18, 5),
        other: other(7),
    },
    attackSpeed: 5,
    reach: BODYGUARD_REACH,
    idle: "seq.godwars_lion_ready",
    walk: "seq.godwars_lion_walk",
    death: "seq.godwars_lion_death",
    deathTicks: 14,
    attack: (c, mob) =>
        c.shoot(mob, {
            seq: "seq.godwars_lion_magic_attack",
            spot: "spotanim.godwars_lion_magic_proj",
            type: PROJANIMS.magic_spell,
            weapon: growlerMagic,
            style: "magic",
            protection: "magic",
            launch: "spotanim.godwars_lion_magic_spot",
            impact: "spotanim.godwars_lion_magic_impact",
            impactSound: "synth.godwars_lion_magic_impact",
            miss: "spotanim.failedspell_impact",
            splashes: true,
        }),
};

export const BREE: GwdMember = {
    role: "bodyguard",
    name: "Bree",
    npc: "npc.godwars_saradomin_centaur",
    seqs: BREE_SEQS,
    size: 2,
    hitpoints: 162,
    spawn: { x: 22, z: 26 },
    stats: { attack: 110, strength: 80, defence: 130, range: 150, magic: 80 },
    bonuses: {
        attack: { stab: 10, slash: 10, crush: 10, magic: 0, range: 0 },
        defence: defence(12, 14, 14, 18, 5),
        other: other(7),
    },
    attackSpeed: 5,
    reach: BODYGUARD_REACH,
    idle: "seq.fairy2_centaur_ready",
    walk: "seq.fairy2_centaur_walk",
    death: "seq.godwars_centaur_death",
    deathTicks: 17,
    attack: (c, mob) =>
        c.shoot(mob, {
            seq: "seq.godwars_centaur_attack_ranged",
            spot: "spotanim.godwars_centaur_arrow_proj",
            type: PROJANIMS.arrow,
            weapon: breeRanged,
            style: "range",
            protection: "missiles",
            launch: "spotanim.godwars_centaur_arrow_launch",
        }),
};

/** The chamber as the OpenRune instance spawns it; the door is on the east wall, the altar in the west alcove. */
export const CHAMBER: GwdChamber = {
    room: "zilyana",
    title: "Commander Zilyana",
    members: [ZILYANA, STARLIGHT, GROWLER, BREE],
    altar: { name: "Saradomin altar", x: 5, z: 19, width: 4, height: 4 },
    door: { at: { x: 28, z: 17 }, inside: { x: 27, z: 17 } },
};
