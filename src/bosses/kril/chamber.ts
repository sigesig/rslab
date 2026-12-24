import { MagicWeapon, MeleeWeapon, RangedWeapon } from "osrs-sdk";
import type { Projanim } from "../../core/projanims";
import { gv } from "../../assets";
import { fixedMax } from "../../cox/sdk/MonsterMob";
import { GwdChamber, GwdController, GwdMember, GwdMob, rangeHit } from "../../boss-kit/gwd/chamber";
import { shotTiming } from "../../boss-kit/gwd/timing";
import { sfx } from "../../boss-kit/sfx";
import { DEMON_SEQS, KRIL_SEQS } from "./assets";
import {
    BODYGUARDS,
    BODYGUARD_ATTACK_SPEED,
    BODYGUARD_REACH,
    KRIL_ATTACK_SPEED,
    KRIL_MAGIC,
    KRIL_MELEE_MAX,
    KRIL_POISON,
    KRIL_SIZE,
    KRIL_SMASH,
    PLAYER_START,
    POISON_CHANCE,
    SMASH_YELL,
    SPAWNS,
    pickAttack,
    smashDrain,
} from "./kril";

/**
 * Projectiles as Kronos sends them (heights x4 from its quarter units; delay, angle and start offset in client
 * cycles), in projanim form: Kronos' duration (base + perTile x (distance - 1)) is length + step x distance here.
 */
const SHOCK_WAVE: Projanim = { start: 0, end: 0, delay: 50, angle: 16, progress: 155, length: 46, step: 5 };
const ZAKLN_SHOT: Projanim = { start: 120, end: 144, delay: 30, angle: 15, progress: 64, length: 41, step: 5 };
const BALFRUG_FIREBALL: Projanim = { start: 88, end: 124, delay: 30, angle: 16, progress: 64, length: 46, step: 5 };

const melee = fixedMax(new MeleeWeapon(), KRIL_MELEE_MAX);
const shockWave = rangeHit(new MagicWeapon(), KRIL_MAGIC.min, KRIL_MAGIC.max);

export const kril = { smashes: 0, poisoned: 0 };

let controller: GwdController | null = null;

const SPECTRAL = /spectral spirit shield/i;
const nameOf = (item: unknown) => String((item as { itemName?: string } | null)?.itemName ?? "");

/** "YARRRRRRR!": 35-49 straight through prayer and defence, and half your prayer points (a quarter with a spectral). */
function smash(c: GwdController, mob: GwdMob): boolean {
    kril.smashes++;
    mob.play("seq.godwars_zamorak_attack");
    c.fx.say(mob.npc, SMASH_YELL);
    const damage = c.fx.roll({ min: KRIL_SMASH.min, max: KRIL_SMASH.max });
    c.fx.hazard(c.bridge.sim, damage, 0, "K'ril Tsutsaroth");
    c.took(mob, damage);
    const player = c.player;
    const prayer = player.currentStats.prayer ?? 0;
    const left = prayer - smashDrain(prayer, SPECTRAL.test(nameOf(player.equipment.offhand)));
    player.currentStats.prayer = left;
    c.bridge.sim.stats.prayer = left;
    c.bridge.apply(c.fx.drain());
    return true;
}

/** Both his attacks need you beside him; Protect from Melee invites the smash. */
function krilAttack(c: GwdController, mob: GwdMob): boolean {
    const attack = pickAttack(c.fx.random, { inMelee: true, prayingMelee: c.bridge.sim.overhead === "melee" });
    if (attack === "smash") return smash(c, mob);
    if (attack === "magic") {
        return c.shoot(mob, {
            seq: "seq.godwars_zamorak_magic_attack",
            spot: "spotanim.godwars_zamorak_magic_attack_proj",
            type: SHOCK_WAVE,
            weapon: shockWave,
            style: "magic",
            protection: "magic",
            launch: "spotanim.godwars_zamorak_magic_attack_spot",
        });
    }
    if (!c.melee(mob, melee, "slash", "seq.godwars_zamorak_attack")) return false;
    if (c.fx.random.next() < POISON_CHANCE) {
        kril.poisoned++;
        c.bridge.poison.apply(KRIL_POISON);
    }
    return true;
}

const TSTANON = fixedMax(new MeleeWeapon(), BODYGUARDS.tstanon.max);
const ZAKLN = fixedMax(new RangedWeapon(), BODYGUARDS.zakln.max);
const BALFRUG = fixedMax(new MagicWeapon(), BODYGUARDS.balfrug.max);

/**
 * Balfrug's fireball: the wiki calls it an abnormal projectile, its damage lands as he casts; the fireball still
 * flies and bursts on you (or fizzles on a miss) when it gets there.
 */
function balfrugAttack(c: GwdController, mob: GwdMob): boolean {
    const { arrive, ticks } = shotTiming(BALFRUG_FIREBALL, c.distanceTo(mob));
    mob.play("seq.demon_update_fireball_cast");
    mob.addSpotAnim({ id: gv("spotanim.godwars_black_demon_fireball_spot"), channel: "gwd" });
    c.fx.projectile(mob.npc, c.bridge.sim, "spotanim.godwars_black_demon_fireball_proj", ticks, {
        start: BALFRUG_FIREBALL.start,
        end: BALFRUG_FIREBALL.end,
        delay: BALFRUG_FIREBALL.delay,
        angle: BALFRUG_FIREBALL.angle,
        progress: BALFRUG_FIREBALL.progress,
        travel: arrive - BALFRUG_FIREBALL.delay,
    });
    const damage = c.bridge.npcHit(mob, BALFRUG, "magic", "magic", 0, 0, undefined, true);
    c.took(mob, damage);
    const landed = BALFRUG.lastHitHit && c.bridge.sim.overhead !== "magic";
    c.player.addSpotAnim({ id: gv(landed ? "spotanim.firewave_impact" : "spotanim.failedspell_impact"), channel: "gwd-impact", delay: arrive, height: landed ? 0 : 124 / 128 });
    sfx(landed ? "synth.firewave_hit" : "synth.spellfail", undefined, 15, arrive * 20);
    c.bridge.apply(c.fx.drain());
    return true;
}

