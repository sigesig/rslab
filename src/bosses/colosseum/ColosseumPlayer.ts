import { Mob, Player, Projectile, Random, Weapon } from "osrs-sdk";
import type { IncomingAttackRoll, IncomingAttackRollModifiers, Location, Region } from "osrs-sdk";
import { Poison } from "../../core/poison";
import { PLAYER_POISON } from "../../cox/sdk/FxBridge";
import { ModifierLevels, level, myopiaRange, relentless } from "./modifiers";

/** What the player tells the run when they get hurt: [damage] from one hit worth [doomStacks] stacks. */
export interface PlayerHooks {
    levels(): ModifierLevels;
    hurt(damage: number, doomStacks: number, fromEnemy: boolean): void;
}

/** Hits worth two Doom stacks (the javelin colossus's sky javelin). */
export const DOUBLE_DOOM = new WeakSet<Projectile>();
/** Hits of the modifiers themselves (explosions, bees): Blasphemy takes no prayer for them. */
export const NO_DRAIN = new WeakSet<Projectile>();

/**
 * The player in the Colosseum: Myopia shortens their reach, Relentless (with [installRelentless]) gets
 * enemy hits through, and every landed hit is reported for Doom and Blasphemy. Poison and venom
 * (Bees!, Mantimayhem) tick here so the shared supply items can cure them.
 */
export class ColosseumPlayer extends Player {
    hooks: PlayerHooks | null = null;
    readonly poison = new Poison();

    constructor(region: Region, location: Location) {
        super(region, location);
        PLAYER_POISON.set(this, this.poison);
    }

    levels(): ModifierLevels {
        return this.hooks?.levels() ?? {};
    }

    override get attackRange() {
        const range = super.attackRange;
        return this.manualSpellCastSelection ? range : myopiaRange(range, level(this.levels(), "myopia"));
    }

    override incomingAttackRollModifiers(attack: IncomingAttackRoll): IncomingAttackRollModifiers {
        const modifiers = super.incomingAttackRollModifiers(attack);
        if (attack.attacker instanceof Mob && relentless(level(this.levels(), "relentless")).alwaysHits) return { ...modifiers, guaranteedHit: true };
        return modifiers;
    }

    override processIncomingAttacks() {
        const landing = this.incomingProjectiles.filter((projectile) => projectile.remainingDelay <= 1 && !projectile.shouldDestroy());
        super.processIncomingAttacks();
        for (const projectile of landing) {
            if (projectile.damage <= 0) continue;
            const fromEnemy = projectile.from instanceof Mob && !NO_DRAIN.has(projectile);
            this.hooks?.hurt(projectile.damage, DOUBLE_DOOM.has(projectile) ? 2 : 1, fromEnemy);
        }
    }

    override pretick() {
        super.pretick();
        if (this.dying >= 0) return;
        const damage = this.poison.tick();
        if (damage > 0) this.addProjectile(new Projectile(null, damage, this, this, this.poison.venom ? "venom" : "poison", { setDelay: 0 }));
    }
}

let relentlessInstalled = false;

/**
 * Relentless works on the enemy's side of the roll: their accuracy sees only part of the player's Defence
 * level and their max hit goes up. Patched once on the engine's Weapon, for hits on a [ColosseumPlayer] only.
 */
export function installRelentless() {
    if (relentlessInstalled) return;
    relentlessInstalled = true;
    const hitChance = Weapon.prototype._hitChance;
    Weapon.prototype._hitChance = function (this: Weapon, from, to, bonuses) {
        if (to instanceof ColosseumPlayer && from instanceof Mob) {
            const { defenceIgnored } = relentless(level(to.levels(), "relentless"));
            if (defenceIgnored > 0) {
                const defence = to.currentStats.defence;
                to.currentStats.defence = Math.floor(defence * (1 - defenceIgnored));
                try {
                    return hitChance.call(this, from, to, bonuses);
                } finally {
                    to.currentStats.defence = defence;
                }
            }
        }
        return hitChance.call(this, from, to, bonuses);
    };
    const hitDamage = Weapon.prototype._calculateHitDamage;
    Weapon.prototype._calculateHitDamage = function (this: Weapon, from, to, bonuses) {
        if (to instanceof ColosseumPlayer && from instanceof Mob) {
            const { maxHitBonus } = relentless(level(to.levels(), "relentless"));
            if (maxHitBonus > 0) {
                this.lastHitHit = true;
                const max = this._maxHit(from, to, bonuses) + maxHitBonus;
                if (to.incomingAttackRollModifiers({ attacker: from, weapon: this, bonuses }).maxDamage) return max;
                return Math.floor(Random.get() * (max + 1));
            }
        }
        return hitDamage.call(this, from, to, bonuses);
    };
}
