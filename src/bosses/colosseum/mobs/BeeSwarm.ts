import { CacheRenderModel, CacheRenderReferences, Collision, MeleeWeapon, Mob, Projectile, Random, Trainer, UnitBonuses } from "osrs-sdk";
import { COLOSSEUM_ASSETS } from "../assets";
import { ColosseumPlayer } from "../ColosseumPlayer";

/** Seconds of 0.6: it takes a step every 12 ticks (Fortis Colosseum/Modifiers). */
export const BEE_STEP_TICKS = 12;
/** 15-20 a tick while it is on the player (Bee Swarm page), halved by antipoison. */
export const BEE_MIN_HIT = 15;
export const BEE_MAX_HIT = 20;
/** 30 seconds after it dies. */
export const BEE_RESPAWN_TICKS = 50;

export enum BeeAnimations {
    Idle = 0,
    Walk = 1,
    Attack = 2,
    Spawn = 3,
    Despawn = 4,
}

/** Bees! A 2x2 swarm with 1 hitpoint that drifts onto the player and stings every tick it sits on them. */
export class BeeSwarm extends Mob {
    static readonly NPC_ID = COLOSSEUM_ASSETS.npcs.beeSwarm.id;
    private stepIn = BEE_STEP_TICKS;

    override mobName() {
        return "Bee Swarm";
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

    override get size() {
        return 2;
    }

    override get consumesSpace() {
        return false;
    }

    override get attackRange() {
        return 0;
    }

    override get attackSpeed() {
        return 1;
    }

    private overPlayer() {
        const player = this.aggro;
        return !!player && Collision.collisionMath(this.location.x, this.location.y, this.size, player.location.x, player.location.y, 1);
    }

    override canMove() {
        return this.currentStats.hitpoint > 0 && !this.isDying() && this.stepIn <= 0 && !this.overPlayer();
    }

    override movementStep() {
        this.stepIn--;
        const before = { ...this.location };
        super.movementStep();
        if (before.x !== this.location.x || before.y !== this.location.y || this.stepIn <= 0) this.stepIn = BEE_STEP_TICKS;
    }

    override attackIfPossible() {
        const player = Trainer.player;
        if (!this.overPlayer() || !player || player.dying >= 0 || this.isDying()) return;
        const poison = player instanceof ColosseumPlayer ? player.poison : null;
        let damage = BEE_MIN_HIT + Math.floor(Random.get() * (BEE_MAX_HIT - BEE_MIN_HIT + 1));
        if (poison && poison.immune > 0) damage = Math.floor(damage / 2);
        player.addProjectile(new Projectile(null, damage, this, player, "poison", { setDelay: 0 }));
        poison?.apply(1);
        if (this.attackDelay <= 0) {
            this.playAnimation(BeeAnimations.Attack);
            this.attackDelay = 4;
        }
    }

    override get idlePoseId() {
        return BeeAnimations.Idle;
    }

    override get walkingPoseId() {
        return BeeAnimations.Walk;
    }

    override get deathAnimationId() {
        return BeeAnimations.Despawn;
    }

    override get deathAnimationLength() {
        return 2;
    }

    override create3dModel() {
        return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(BeeSwarm.NPC_ID));
    }
}
