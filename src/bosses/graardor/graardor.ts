import { MagicWeapon, MeleeWeapon, Random, RangedWeapon } from "osrs-sdk";
import { PROJANIMS, Projanim } from "../../core/projanims";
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

/** The server's projanim for the slam's rocks (projanim.godwars_bandos_ranged). */
export const SLAM_PROJANIM: Projanim = { start: 75, end: 100, delay: 25, angle: 8, length: 15, progress: 11, step: 5 };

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
    deathTicks: 11,
    attack: (c, mob) => {
        if (Random.get() < SLAM_ODDS)
            return c.shoot(mob, {
                seq: "seq.godwars_bandos_ranged",
                spot: "spotanim.godwars_bandos_proj",
                type: SLAM_PROJANIM,
                weapon: slam,
                style: "range",
                protection: "missiles",
            });
        return c.melee(mob, punch, "crush", "seq.godwars_bandos_attack");
    },
};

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
    reach: 7,
    attack: (c, mob) =>
        c.shoot(mob, {
            seq: "seq.godwars_sergeant_goblin2_sonic",
            spot: "spotanim.godwars_goblin2_sonic_attk_proj",
            type: PROJANIMS.magic_spell,
            weapon: sonic,
            style: "magic",
            protection: "magic",
            launch: "spotanim.godwars_goblin2_sonic_attk_spot",
            impact: "spotanim.godwars_goblin2_sonic_impact",
            impactSound: "synth.godwars_bandos_magic_impact",
        }),
};

export const GRIMSPIKE: GwdMember = {
    ...sergeant("Sergeant Grimspike", "npc.godwars_sergeant_goblin3", { x: 52, z: 50 }, 146, { attack: 80, strength: 80, defence: 132, range: 150, magic: 50 }),
    bonuses: { attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 20 }, defence: NO_DEFENCE, other: other(0, 20) },
    reach: 7,
    attack: (c, mob) =>
        c.shoot(mob, {
            seq: "seq.godwars_sergeant_goblin3_ranged",
            spot: "spotanim.godwars_goblin3_handaxe_proj",
            type: PROJANIMS.thrown,
            weapon: axe,
            style: "range",
            protection: "missiles",
        }),
};

/** The chamber as the OpenRune instance spawns it; the door is on the west wall, the altar in the north alcove. */
export const CHAMBER: GwdChamber = {
    room: "graardor",
    title: "General Graardor",
    members: [GRAARDOR, STRONGSTACK, STEELWILL, GRIMSPIKE],
    altar: { name: "Bandos altar", x: 53, z: 58, width: 3, height: 3 },
    door: { at: { x: 47, z: 42 }, inside: { x: 48, z: 42 } },
};
