import { MagicWeapon, MeleeWeapon, Random, RangedWeapon } from "osrs-sdk";
import { gv } from "../../assets";
import type { Projanim } from "../../core/projanims";
import type { Rng } from "../../core/rng";
import type { Tile } from "../../core/tile";
import { fixedMax } from "../../cox/sdk/MonsterMob";
import { GwdChamber, GwdMember, rangeHit } from "../../boss-kit/gwd/chamber";
import { GRAARDOR_SEQS, SERGEANT_SEQS } from "./assets";

/** General Graardor's infobox: 255 hitpoints, attack speed 6, melee up to 60, the ranged slam 15-35 (Mod Ash). */
export const GRAARDOR_HP = 255;
export const MELEE_MAX = 60;
export const SLAM_MIN = 15;
export const SLAM_MAX = 35;
export const ATTACK_SPEED = 6;
/** Mod Ash: "2/3 melee, 1/3 ranged"; both only from melee distance of his target. */
export const SLAM_ODDS = 1 / 3;

/**
 * Projectiles as packet captures show them (Scim.GG): the slam's rocks skim the floor and take the same time at any
 * distance; Steelwill's spell and Grimspike's axe fly longer the further you are.
 */
export const SLAM_PROJANIM: Projanim = { start: 0, end: 0, delay: 31, angle: 16, length: 39, progress: 200, step: 0 };
export const SONIC_PROJANIM: Projanim = { start: 90, end: 124, delay: 30, angle: 16, length: 16, progress: 64, step: 10 };
export const AXE_PROJANIM: Projanim = { start: 120, end: 146, delay: 30, angle: 15, length: 16, progress: 11, step: 5 };

/** Where he comes back in the room: 8 of 11 captured respawns on his spawn tile, the others a tile off it. */
const respawnTile = (random: Rng): Tile => {
    const roll = random.nextInt(11);
    return roll < 8 ? { x: 56, z: 46 } : roll < 10 ? { x: 57, z: 45 } : { x: 55, z: 47 };
};

const punch = fixedMax(new MeleeWeapon(), MELEE_MAX);
const slam = rangeHit(new RangedWeapon(), SLAM_MIN, SLAM_MAX);
const flail = fixedMax(new MeleeWeapon(), 15);
const sonic = fixedMax(new MagicWeapon(), 15);
const axe = fixedMax(new RangedWeapon(), 21);

const other = (meleeStrength: number, rangedStrength = 0) => ({ meleeStrength, rangedStrength, magicDamage: 1, prayer: 0 });
const NO_DEFENCE = { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 };

export const GRAARDOR: GwdMember = {
    role: "general",
    name: "General Graardor",
    npc: "npc.godwars_bandos_avatar",
    seqs: GRAARDOR_SEQS,
    size: 4,
    hitpoints: GRAARDOR_HP,
    spawn: { x: 56, z: 46 },
    respawn: respawnTile,
    stats: { attack: 280, strength: 350, defence: 250, range: 350, magic: 80 },
    bonuses: {
        attack: { stab: 120, slash: 120, crush: 120, magic: 0, range: 100 },
        defence: { stab: 90, slash: 90, crush: 90, magic: 298, range: 90 },
        other: other(43, 40),
    },
    attackSpeed: ATTACK_SPEED,
    reach: 1,
    idle: "seq.godwars_bandos_ready",
    walk: "seq.godwars_bandos_walk",
    death: "seq.godwars_bandos_death",
    deathTicks: 8,
    attack: (c, mob) => {
        if (Random.get() < SLAM_ODDS) {
            mob.addSpotAnim({ id: gv("spotanim.godwars_bandos_spot"), channel: "gwd", height: 30 / 128 });
            return c.shoot(mob, {
                seq: "seq.godwars_bandos_ranged",
                spot: "spotanim.godwars_bandos_proj",
                type: SLAM_PROJANIM,
                weapon: slam,
                style: "range",
                protection: "missiles",
                impact: "spotanim.windwave_impact",
                impactHeight: 124,
                miss: "spotanim.failedspell_impact",
            });
        }
        return c.melee(mob, punch, "crush", "seq.godwars_bandos_attack");
    },
};

/** Steelwill and Grimspike attack from 10 tiles away (packet captures). */
const SERGEANT_REACH = 10;

const sergeant = (name: string, npc: GwdMember["npc"], spawn: { x: number; z: number }, hitpoints: number, stats: GwdMember["stats"]) => ({
    role: "bodyguard" as const,
    name,
    npc,
    seqs: SERGEANT_SEQS,
    size: 1,
    hitpoints,
    spawn,
    stats,
    attackSpeed: 5,
    idle: "seq.slice_surface_goblin_sergent_ready" as const,
    walk: "seq.slice_surface_goblin_sergent_walk" as const,
    death: "seq.slice_surface_goblin_sergent_death" as const,
    deathTicks: 4,
});

export const STRONGSTACK: GwdMember = {
    ...sergeant("Sergeant Strongstack", "npc.godwars_sergeant_goblin1", { x: 50, z: 46 }, 128, { attack: 124, strength: 118, defence: 125, range: 50, magic: 50 }),
    bonuses: { attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 }, defence: NO_DEFENCE, other: other(14) },
    reach: 1,
    attack: (c, mob) => c.melee(mob, flail, "crush", "seq.slice_surface_goblin_sergent_attack"),
};

export const STEELWILL: GwdMember = {
    ...sergeant("Sergeant Steelwill", "npc.godwars_sergeant_goblin2", { x: 56, z: 40 }, 127, { attack: 80, strength: 50, defence: 150, range: 1, magic: 150 }),
    bonuses: { attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 }, defence: NO_DEFENCE, other: other(6) },
    reach: SERGEANT_REACH,
    attack: (c, mob) =>
        c.shoot(mob, {
            seq: "seq.godwars_sergeant_goblin2_sonic",
            spot: "spotanim.godwars_goblin2_sonic_attk_proj",
            type: SONIC_PROJANIM,
            weapon: sonic,
            style: "magic",
            protection: "magic",
            launch: "spotanim.godwars_goblin2_sonic_attk_spot",
            impact: "spotanim.earthwave_impact",
            impactHeight: 124,
            miss: "spotanim.failedspell_impact",
            splashes: true,
        }),
};

export const GRIMSPIKE: GwdMember = {
    ...sergeant("Sergeant Grimspike", "npc.godwars_sergeant_goblin3", { x: 52, z: 50 }, 146, { attack: 80, strength: 80, defence: 132, range: 150, magic: 50 }),
    bonuses: { attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 20 }, defence: NO_DEFENCE, other: other(0, 20) },
    reach: SERGEANT_REACH,
    attack: (c, mob) =>
        c.shoot(mob, {
            seq: "seq.godwars_sergeant_goblin3_ranged",
            spot: "spotanim.godwars_goblin3_handaxe_proj",
            type: AXE_PROJANIM,
            weapon: axe,
            style: "range",
            protection: "missiles",
            launch: "spotanim.godwars_sergeant_goblin3_ranged",
        }),
};

/** The chamber as the OpenRune instance spawns it; the door is on the west wall, the altar in the north alcove. */
export const CHAMBER: GwdChamber = {
    room: "graardor",
    title: "General Graardor",
    bodyguardLag: 4,
    members: [GRAARDOR, STRONGSTACK, STEELWILL, GRIMSPIKE],
    altar: { name: "Bandos altar", x: 53, z: 58, width: 3, height: 3 },
    door: { at: { x: 47, z: 42 }, inside: { x: 48, z: 42 } },
};
