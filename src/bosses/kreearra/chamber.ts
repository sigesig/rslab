import { MagicWeapon, MeleeWeapon, RangedWeapon, Unit } from "osrs-sdk";
import { Tile } from "../../core/tile";
import type { Projanim } from "../../core/projanims";
import { toSim } from "../../cox/sdk/coords";
import { beside, fixedMax } from "../../cox/sdk/MonsterMob";
import { GwdChamber, GwdController, GwdMember, GwdMob } from "../../boss-kit/gwd/chamber";
import { shotTiming } from "../../boss-kit/gwd/timing";
import { AVIANSIE_SEQS, KREE_SEQS } from "./assets";
import { BODYGUARDS, BODYGUARD_ATTACK_SPEED, BODYGUARD_REACH, KREE_ATTACK_SPEED, KREE_MAX, KREE_SIZE, PLAYER_START, SPAWNS, knockback, pickAttack } from "./kreearra";
import { addTakeoverRoot } from "../../site/replay/takeover";

/**
 * Projectiles as Kronos sends them (heights x4 from its quarter units; delay, angle and start offset in client
 * cycles), in projanim form: Kronos' duration (base + perTile x (distance - 1)) is length + step x distance here.
 * Ticks to the hit: [shotTiming].
 */
const TORNADO: Projanim = { start: 172, end: 124, delay: 51, angle: 15, progress: 64, length: 60, step: 8 };
const SKREE_BOLT: Projanim = { start: 400, end: 124, delay: 31, angle: 16, progress: 64, length: 46, step: 10 };
const GEERIN_SPEAR: Projanim = { start: 248, end: 144, delay: 41, angle: 15, progress: 64, length: 46, step: 5 };

/** Halberds and salamanders reach a flying npc; nothing else melee does, specials included (wiki). */
const REACHES_FLYERS = /halberd|salamander/i;
const nameOf = (weapon: unknown) => String((weapon as { itemName?: string } | null)?.itemName ?? "");

/** Kree'arra's magic rolls its accuracy against your ranged defence (Mod Ash), not your magic defence. */
class KreeMagic extends MagicWeapon {
    override _defenceRoll(from: Unit, to: Unit, bonuses: never) {
        return RangedWeapon.prototype._defenceRoll.call(this, from, to, bonuses);
    }
}

/** His claw is magical melee (infobox): Protect from Melee stops it, but it rolls against your magic defence. */
class KreeClaw extends MeleeWeapon {
    override _defenceRoll(from: Unit, to: Unit, bonuses: never) {
        return MagicWeapon.prototype._defenceRoll.call(this, from, to, bonuses);
    }
}

const NO_DEFENCE = { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 };

/** The fight's chamber, the one live controller of the page (set up on every reset). */
let controller: GwdController | null = null;
const targetingKree = () => {
    const c = controller;
    return !!c && c.general.mob !== null && c.player.aggro === c.general.mob;
};

export const kree = {
    knockbacks: 0,
    claws: 0,
};
addTakeoverRoot(() => kree);

/** One step between neighbouring tiles is open: the tile isn't blocked, and a diagonal doesn't cut a blocked corner. */
function canStep(c: GwdController, from: Tile, to: Tile): boolean {
    const blocked = (t: Tile) => c.region.isMapBlocked(t.x, 63 - t.z, 1);
    if (blocked(to)) return false;
    if (from.x !== to.x && from.z !== to.z) return !blocked({ x: to.x, z: from.z }) && !blocked({ x: from.x, z: to.z });
    return true;
}

/** The grey tornado lands: one tile away from him, unless a wall (a corner) or his own body is in the way. */
function knockBack(c: GwdController, mob: GwdMob) {
    if (c.fx.holdFire || !mob.npc.alive) return;
    const p = c.bridge.sim;
    if (!p.alive) return;
    const at = toSim(mob.location);
    const to = knockback(p.tile, { x: at.x, z: at.z }, KREE_SIZE, (from, next) => canStep(c, from, next));
    if (!to) return;
    kree.knockbacks++;
    c.fx.teleport(p, to);
}

const ranged = fixedMax(new RangedWeapon(), KREE_MAX.ranged);
const magic = fixedMax(new KreeMagic(), KREE_MAX.magic);
const claw = fixedMax(new KreeClaw(), KREE_MAX.melee);

/** Both tornadoes reach anywhere in the room; the claw only while nobody targets him and he's beside you. */
function kreeAttack(c: GwdController, mob: GwdMob): boolean {
    const attack = pickAttack(c.fx.random, { adjacent: beside(mob, c.player), targeted: targetingKree() });
    if (attack === "claw") {
        kree.claws++;
        return c.melee(mob, claw, "slash", "seq.godwars_armadyl_avatar_claw_attack");
    }
    c.fx.sound(attack === "ranged" ? "synth.godwars_armadyl_avatar_attack" : "synth.godwars_armadyl_magic_whirlwind", mob.npc);
    const { ticks } = shotTiming(TORNADO, c.distanceTo(mob));
    c.shoot(mob, {
        seq: "seq.godwars_armadyl_avatar_wind_attack",
        spot: attack === "ranged" ? "spotanim.godwars_armadyl_avatar_wind_attack_spotanim" : "spotanim.godwars_armadyl_avatar_magic_attack_spotanim",
        type: TORNADO,
        weapon: attack === "ranged" ? ranged : magic,
        style: attack === "ranged" ? "range" : "magic",
        protection: attack === "ranged" ? "missiles" : "magic",
    });
    // An npc attacks after the controller has run this tick's timers, so a timer set here fires a tick sooner than its hit lands.
    if (attack === "ranged") c.fx.later(ticks + 1, () => knockBack(c, mob));
    return true;
}

