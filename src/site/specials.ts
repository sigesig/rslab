import { Equipment, Offhand, Player, PlayerRegenTimer, Projectile, Random, Settings, Weapon } from "osrs-sdk";
import type { AttackBonuses, Mob, ProjectileOptions, Unit } from "osrs-sdk";
import { gv } from "../assets";
import { chat } from "../app/chat";
import { PLAYER_POISON } from "../cox/sdk/FxBridge";
import {
    BLEED_DAMAGE,
    BLEED_EVERY,
    BLEED_HITS,
    BURN_EVERY,
    BURN_HITS,
    DEFENCE_DRAIN_CAPS,
    DrainStat,
    MAX_BURNS,
    SNAPSHOT_ACCURACY,
    SPEC_ENERGY,
    TEKTON_MISS_SHARE,
    TEKTON_WARSTRIKE_MIN,
    WARSTRIKE_ORDER,
    burningBarrage,
    disruptDamage,
    drainInOrder,
    eviscerateDamage,
    godswordMax,
    immolateBase,
    penanceMultiplier,
    regenStep,
    smashed,
    swarmMax,
    weakened,
} from "../core/specials";
import { SPEC_SPOTS, SpecSpot, purgeSpots } from "../core/specSpots";
import type { Gameval } from "../generated/gamevals";
import { GEAR_SEQS } from "./gearLooks";

/**
 * Weapon special attacks for every sim (wiki numbers in src/core/specials.ts). The engine already draws
 * the spec bar and orb, regenerates energy and calls a weapon's specialAttack(); this gives the weapons
 * the gear setups use their specials, whatever class a boss registered for them, by arming the equipped
 * weapon. A spec is one or more ordinary attacks made while a {@link Strike} bends the weapon's rolls.
 */

/** How a special bends one attack's rolls. */
export interface Strike {
    /** Attack roll multiplier. */
    accuracy?: number;
    /** New max hit from the weapon's own. */
    damage?: (max: number) => number;
    /** Max hit worked out from scratch (spells with their own base). */
    maxHit?: (from: Unit, to: Unit, bonuses: AttackBonuses) => number;
    /** Turns the hit chance into the one used; "always" and "never" skip the roll. */
    hit?: "always" | "never" | ((chance: number) => number);
    /** Damage once the hit lands, from the max hit. */
    roll?: (max: number) => number;
    /** Style the attack uses (and its hitsplat); otherwise the weapon's selected style. */
    style?: string;
    /** Defence the target rolls (the wiki's "Defence roll"); the attack roll keeps the selected style. */
    defence?: string;
    /** Rolls against the target's magic defence (Eclipse). */
    magicDefence?: boolean;
    /** Leaves offensive prayers and void out of the max hit (Snapshot, Chainhit). */
    plainMax?: boolean;
    /** Enchanted bolts: guaranteed on a landed hit (Evoke), or never (Annihilate). */
    bolts?: "always" | "never";
}

const ACTIVE = new WeakMap<Weapon, Strike>();

/** The special the weapon is firing right now, if any (gear classes read `bolts`). */
export const activeStrike = (weapon: Weapon): Strike | undefined => ACTIVE.get(weapon);

interface Hit {
    done: boolean;
    damage: number;
    landed: boolean;
}

/** One attack from [weapon] with [strike] bending it. */
function strike(weapon: Weapon, from: Unit, to: Unit, how: Strike, options: ProjectileOptions = {}): Hit {
    ACTIVE.set(weapon, how);
    try {
        const bonuses: AttackBonuses = { isSpecialAttack: true };
        if (how.style) bonuses.attackStyle = how.style;
        const done = weapon.attack(from, to, bonuses, options);
        return { done, damage: done ? weapon.damage : 0, landed: done && weapon.lastHitHit };
    } finally {
        ACTIVE.delete(weapon);
    }
}

