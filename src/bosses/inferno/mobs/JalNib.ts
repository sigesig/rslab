"use strict";

import { CacheRenderModel, CacheRenderReferences } from "osrs-sdk";
import { INFERNO_ASSETS } from "../assets";
import { infernoSound } from "../audio";
import { Assets, MeleeWeapon, Unit, AttackBonuses, ProjectileOptions, Random, Projectile, Location, Mob, Region, UnitOptions, Sound, UnitBonuses, Collision, AttackIndicators, Pathing, GLTFModel, EntityNames, LocationUtils } from "osrs-sdk";

class NibblerWeapon extends MeleeWeapon {
  attack(from: Unit, to: Unit, bonuses: AttackBonuses, options: ProjectileOptions = {}): boolean {
    const damage = Math.floor(Random.get() * 5);
    this.damage = damage;
    to.addProjectile(new Projectile(this, this.damage, from, to, "crush", {
      ...this.projectileOptions,
      ...options
    }));
    return true;
  }
}

export class JalNib extends Mob {
  constructor(region: Region, location: Location, options: UnitOptions) {
    super(region, location, options);
    this.autoRetaliate = false;
  }

  mobName() {
    return EntityNames.JAL_NIB;
  }

  get combatLevel() {
    return 32;
  }

  setStats() {
    this.stunned = 1;
    this.autoRetaliate = false;
    this.weapons = {
      crush: new NibblerWeapon({
        sound: infernoSound("blob")
      }),
    };

    // non boosted numbers
    this.stats = {
      attack: 1,
      strength: 1,
      defence: 15,
      range: 1,
      magic: 15,
      hitpoint: 10,
    };

    // with boosts
    this.currentStats = JSON.parse(JSON.stringify(this.stats));
  }

  get bonuses(): UnitBonuses {
    return {
      attack: {
        stab: 0,
        slash: 0,
        crush: 0,
        magic: 0,
        range: 0,
      },
      defence: {
        stab: -20,
        slash: -20,
        crush: -20,
        magic: -20,
        range: -20,
      },
      other: {
        meleeStrength: 0,
        rangedStrength: 0,
        magicDamage: 0,
        prayer: 0,
      },
    };
  }

  get consumesSpace(): boolean {
    return false;
  }

  get attackSpeed() {
    return 4;
  }

  get attackRange() {
    return 1;
  }

  get size() {
    return 1;
  }

  attackStyleForNewAttack() {
    return "crush";
  }

  attackAnimation(tickPercent: number, context) {
    context.translate(Math.sin(tickPercent * Math.PI * 4) * 2, Math.sin(tickPercent * Math.PI * -2));
  }

  private walked = false;

  override movementStep() {
    const { x, y } = this.location;
    super.movementStep();
    this.walked = this.location.x !== x || this.location.y !== y;
  }

  /** A fallen pillar kills the nibblers biting it; the others turn on the player. */
  private leaveFallenPillar(pillar: Unit) {
    const near = LocationUtils.closestPointTo(this.location.x, this.location.y, pillar);
    if (Pathing.dist(this.location.x, this.location.y, near.x, near.y) < 2) this.dead();
    else this.setAggro(this.region.players[0]);
  }

  attackIfPossible() {
    this.attackStyle = this.attackStyleForNewAttack();

    const aggro = this.aggro;
    if (!aggro) return;
    if (this.dying === -1 && aggro.dying > -1) {
      this.leaveFallenPillar(aggro);
      return;
    }
    if (this.canAttack() === false) {
      return;
    }
    const isUnderAggro = Collision.collisionMath(
      this.location.x,
      this.location.y,
      this.size,
      aggro.location.x,
      aggro.location.y,
      1,
    );
    this.attackFeedback = AttackIndicators.NONE;

    const aggroPoint = LocationUtils.closestPointTo(this.location.x, this.location.y, aggro);
    if (
      !this.walked &&
      !isUnderAggro &&
      Pathing.dist(this.location.x, this.location.y, aggroPoint.x, aggroPoint.y) <= this.attackRange &&
      this.attackDelay <= 0
    ) {
      this.attack() && this.didAttack();
    }
  }

  hitSound() {
    return infernoSound("blobHit");
  }

  create3dModel() {
    return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(INFERNO_ASSETS.npcs.jalNib.id));
  }

  override get attackAnimationId() {
    return 2;
  }

  override get deathAnimationId() {
    return 4;
  }
}
