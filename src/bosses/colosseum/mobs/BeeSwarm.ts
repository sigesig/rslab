import { CacheRenderModel, CacheRenderReferences, Collision, MeleeWeapon, Mob, Projectile, Random, Trainer, UnitBonuses } from "osrs-sdk";
import { COLOSSEUM_ASSETS } from "../assets";
import { ColosseumPlayer, NO_DRAIN } from "../ColosseumPlayer";

/**
 * Every 12 ticks it picks a spot up to 6 tiles from the player and crawls there, a tile every other tick for at most
 * six steps (Scim.GG's recordings, MIT: sol-heredit-facts-spec.md, Bees).
 */
export const BEE_WINDOW_TICKS = 12;
export const BEE_CRAWL_TICKS = 2;
export const BEE_MAX_STEPS = 6;
export const BEE_ROAM = 6;
/** A tick while it is on the player; antipoison halves it. */
export const BEE_MIN_HIT = 10;
export const BEE_MAX_HIT = 20;
/** From its body leaving to the next swarm. */
export const BEE_RESPAWN_TICKS = 55;
/** Where swarms have been seen to land (south-west tiles). */
export const BEE_SPAWNS = [
    { x: 20, y: 30 },
    { x: 28, y: 28 },
    { x: 25, y: 21 },
    { x: 31, y: 26 },
    { x: 32, y: 28 },
    { x: 32, y: 24 },
    { x: 28, y: 22 },
    { x: 31, y: 28 },
    { x: 30, y: 22 },
] as const;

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
    private lived = 0;
    private destination: { x: number; y: number } | null = null;
    private stoodOn: { x: number; y: number } = { x: 0, y: 0 };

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

    /** Its npc never turns (cache rotation speed 0). */
    override get turnRate() {
        return 0;
    }

    override get attackRange() {
        return 0;
    }

    override get attackSpeed() {
        return 1;
    }

    /** It stings whoever was on its tiles as the tick began. */
    private overPlayer() {
        const player = this.aggro;
        return !!player && Collision.collisionMath(this.stoodOn.x, this.stoodOn.y, this.size, player.location.x, player.location.y, 1);
    }

    override canMove() {
        const phase = (this.lived - 1) % BEE_WINDOW_TICKS;
        const crawls = phase % BEE_CRAWL_TICKS === 0 && phase < BEE_MAX_STEPS * BEE_CRAWL_TICKS;
        const { destination } = this;
        return this.currentStats.hitpoint > 0 && !this.isDying() && crawls && !!destination && (destination.x !== this.location.x || destination.y !== this.location.y);
    }

    private pickDestination() {
        const player = this.aggro;
        if (!player) return null;
        const roll = () => Math.floor(Random.get() * (2 * BEE_ROAM + 1)) - BEE_ROAM;
        for (let tries = 0; tries < 50; tries++) {
            const at = { x: player.location.x + roll(), y: player.location.y + roll() };
            if (this.region.isMapBlocked(at.x, at.y, this.size) || Collision.collidesWithAnyEntities(this.region, at.x, at.y, this.size)) continue;
            return at;
        }
        return null;
    }

    override getNextMovementStep() {
        const { destination } = this;
        if (!destination) return { dx: this.location.x, dy: this.location.y };
        return { dx: this.location.x + Math.sign(destination.x - this.location.x), dy: this.location.y + Math.sign(destination.y - this.location.y) };
    }

    override movementStep() {
        this.stoodOn = { ...this.location };
        if (this.lived++ % BEE_WINDOW_TICKS === 0) this.destination = this.pickDestination();
        super.movementStep();
    }

    override attackIfPossible() {
        const player = Trainer.player;
        if (!this.overPlayer() || !player || player.dying >= 0 || this.isDying()) return;
        const poison = player instanceof ColosseumPlayer ? player.poison : null;
        let damage = BEE_MIN_HIT + Math.floor(Random.get() * (BEE_MAX_HIT - BEE_MIN_HIT + 1));
        if (poison && poison.immune > 0) damage = Math.floor(damage / 2);
        const sting = new Projectile(null, damage, this, player, "poison", { setDelay: 0 });
        NO_DRAIN.add(sting);
        player.addProjectile(sting);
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
        return 4;
    }

    override create3dModel() {
        return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(BeeSwarm.NPC_ID));
    }
}