type Rolls = Pick<Weapon, "_attackRoll" | "_defenceRoll" | "_hitChance" | "_maxHit" | "_calculateHitDamage">;

/** Makes [weapon]'s rolls read the active strike. */
function bendRolls(weapon: Weapon) {
    const base: Rolls = {
        _attackRoll: weapon._attackRoll,
        _defenceRoll: weapon._defenceRoll,
        _hitChance: weapon._hitChance,
        _maxHit: weapon._maxHit,
        _calculateHitDamage: weapon._calculateHitDamage,
    };
    const own = weapon as Weapon & Rolls;
    own._attackRoll = function (from, to, bonuses) {
        const roll = base._attackRoll.call(this, from, to, bonuses);
        const how = ACTIVE.get(this);
        return how?.accuracy ? Math.floor(roll * how.accuracy) : roll;
    };
    own._defenceRoll = function (from, to, bonuses) {
        const how = ACTIVE.get(this);
        if (how?.magicDefence) return (9 + to.currentStats.magic) * (to.bonuses.defence.magic + 64);
        if (how?.defence) return base._defenceRoll.call(this, from, to, { ...bonuses, attackStyle: how.defence });
        return base._defenceRoll.call(this, from, to, bonuses);
    };
    own._hitChance = function (from, to, bonuses) {
        const hit = ACTIVE.get(this)?.hit;
        if (hit === "always") return 1;
        if (hit === "never") return -1;
        const chance = base._hitChance.call(this, from, to, bonuses);
        return hit ? hit(chance) : chance;
    };
    own._maxHit = function (from, to, bonuses) {
        const how = ACTIVE.get(this);
        if (how?.maxHit) return how.maxHit(from, to, bonuses);
        const plain = how?.plainMax ? { ...bonuses, voidMultiplier: 1, effectivePrayers: { ...bonuses.effectivePrayers, range: undefined, strength: undefined, magic: undefined } } : bonuses;
        const max = base._maxHit.call(this, from, to, plain);
        return how?.damage ? how.damage(max) : max;
    };
    own._calculateHitDamage = function (from, to, bonuses) {
        const roll = ACTIVE.get(this)?.roll;
        if (!roll) return base._calculateHitDamage.call(this, from, to, bonuses);
        this.lastHitHit = true;
        return roll(this._maxHit(from, to, bonuses));
    };
}

interface SpecContext {
    weapon: Weapon;
    player: Player;
    target: Unit;
}

interface Special {
    /** Animation the player plays instead of the usual swing. */
    seq?: keyof typeof GEAR_SEQS;
    /** Runs the special; false when it did not happen (no energy is used then). */
    run?: (spec: SpecContext) => boolean;
    /** A special that happens on click, without a target (Keris partisan of the sun). */
    instant?: (player: Player, weapon: Weapon) => boolean;
    /** Ticks until the next attack after this one, when not the weapon's speed. */
    speed?: number;
}

const nameOf = (weapon: Weapon | null | undefined) => String(weapon?.itemName ?? "").toLowerCase();
const named = (unit: Unit) => (typeof unit.mobName === "function" ? unit.mobName() : "");
const isTekton = (unit: Unit) => named(unit).startsWith("Tekton");
const isDemon = (unit: Unit) => (unit as Unit & { isDemon?: boolean }).isDemon === true;
const hp = (unit: Unit) => unit.currentStats.hitpoint;

/** Lowest Defence a special can leave [unit] at (some bosses only drain so far). */
function defenceFloor(unit: Unit): number {
    const cap = DEFENCE_DRAIN_CAPS[named(unit)];
    return cap === undefined ? 0 : Math.max(0, unit.stats.defence - cap);
}

function setDefence(unit: Unit, level: number) {
    unit.currentStats.defence = Math.max(Math.min(unit.currentStats.defence, defenceFloor(unit)), level);
}

