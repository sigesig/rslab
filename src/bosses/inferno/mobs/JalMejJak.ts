"use strict";

import { CacheRenderModel, CacheRenderReferences } from "osrs-sdk";
import { INFERNO_ASSETS } from "../assets";
import { Assets, ProjectileOptions, Weapon, Unit, AttackBonuses, Random, ArcProjectileMotionInterpolator, Projectile, DelayedAction, Mob, SoundCache, UnitBonuses, UnitTypes, Model, GLTFModel, EntityNames } from "osrs-sdk";

import { infernoSound } from "../audio";
import { InfernoHealerSpark } from "../InfernoHealerSpark";
import { sparkTiles } from "../sparks";

const Spark = { id: INFERNO_ASSETS.spotAnims.healerSpark.id };

const HEAL_PROJECTILE_SETTINGS: ProjectileOptions = {
  setDelay: 4,
  visuals: { spotAnim: Spark },
}
class HealWeapon extends Weapon {
  calculateHitDelay(distance: number) {
    return 4;
  }

  attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions): boolean {
    this.damage = -(15 + Math.floor(Random.get() * 10));
    SoundCache.play(infernoSound("fireBlast", 0.05));
    this.registerProjectile(from, to, bonuses, HEAL_PROJECTILE_SETTINGS);
    return true;
  }
}

class InfernoSparkWeapon extends Weapon {
  // dummy weapon for the projectile (that this needs to exist means we need to fix the Projectile api)
}

/** The splats are placed [SPLAT_DELAY] ticks after the throw and show and burn the tick after, as the sparks land. */
const SPLAT_DELAY = 2;
const AOE_PROJECTILE_SETTINGS: ProjectileOptions = {
  setDelay: SPLAT_DELAY + 1,
  visuals: { spotAnim: Spark, motionInterpolator: new ArcProjectileMotionInterpolator(3), visualDelayTicks: 0 },
}

class AoeWeapon extends Weapon {
  calculateHitDelay(distance: number) {
    return 1;
  }

  attack(from: Unit, to: Unit): boolean {
    const playerLocation = from.aggro!.location;

    const [spark1Location, spark2Location, spark3Location] = sparkTiles(from.location, playerLocation, () => Random.get())
      .map((tile) => ({ ...tile, z: 0 }));
    SoundCache.play(infernoSound("fireBlast", 0.05));
    from.region.addProjectile(new Projectile(new InfernoSparkWeapon(), 0, from, spark1Location, "magic", AOE_PROJECTILE_SETTINGS))
    from.region.addProjectile(new Projectile(new InfernoSparkWeapon(), 0, from, spark2Location, "magic", AOE_PROJECTILE_SETTINGS))
    from.region.addProjectile(new Projectile(new InfernoSparkWeapon(), 0, from, spark3Location, "magic", AOE_PROJECTILE_SETTINGS))

    DelayedAction.registerDelayedAction(
      new DelayedAction(() => {
        const spark1 = new InfernoHealerSpark(from.region, spark1Location, from, to);
        from.region.addEntity(spark1);
        const spark2 = new InfernoHealerSpark(from.region, spark2Location, from, to);
        from.region.addEntity(spark2);
        const spark3 = new InfernoHealerSpark(from.region, spark3Location, from, to);
        from.region.addEntity(spark3);
      }, SPLAT_DELAY),
        );
    return true;
  }

  get isAreaAttack() {
    return true;
  }
}

const SPAWN_DELAY = 1;
export class JalMejJak extends Mob {
  private lastAggro: Unit | null = null;

  mobName() {
    return EntityNames.JAL_MEJ_JAK;
  }

  get combatLevel() {
    return 250;
  }

  setHasLOS() {
    this.hasLOS = true;
  }

  setStats() {
    this.stunned = SPAWN_DELAY;
    this.weapons = {
      heal: new HealWeapon(),
      aoe: new AoeWeapon(),
    };

    // non boosted numbers
    this.stats = {
      attack: 1,
      strength: 1,
      defence: 100,
      range: 1,
      magic: 1,
      hitpoint: 75,
    };

    // with boosts
    this.currentStats = JSON.parse(JSON.stringify(this.stats));
  }

  override addedToWorld() {
    this.playAnimation(3);
  }

  get bonuses(): UnitBonuses {
    return {
      attack: {
        stab: 0,
        slash: 0,
        crush: 0,
        magic: 0,
        range: 40,
      },
      defence: {
        stab: 0,
        slash: 0,
        crush: 0,
        magic: 0,
        range: 0,
      },
      other: {
        meleeStrength: 0,
        rangedStrength: 0,
        magicDamage: 1.0,
        prayer: 0,
      },
    };
  }

  get attackSpeed() {
    return 3;
  }

  get attackRange() {
    return 0;
  }

  get size() {
    return 1;
  }

  shouldChangeAggro(projectile: Projectile) {
    return this.aggro != projectile.from && this.autoRetaliate;
  }

  attackStyleForNewAttack() {
    return this.aggro?.type === UnitTypes.PLAYER ? "aoe" : "heal";
  }

  canMove() {
    return false;
  }

  hitSound() {
    return infernoSound("healerHit");
  }

  create3dModel(): Model {
    return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(INFERNO_ASSETS.npcs.jalMejJak.id));
  }

  get outlineRenderOrder() {
    // to allow it to draw in front of the shield
    return 999;
  }

  get idlePoseId() {
    return 0;
  }

  get attackAnimationId() {
    return 2;
  }

  get deathAnimationId() {
    return 5;
  }
  
  override attackStep() {
    super.attackStep();
    if (this.lastAggro && this.lastAggro != this.aggro) {
      this.nulledTicks = 2;
      // Its first sparks come the tick after the hit that turned it, whatever its healing was at.
      this.attackDelay = 1;
    }
    this.lastAggro = this.aggro ?? null;
  }
}
