import { CacheRenderModel, CacheRenderReferences, DelayedAction, MeleeWeapon, Mob, Projectile, UnitBonuses } from "osrs-sdk";
import { npcShotOptions } from "../../../boss-kit/npcShot";
import { COLOSSEUM_ASSETS } from "../assets";
import { TOTEM_SHOT } from "../shots";
import { SolHeredit } from "./SolHeredit";

/** Ticks from its arrival to its first snake, between snakes, and a snake's flight (Scim.GG's recordings). */
export const TOTEM_FIRST_HEAL = 7;
export const TOTEM_HEAL_TICKS = 6;
/** A totem destroyed before its snake lands heals nothing. */
export const TOTEM_FLIGHT_TICKS = TOTEM_SHOT.hitTicks;
export const TOTEM_HEAL_SHARE = 0.3;
/** Sol gets a flat amount (Fortis Colosseum/Strategies). */
export const TOTEM_SOL_HEAL = 75;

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

    override get consumesSpace() {
        return false;
    }

    override canMove() {
        return false;
    }

    override attackIfPossible() {
        const target = this.target;
        if (!target || this.isDying() || target.dying >= 0 || target.currentStats.hitpoint <= 0) return;
        if (--this.healIn > 0) return;
        if (target.currentStats.hitpoint >= target.stats.hitpoint) return;
        this.healIn = TOTEM_HEAL_TICKS;
        this.playAnimation(TotemAnimations.Attack);
        const heal = target instanceof SolHeredit ? TOTEM_SOL_HEAL : Math.floor(target.stats.hitpoint * TOTEM_HEAL_SHARE);
        const flight = npcShotOptions(TOTEM_SHOT, this, target);
        target.addProjectile(
            new Projectile(null, -heal, this, target, "heal", {
                ...flight,
                cancelOnDeath: true,
                visuals: { ...flight.visuals, spotAnim: { id: COLOSSEUM_ASSETS.spotAnims.totemProjectile.id } },
            }),
        );
        DelayedAction.registerDelayedNpcAction(
            new DelayedAction(() => {
                if (this.dying < 0 && target.dying < 0) target.addSpotAnim({ id: COLOSSEUM_ASSETS.spotAnims.totemImpact.id, channel: "heal" });
            }, TOTEM_FLIGHT_TICKS),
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