/** Drains [amount] levels from [unit] in Warstrike order, or from Defence alone. */
function drain(unit: Unit, amount: number, order: readonly DrainStat[] = WARSTRIKE_ORDER) {
    const stats = unit.currentStats as unknown as Record<DrainStat, number | undefined>;
    const levels = Object.fromEntries(order.filter((stat) => typeof stats[stat] === "number").map((stat) => [stat, stats[stat]]));
    const after = drainInOrder(levels, amount, order, { defence: defenceFloor(unit) });
    for (const [stat, level] of Object.entries(after)) stats[stat as DrainStat] = level;
}

/** Smash and Pulverize: [share] of the current Defence on a hit that deals damage; Tekton's quirks. */
function smash(share: number, accuracy?: number) {
    const tektonFirst = new WeakSet<Unit>();
    return ({ weapon, player, target }: SpecContext) => {
        const sure = isTekton(target) && !tektonFirst.has(target);
        const hit = strike(weapon, player, target, { accuracy, damage: share === 0.3 ? (max) => Math.floor(max * 1.5) : undefined, defence: "crush", hit: sure ? "always" : undefined });
        if (!hit.done) return false;
        if (hit.damage > 0) {
            if (isTekton(target)) tektonFirst.add(target);
            setDefence(target, smashed(target.currentStats.defence, share));
        } else if (isTekton(target)) {
            setDefence(target, smashed(target.currentStats.defence, TEKTON_MISS_SHARE));
        }
        return true;
    };
}

/** Hidden hits on [target] every [every] ticks after [start] (burns and bleeds). */
function scheduleHits(player: Player, target: Unit, count: number, damage: number, every: number, start = 1, tag = "dot") {
    for (let i = 0; i < count; i++) {
        target.addProjectile(new Projectile(null, damage, player, target, tag, { setDelay: start + i * every, visuals: { hidden: true } }));
    }
}

const BURN = "burn";
const burnsOn = (target: Unit) => target.incomingProjectiles.filter((p) => p.attackStyle === BURN);

function burn(player: Player, target: Unit) {
    if (Math.ceil(burnsOn(target).length / BURN_HITS) >= MAX_BURNS) return;
    scheduleHits(player, target, BURN_HITS, 1, BURN_EVERY, BURN_EVERY, BURN);
}

/** Living mobs [target]'s region holds within [range] tiles of [around] (multi-combat specials). */
function nearby(target: Unit, around: Unit, range: number): Unit[] {
    const mobs = (target.region?.mobs ?? []) as Mob[];
    return mobs.filter((mob) => {
        if (mob === target || mob.isDying() || hp(mob) <= 0) return false;
        if (typeof mob.canBeAttacked === "function" && !mob.canBeAttacked()) return false;
        const dx = Math.max(0, Math.abs(mob.location.x - around.location.x) - (mob.size - 1));
        const dy = Math.max(0, Math.abs(mob.location.y - around.location.y) - (mob.size - 1));
        return Math.max(dx, dy) <= range;
    });
}

/** Binds a small target (bosses don't bind) for [ticks]. */
function bind(target: Unit, ticks: number) {
    if (target.size <= 1) target.freeze(ticks);
}

/** The last player to attack each target (the bone dagger's true strike reads it). */
const LAST_ATTACKER = new WeakMap<Unit, Unit>();

const inToa = () => document.body?.dataset.sim === "toa";

const ECLIPSE_SET = ["eclipse moon helm", "eclipse moon chestplate", "eclipse moon tassets"];