/** Balfrug's death scream, played here: the CoX ice demon shares his death animation, so it can't be baked into it. */
function balfrugHit(rolled: number): number {
    const npc = controller?.slots.find((s) => s.member.name === BODYGUARDS.balfrug.name)?.npc;
    if (!npc) return 0;
    const dealt = Math.min(npc.hp, rolled);
    npc.hp -= dealt;
    if (dealt > 0 && npc.hp <= 0) sfx("synth.black_demon_death");
    return dealt;
}

const demon = { seqs: DEMON_SEQS, attackSpeed: BODYGUARD_ATTACK_SPEED, idle: "seq.demon_ready", walk: "seq.demon_walk", deathTicks: 4, role: "bodyguard", demon: true } as const;
const noBonus = { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 };

/** Infobox stats and bonuses (K'ril Tsutsaroth, Tstanon Karlak, Zakl'n Gritch, Balfrug Kreeyath). */
const MEMBERS: GwdMember[] = [
    {
        role: "general",
        name: "K'ril Tsutsaroth",
        npc: "npc.godwars_zamorak_avatar",
        hitpoints: 255,
        spawn: SPAWNS.kril,
        seqs: KRIL_SEQS,
        size: KRIL_SIZE,
        stats: { attack: 340, strength: 300, defence: 270, range: 1, magic: 200 },
        bonuses: {
            attack: { stab: 160, slash: 160, crush: 160, magic: 0, range: 0 },
            defence: { stab: 70, slash: 80, crush: 80, magic: 80, range: 80 },
            other: { meleeStrength: 31, rangedStrength: 0, magicDamage: 1, prayer: 0 },
        },
        attackSpeed: KRIL_ATTACK_SPEED,
        reach: 1,
        idle: "seq.godwars_zamorak_ready",
        walk: "seq.godwars_zamorak_walk",
        death: "seq.godwars_zamorak_death",
        deathTicks: 5,
        height: 4,
        demon: true,
        attack: krilAttack,
    },
    {
        ...demon,
        name: BODYGUARDS.tstanon.name,
        npc: "npc.godwars_ancient_greater_demon",
        hitpoints: 142,
        spawn: SPAWNS.tstanon,
        size: 3,
        stats: { attack: 124, strength: 118, defence: 125, range: 50, magic: 50 },
        bonuses: { attack: noBonus, defence: { ...noBonus, magic: -5 }, other: { meleeStrength: 14, rangedStrength: 0, magicDamage: 1, prayer: 0 } },
        reach: 1,
        death: "seq.demon_death_greater",
        attack: (c, mob) => {
            if (!c.melee(mob, TSTANON, "slash", "seq.demon_attack")) return false;
            sfx("synth.demon_attack");
            return true;
        },
    },
    {
        ...demon,
        name: BODYGUARDS.zakln.name,
        npc: "npc.godwars_ancient_lesser_demon",
        hitpoints: 150,
        spawn: SPAWNS.zakln,
        size: 2,
        stats: { attack: 83, strength: 76, defence: 127, range: 150, magic: 50 },
        bonuses: { attack: { ...noBonus, range: 20 }, defence: { ...noBonus, magic: -5 }, other: { meleeStrength: 0, rangedStrength: 20, magicDamage: 1, prayer: 0 } },
        reach: BODYGUARD_REACH,
        death: "seq.demon_death_greater",
        attack: (c, mob) =>
            c.shoot(mob, {
                seq: "seq.demon_update_fireball_cast",
                spot: "spotanim.godwars_zamorak_bdygrd_ranged_proj",
                type: ZAKLN_SHOT,
                weapon: ZAKLN,
                style: "range",
                protection: "missiles",
                launch: "spotanim.godwars_zamarok_bdygrd_ranged_spot",
            }),
    },
    {
        ...demon,
        name: BODYGUARDS.balfrug.name,
        npc: "npc.godwars_ancient_black_demon",
        hitpoints: 161,
        spawn: SPAWNS.balfrug,
        size: 3,
        stats: { attack: 115, strength: 60, defence: 153, range: 1, magic: 150 },
        bonuses: { attack: noBonus, defence: { ...noBonus, magic: 10 }, other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 1, prayer: 0 } },
        reach: BODYGUARD_REACH,
        death: "seq.demon_death",
        attack: balfrugAttack,
        hit: balfrugHit,
    },
];

export const KRIL_CHAMBER: GwdChamber = {
    room: "kril",
    title: "K'ril Tsutsaroth",
    members: MEMBERS,
    altar: { name: "Altar", x: 57, z: 11, width: 4, height: 4 },
    door: { at: { x: PLAYER_START.x, z: PLAYER_START.z + 1 }, inside: PLAYER_START },
    setup: (c) => {
        kril.smashes = 0;
        kril.poisoned = 0;
        controller = c;
    },
};