const KILISA = fixedMax(new MeleeWeapon(), BODYGUARDS.kilisa.max);
const SKREE = fixedMax(new MagicWeapon(), BODYGUARDS.skree.max);
const GEERIN = fixedMax(new RangedWeapon(), BODYGUARDS.geerin.max);

const aviansie = {
    seqs: AVIANSIE_SEQS,
    size: 2,
    attackSpeed: BODYGUARD_ATTACK_SPEED,
    idle: "seq.godwars_armadyl_ready",
    walk: "seq.godwars_armadyl_walk",
    death: "seq.godwars_armadyl_death",
    deathTicks: 4,
    role: "bodyguard",
} as const;

/** Infobox stats and bonuses (Kree'arra, Flight Kilisa, Wingman Skree, Flockleader Geerin). */
const MEMBERS: GwdMember[] = [
    {
        role: "general",
        name: "Kree'arra",
        npc: "npc.godwars_armadyl_avatar",
        hitpoints: 255,
        spawn: SPAWNS.kree,
        seqs: KREE_SEQS,
        size: KREE_SIZE,
        stats: { attack: 300, strength: 200, defence: 260, range: 380, magic: 200 },
        bonuses: {
            attack: { stab: 136, slash: 136, crush: 136, magic: 0, range: 120 },
            defence: { stab: 180, slash: 180, crush: 180, magic: 200, range: 200 },
            other: { meleeStrength: 12, rangedStrength: 50, magicDamage: 1, prayer: 0 },
        },
        attackSpeed: KREE_ATTACK_SPEED,
        reach: () => (targetingKree() || (controller?.general.mob && beside(controller.general.mob, controller.player)) ? 30 : 1),
        idle: "seq.godwars_armadyl_avatar_ready",
        walk: "seq.godwars_armadyl_avatar_walk",
        death: "seq.godwars_armadyl_avatar_death",
        deathTicks: 5,
        height: 4,
        attack: kreeAttack,
    },
    {
        ...aviansie,
        name: BODYGUARDS.kilisa.name,
        npc: "npc.godwars_armadyl_bodyguard_kilisa",
        hitpoints: 133,
        spawn: SPAWNS.kilisa,
        stats: { attack: 124, strength: 118, defence: 175, range: 169, magic: 50 },
        bonuses: { attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 }, defence: NO_DEFENCE, other: { meleeStrength: 14, rangedStrength: 0, magicDamage: 1, prayer: 0 } },
        reach: 1,
        attack: (c, mob) => c.melee(mob, KILISA, "slash", "seq.godwars_armadyl_sword_attack"),
    },
    {
        ...aviansie,
        name: BODYGUARDS.skree.name,
        npc: "npc.godwars_armadyl_bodyguard_skree",
        hitpoints: 121,
        spawn: SPAWNS.skree,
        stats: { attack: 80, strength: 50, defence: 160, range: 100, magic: 150 },
        bonuses: { attack: { stab: 45, slash: 45, crush: 45, magic: 0, range: 0 }, defence: NO_DEFENCE, other: { meleeStrength: 25, rangedStrength: 0, magicDamage: 1, prayer: 0 } },
        reach: BODYGUARD_REACH,
        attack: (c, mob) =>
            c.shoot(mob, {
                seq: "seq.godwars_armadyl_cannon_attack",
                spot: "spotanim.godwars_armadyl_bolt_attack_projanim",
                type: SKREE_BOLT,
                weapon: SKREE,
                style: "magic",
                protection: "magic",
                launch: "spotanim.godwars_armadyl_bolt_attack_spotanim",
                impact: "spotanim.godwars_armadyl_bolt_hit_spotanim",
                impactHeight: 124,
                impactSound: "synth.godwars_armadyl_magic_impact",
                miss: "spotanim.failedspell_impact",
                splashes: true,
            }),
    },
    {
        ...aviansie,
        name: BODYGUARDS.geerin.name,
        npc: "npc.godwars_armadyl_bodyguard_geerin",
        hitpoints: 132,
        spawn: SPAWNS.geerin,
        stats: { attack: 80, strength: 80, defence: 175, range: 150, magic: 50 },
        bonuses: { attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 60 }, defence: NO_DEFENCE, other: { meleeStrength: 0, rangedStrength: 35, magicDamage: 1, prayer: 0 } },
        reach: BODYGUARD_REACH,
        attack: (c, mob) =>
            c.shoot(mob, {
                seq: "seq.godwars_armadyl_spear_attack",
                spot: "spotanim.godwars_armadyl_spear_travel_spotanim",
                type: GEERIN_SPEAR,
                weapon: GEERIN,
                style: "range",
                protection: "missiles",
            }),
    },
];

/** Melee at Kree'arra or his flock doesn't happen: the game's message, and the player stops. */
function refuseMelee(c: GwdController) {
    const player = c.player;
    const attack = player.attack.bind(player);
    player.attack = () => {
        const target = player.aggro as Unit | null;
        const weapon = player.equipment.weapon;
        const melee = !player.manualSpellCastSelection && (!weapon || weapon instanceof MeleeWeapon);
        if (target instanceof GwdMob && melee && !REACHES_FLYERS.test(nameOf(weapon))) {
            c.fx.message("The Aviansie is flying too high for you to attack using melee.");
            player.interruptCombat();
            return false;
        }
        return attack();
    };
}

export const KREE_CHAMBER: GwdChamber = {
    room: "kreearra",
    title: "Kree'arra",
    members: MEMBERS,
    altar: { name: "Altar", x: 5, z: 53, width: 3, height: 3 },
    door: { at: { x: PLAYER_START.x, z: PLAYER_START.z - 1 }, inside: PLAYER_START },
    setup: (c) => {
        controller = c;
        kree.knockbacks = 0;
        kree.claws = 0;
        refuseMelee(c);
    },
};