/** Every special, by lower-case item name. Energy is SPEC_ENERGY's. */
export const SPECIALS: Record<string, Special> = {
    "abyssal bludgeon": {
        seq: "specPenance",
        run: ({ weapon, player, target }) => {
            const multiplier = penanceMultiplier(player.stats.prayer ?? 99, player.currentStats.prayer ?? 99);
            return strike(weapon, player, target, { damage: (max) => Math.floor(max * multiplier), defence: "crush" }).done;
        },
    },
    "abyssal dagger": {
        seq: "specAbyssalPuncture",
        run: ({ weapon, player, target }) => {
            const how: Strike = { accuracy: 1.25, damage: (max) => Math.floor(max * 0.85), defence: "slash" };
            const first = strike(weapon, player, target, how);
            if (!first.done) return false;
            strike(weapon, player, target, { ...how, hit: first.landed ? "always" : "never" });
            return true;
        },
    },
    "abyssal tentacle": {
        run: ({ weapon, player, target }) => {
            const hit = strike(weapon, player, target, { accuracy: 1.25, defence: "slash" });
            if (hit.landed) bind(target, 8);
            return hit.done;
        },
    },
    "abyssal whip": { run: ({ weapon, player, target }) => strike(weapon, player, target, { accuracy: 1.25, defence: "slash" }).done },
    arclight: { seq: "specWeaken", run: weaken(2) },
    emberlight: { seq: "specWeaken", run: weaken(3) },
    "bandos godsword": {
        seq: "specWarstrike",
        run: ({ weapon, player, target }) => {
            const hit = strike(weapon, player, target, { accuracy: 2, damage: (max) => godswordMax(max, 1.1), defence: "slash" });
            if (!hit.done) return false;
            drain(target, isTekton(target) ? Math.max(hit.damage, TEKTON_WARSTRIKE_MIN) : hit.damage);
            return true;
        },
    },
    "bone dagger": {
        seq: "specBackstab",
        run: ({ weapon, player, target }) => {
            const unsuspecting = LAST_ATTACKER.get(target) !== player;
            const hit = strike(weapon, player, target, { hit: unsuspecting ? "always" : undefined, defence: "stab" });
            if (hit.done) drain(target, hit.damage, ["defence"]);
            return hit.done;
        },
    },
    "burning claws": {
        seq: "specBurningBarrage",
        run: ({ weapon, player, target }) => {
            let first = -1;
            let barrage = { hits: [0, 0, 0], burnChance: 0 };
            const opener = strike(weapon, player, target, {
                hit: (chance) => {
                    first = [0, 1, 2].find(() => Random.get() <= chance) ?? -1;
                    return 1;
                },
                roll: (max) => {
                    barrage = burningBarrage(max, first, () => Random.get());
                    return barrage.hits[0];
                },
            });
            if (!opener.done) return false;
            for (const i of [1, 2]) strike(weapon, player, target, { hit: "always", roll: () => barrage.hits[i] }, { setDelay: i === 2 ? 2 : 1 });
            for (const damage of barrage.hits) if (damage > 0 && Random.get() < barrage.burnChance) burn(player, target);
            return true;
        },
    },
    "dragon 2h sword": {
        run: ({ weapon, player, target }) => {
            const hit = strike(weapon, player, target, { defence: "slash" });
            if (hit.done) for (const mob of nearby(target, player, 1).slice(0, 13)) strike(weapon, player, mob, { defence: "slash" });
            return hit.done;
        },
    },
    "dragon crossbow": {
        run: ({ weapon, player, target }) => {
            const hit = strike(weapon, player, target, { damage: (max) => Math.floor(max * 1.2), bolts: "never" });
            if (hit.done) for (const mob of nearby(target, target, 1).slice(0, 8)) strike(weapon, player, mob, { damage: (max) => Math.floor(max * 0.8), bolts: "never" });
            return hit.done;
        },
    },
    "dragon dagger": {
        seq: "specPuncture",
        run: ({ weapon, player, target }) => {
            const how: Strike = { accuracy: 1.15, damage: (max) => Math.floor(max * 1.15), defence: "slash" };
            if (!strike(weapon, player, target, how).done) return false;
            strike(weapon, player, target, how);
            return true;
        },
    },
    "dragon mace": {
        seq: "specShatter",
        run: ({ weapon, player, target }) => strike(weapon, player, target, { accuracy: 1.25, damage: (max) => Math.floor(max * 1.5), defence: "crush" }).done,
    },
    "dragon warhammer": { seq: "specSmash", run: smash(0.3) },
    "elder maul": { seq: "specPulverize", run: smash(0.35, 1.25) },
    "eclipse atlatl": {
        run: ({ weapon, player, target }) => {
            const worn = [player.equipment.helmet, player.equipment.chest, player.equipment.legs].map((item) => String(item?.itemName ?? "").toLowerCase());
            if (!ECLIPSE_SET.every((name) => worn.includes(name))) {
                chat.push("You need to wear the full Eclipse moon set to use this special attack.");
                return false;
            }
            if (!inMelee(player, target)) {
                chat.push("You need to be next to your target to use this special attack.");
                return false;
            }
            const burns = burnsOn(target);
            const extra = Math.min(50, burns.reduce((sum, p) => sum + p.damage, 0));
            target.incomingProjectiles = target.incomingProjectiles.filter((p) => p.attackStyle !== BURN);
            return strike(weapon, player, target, {
                accuracy: 1.5,
                magicDefence: true,
                roll: (max) => Math.floor(extra / 2) + Math.floor(Random.get() * (max + extra - Math.floor(extra / 2) + 1)),
            }).done;
        },
    },
    "eye of ayak": {
        seq: "specSoulRend",
        speed: 5,
        run: ({ weapon, player, target }) => {
            const hit = strike(weapon, player, target, { accuracy: 2, damage: (max) => Math.floor(max * 1.3) });
            if (hit.damage > 0) target.bonuses.defence.magic = Math.max(0, target.bonuses.defence.magic - hit.damage);
            return hit.done;
        },
    },
    "heavy ballista": { seq: "specBallista", run: ballista },
    "light ballista": { seq: "specBallista", run: ballista },
    "keris partisan of the sun": {
        seq: "specKeris",
        instant: (player) => {
            if (!inToa()) {
                chat.push("This special attack can only be used within the Tombs of Amascut.");
                return false;
            }
            const level = player.stats.hitpoint;
            player.currentStats.prayer = Math.max(0, (player.currentStats.prayer ?? 0) - 50);
            player.currentStats.hitpoint = Math.max(player.currentStats.hitpoint, Math.floor(level * 1.2));
            PLAYER_POISON.get(player)?.cure(0);
            for (const stat of ["attack", "strength", "defence", "range", "magic"] as const) {
                player.currentStats[stat] = Math.max(player.currentStats[stat], player.stats[stat]);
            }
            return true;
        },
    },
    "magic shortbow": { seq: "specSnapshot", run: snapshot },
    "magic shortbow (i)": { seq: "specSnapshot", run: snapshot },
    "noxious halberd": {
        run: ({ weapon, player, target }) => {
            const poison = PLAYER_POISON.get(player);
            const minimum = poison?.strength ?? 0;
            poison?.cure(0);
            return strike(weapon, player, target, {
                roll: minimum > 0 ? (max) => Math.min(max, minimum) + Math.floor(Random.get() * (Math.max(0, max - minimum) + 1)) : undefined,
            }).done;
        },
    },
    "osmumten's fang": {
        run: ({ weapon, player, target }) => strike(weapon, player, target, { accuracy: 1.5, defence: "stab", roll: (max) => eviscerateDamage(max, Random.get()) }).done,
    },
    "purging staff": {
        run: ({ weapon, player, target }) => {
            if (!isDemon(target)) {
                chat.push("You can only use this special attack on demons.");
                return false;
            }
            const level = player.currentStats.magic;
            const spell = level >= 82 ? 30 : level >= 62 ? 23 : 16;
            const hit = strike(weapon, player, target, { maxHit: (from) => Math.floor(spell * from.bonuses.other.magicDamage) });
            if (hit.done && hit.damage >= hp(target) && hp(target) > 0) {
                refund(player, SPEC_ENERGY["purging staff"]);
                NEXT_DELAY.set(player, Math.max(1, weapon.attackSpeed - 3));
            }
            return hit.done;
        },
    },
    "rune thrownaxe": {
        seq: "specChainhit",
        run: ({ weapon, player, target }) => {
            const first = strike(weapon, player, target, { plainMax: true });
            if (!first.done) return false;
            let at = target;
            let landed = first.landed;
            const hit = new Set<Unit>([target]);
            for (let bounce = 0; landed && bounce < 5 && player.currentStats.specialAttack >= SPEC_ENERGY["rune thrownaxe"] * 2; bounce++) {
                const next = nearby(at, at, 3).find((mob) => !hit.has(mob));
                if (!next) break;
                player.currentStats.specialAttack -= SPEC_ENERGY["rune thrownaxe"];
                hit.add(next);
                landed = strike(weapon, player, next, { plainMax: true }).landed;
                at = next;
            }
            return true;
        },
    },
    "scorching bow": {
        run: ({ weapon, player, target }) => {
            if (!isDemon(target)) {
                chat.push("You can only use this special attack on demons.");
                return false;
            }
            const hit = strike(weapon, player, target, {});
            if (hit.done) {
                target.freeze(20);
                scheduleHits(player, target, 5, 1, 4, 1, BURN);
            }
            return hit.done;
        },
    },
    "ursine chainmace": {
        seq: "specBearDown",
        run: ({ weapon, player, target }) => {
            const hit = strike(weapon, player, target, { accuracy: 2, defence: "slash" });
            if (hit.landed) scheduleHits(player, target, BLEED_HITS, BLEED_DAMAGE, BLEED_EVERY, BLEED_EVERY);
            return hit.done;
        },
    },
    voidwaker: {
        seq: "specDisrupt",
        run: ({ weapon, player, target }) => strike(weapon, player, target, { hit: "always", style: "magic", roll: (max) => disruptDamage(max, Random.get()) }, { setDelay: 1 }).done,
    },
    "volatile nightmare staff": {
        seq: "specImmolate",
        run: ({ weapon, player, target }) =>
            strike(weapon, player, target, { accuracy: 1.5, maxHit: (from) => Math.floor(immolateBase(from.currentStats.magic) * from.bonuses.other.magicDamage) }).done,
    },
    "webweaver bow": {
        seq: "specSwarm",
        run: ({ weapon, player, target }) => {
            const how: Strike = { accuracy: 2, damage: swarmMax };
            if (!strike(weapon, player, target, how).done) return false;
            for (let i = 1; i < 4; i++) strike(weapon, player, target, how);
            return true;
        },
    },
    "zamorakian hasta": { run: shove },
    "zamorakian spear": { run: shove },
    "zaryte crossbow": { seq: "specEvoke", run: ({ weapon, player, target }) => strike(weapon, player, target, { accuracy: 2, bolts: "always" }).done },
};

