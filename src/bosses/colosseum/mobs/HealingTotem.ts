import { CacheRenderModel, CacheRenderReferences, MeleeWeapon, Mob, Projectile, UnitBonuses } from "osrs-sdk";
import { COLOSSEUM_ASSETS } from "../assets";

/** It first heals about 5 ticks after appearing (Fortis Colosseum/Strategies#Modifiers). */
export const TOTEM_FIRST_HEAL = 5;
/** "Every few ticks": our guess. */
export const TOTEM_HEAL_TICKS = 5;
/** Ticks the snake takes to reach its target; a totem destroyed before then heals nothing. */
export const TOTEM_FLIGHT_TICKS = 2;
export const TOTEM_HEAL_SHARE = 0.3;

export enum TotemAnimations {
    Idle = 0,
    Walk = 1,
    Attack = 2,
}

/** Totemic: a 1-hitpoint totem that heals [target] 30% of its hitpoints at a time until it is full. */
export class HealingTotem extends Mob {
    static readonly NPC_ID = COLOSSEUM_ASSETS.npcs.healingTotem.id;
    target: Mob | null = null;
    private healIn = TOTEM_FIRST_HEAL;

    override mobName() {
        return "Healing totem";
    }

    override get combatLevel() {
        return 0;
    }

    override setStats() {
        this.weapons = { crush: new MeleeWeapon() };
        this.stats = { attack: 1, strength: 1, defence: 1, range: 1, magic: 1, hitpoint: 1 };
        this.currentStats = JSON.parse(JSON.stringify(this.stats));
        this.autoRetaliate = false;
    }

    override get bonuses(): UnitBonuses {
        return {
            attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
            defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
            other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 0, prayer: 0 },
        };
    }

    override canMove() {
        return false;
    }

    override attackIfPossible() {
        const target = this.target;
        if (!target || this.isDying() || target.dying >= 0 || target.currentStats.hitpoint <= 0) return;
        if (--this.healIn > 0) return;
        this.healIn = TOTEM_HEAL_TICKS;
        if (target.currentStats.hitpoint >= target.stats.hitpoint) return;
        this.playAnimation(TotemAnimations.Attack);
        const heal = Math.floor(target.stats.hitpoint * TOTEM_HEAL_SHARE);
        target.addProjectile(
            new Projectile(null, -heal, this, target, "heal", {
                setDelay: TOTEM_FLIGHT_TICKS,
                cancelOnDeath: true,
                visuals: { spotAnim: { id: COLOSSEUM_ASSETS.spotAnims.totemProjectile.id } },
            }),
        );
    }

    override get idlePoseId() {
        return TotemAnimations.Idle;
    }

    override get walkingPoseId() {
        return TotemAnimations.Idle;
    }

    override create3dModel() {
        return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(HealingTotem.NPC_ID));
    }
}