for (const poisoned of ["(p)", "(p+)", "(p++)"]) {
    SPECIALS[`abyssal dagger ${poisoned}`] = SPECIALS["abyssal dagger"];
    SPECIALS[`bone dagger ${poisoned}`] = SPECIALS["bone dagger"];
    SPECIALS[`dragon dagger${poisoned}`] = SPECIALS["dragon dagger"];
}

function weaken(strength: number) {
    return ({ weapon, player, target }: SpecContext) => {
        const hit = strike(weapon, player, target, { defence: "stab" });
        if (hit.damage > 0) {
            const times = isDemon(target) ? strength : 1;
            for (const stat of ["attack", "strength"] as const) target.currentStats[stat] = Math.max(0, target.currentStats[stat] - weakened(target.stats[stat], times));
            setDefence(target, target.currentStats.defence - weakened(target.stats.defence, times));
        }
        return hit.done;
    };
}

function ballista({ weapon, player, target }: SpecContext) {
    return strike(weapon, player, target, { accuracy: 1.25, damage: (max) => Math.floor(max * 1.25) }).done;
}

function snapshot({ weapon, player, target }: SpecContext) {
    const how: Strike = { accuracy: SNAPSHOT_ACCURACY, plainMax: true };
    if (!strike(weapon, player, target, how).done) return false;
    strike(weapon, player, target, how);
    return true;
}

function shove({ weapon, player, target }: SpecContext) {
    if (target.size > 1) {
        chat.push("That creature is too large to knock back!");
        return false;
    }
    const hit = strike(weapon, player, target, { hit: "never" });
    if (hit.done) target.stunned = Math.max(target.stunned, 5);
    return hit.done;
}

function inMelee(player: Unit, target: Unit) {
    const dx = Math.max(0, target.location.x - player.location.x, player.location.x - (target.location.x + target.size - 1));
    const dy = Math.max(0, target.location.y - player.location.y, player.location.y - (target.location.y + target.size - 1));
    return Math.max(dx, dy) <= 1;
}

function refund(player: Player, energy: number) {
    player.currentStats.specialAttack = Math.min(100, player.currentStats.specialAttack + energy);
}

/** Attack delay the next didAttack() sets instead of the weapon's speed. */
const NEXT_DELAY = new WeakMap<Player, number>();

const ARMED = new WeakSet<Weapon>();

/** Gives [weapon] its special, unless the engine already gave it one of its own. */
export function armSpecial(weapon: Weapon | null | undefined): void {
    if (!weapon || ARMED.has(weapon)) return;
    ARMED.add(weapon);
    const name = nameOf(weapon);
    const special = SPECIALS[name];
    const ownSpecial = weapon.hasSpecialAttack() && weapon.specialAttack !== Weapon.prototype.specialAttack;
    if (!special || ownSpecial) return;
    const energy = SPEC_ENERGY[name] ?? 50;
    bendRolls(weapon);
    Object.defineProperties(weapon, {
        hasSpecialAttack: { value: () => true, configurable: true, writable: true },
        specialAttackDrain: { value: () => energy, configurable: true, writable: true },
        specialAttackAnimationId: { get: () => (special.seq ? gv(GEAR_SEQS[special.seq]) : weapon.attackAnimationId), configurable: true },
        specialAttack: {
            value: (from: Unit, to: Unit) => {
                if (!special.run || !(from instanceof Player)) return false;
                const done = special.run({ weapon, player: from, target: to });
                if (done && special.speed) NEXT_DELAY.set(from, special.speed);
                return done;
            },
            configurable: true,
            writable: true,
        },
    });
    SPECIAL_OF.set(weapon, special);
}

const SPECIAL_OF = new WeakMap<Weapon, Special>();

/** Fires an instant special (no target needed) the moment the bar is clicked. */
function fireInstant(player: Player) {
    const weapon = player.equipment.weapon;
    const special = weapon ? SPECIAL_OF.get(weapon) : undefined;
    if (!player.useSpecialAttack || !weapon || !special?.instant) return;
    player.useSpecialAttack = false;
    const energy = weapon.specialAttackDrain() / player.specialAttackCostDivisor;
    if (player.currentStats.specialAttack < energy) {
        chat.push(NOT_ENOUGH);
        return;
    }
    if (!special.instant(player, weapon)) return;
    player.currentStats.specialAttack -= energy;
    player.regenTimer.specUsed();
    if (special.seq) player.playAnimation(gv(GEAR_SEQS[special.seq]), false);
    showSpecial(player, weapon, null);
}

const NOT_ENOUGH = "You do not have enough special attack energy left.";

function specSpotsOf(weapon: Weapon, player: Player): SpecSpot | undefined {
    const name = nameOf(weapon);
    return name === "purging staff" ? purgeSpots(player.currentStats.magic) : SPEC_SPOTS[name];
}

/** The projectile [weapon]'s special flies instead of its usual one, if it has its own. */
export function specProjectile(weapon: Weapon): Gameval | undefined {
    return SPEC_SPOTS[nameOf(weapon)]?.projectile;
}

/** Client cycles in one tick at the current game speed (slow motion stretches them). */
const cyclesPerTick = () => Math.max(1, Math.round(Settings.tickMs / 20));

/** Plays [weapon]'s special attack graphics: on [player] as it starts, on [target] as the hit lands. */
function showSpecial(player: Player, weapon: Weapon, target: Unit | null) {
    const spots = specSpotsOf(weapon, player);
    if (!spots) return;
    if (spots.player) player.addSpotAnim({ id: gv(spots.player), channel: "special", height: (spots.playerHeight ?? 0) / 128 });
    if (!spots.target || !target) return;
    const flight = inMelee(player, target) && weapon.attackRange <= 2 ? 0 : weapon.calculateHitDelay(gap(player, target));
    target.addSpotAnim({ id: gv(spots.target), channel: "special-hit", height: (spots.targetHeight ?? 0) / 128, delay: flight * cyclesPerTick() });
}

/** Tiles between [from] and the nearest tile of [to], as a flight counts them. */
function gap(from: Unit, to: Unit) {
    const [tx, ty] = to.getClosestTileTo(from.location.x, from.location.y);
    return Math.max(Math.abs(tx - from.location.x), Math.abs(ty - from.location.y));
}

function installSpecials() {
    const attack = Player.prototype.attack;
    Player.prototype.attack = function (this: Player) {
        armSpecial(this.equipment.weapon);
        const weapon = this.equipment.weapon;
        if (this.useSpecialAttack && weapon?.hasSpecialAttack() && !this.manualSpellCastSelection) {
            const energy = weapon.specialAttackDrain() / this.specialAttackCostDivisor;
            if (this.currentStats.specialAttack < energy) {
                chat.push(NOT_ENOUGH);
                this.useSpecialAttack = false;
            }
        }
        const target = this.aggro as Unit | null;
        const special = !!weapon && this.useSpecialAttack && weapon.hasSpecialAttack() && !this.manualSpellCastSelection;
        const done = attack.call(this);
        if (done && target) LAST_ATTACKER.set(target, this);
        if (done && special && weapon) showSpecial(this, weapon, target);
        return done;
    };

    const didAttack = Player.prototype.didAttack;
    Player.prototype.didAttack = function (this: Player) {
        didAttack.call(this);
        const delay = NEXT_DELAY.get(this);
        if (delay !== undefined) {
            this.attackDelay = delay;
            NEXT_DELAY.delete(this);
        }
    };

    const attackStep = Player.prototype.attackStep;
    Player.prototype.attackStep = function (this: Player) {
        armSpecial(this.equipment.weapon);
        fireInstant(this);
        attackStep.call(this);
    };

    const equipmentChanged = Player.prototype.equipmentChanged;
    Player.prototype.equipmentChanged = function (this: Player) {
        equipmentChanged.call(this);
        armSpecial(this.equipment.weapon);
    };

    /** Swapping gear keeps the player on their target, as in game (spec switches rely on it). */
    for (const Kind of [Equipment, Weapon, Offhand]) {
        const click = Kind.prototype.inventoryLeftClick;
        Kind.prototype.inventoryLeftClick = function (this: Equipment, player: Player) {
            const target = player.aggro as Unit | null;
            click.call(this, player);
            if (target && !player.aggro && !target.isDying() && hp(target) > 0 && player.region?.mobs.includes(target as Mob)) player.setAggro(target);
        };
    }

    PlayerRegenTimer.prototype.specRegen = function (this: PlayerRegenTimer) {
        const ring = this.player.equipment.ring?.itemName as string | undefined;
        const step = regenStep(this.spec, ring === "Lightbearer");
        this.spec = step.left;
        if (step.regen) this.player.currentStats.specialAttack = Math.min(100, this.player.currentStats.specialAttack + 10);
    };
}

installSpecials();
