import { CacheRenderModel, CacheRenderReferences } from "osrs-sdk";
import { INFERNO_ASSETS } from "../assets";
import { infernoSound } from "../audio";
"use strict";

import { Weapon, Unit, AttackBonuses, ProjectileOptions, Random, Mob, Location, Region, UnitOptions, Projectile, MeleeWeapon, UnitBonuses, UnitTypes, EntityNames } from "osrs-sdk";

/** Wiki says 15-24, but the damage recorded Jads take before dying fits 10 a heal (Scim.GG, inferno-facts-spec.md). */
const HEAL = 10;

class HealWeapon extends Weapon {
  calculateHitDelay(distance: number) {
    return 1;
  }
  static isMeleeAttackStyle(style: string) {
    return true;
  }

  attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions): boolean {
    this.damage = -HEAL;
    this.registerProjectile(from, to, bonuses, options);
    return true;
  }
}

export class YtHurKot extends Mob {
  myJad: Unit;

  constructor(region: Region, location: Location, options: UnitOptions, firstAct = 1) {
    super(region, location, options);
    this.stunned = firstAct;
    this.myJad = this.aggro as Unit;
  }
  mobName() {
    return EntityNames.YT_HUR_KOT;
  }

  shouldChangeAggro(projectile: Projectile) {
    return this.aggro != projectile.from && this.autoRetaliate;
  }

  get combatLevel() {
    return 141;
  }

  setStats() {
    this.stunned = 1;

    this.weapons = {
      heal: new HealWeapon(),
      crush: new MeleeWeapon({ sound: infernoSound("meleer") }),
    };

    // non boosted numbers
    this.stats = {
      attack: 165,
      strength: 125,
      defence: 100,
      range: 150,
      magic: 150,
      hitpoint: 90,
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
        magic: 100,
        range: 80,
      },
      defence: {
        stab: 0,
        slash: 0,
        crush: 0,
        magic: 130,
        range: 130,
      },
      other: {
        meleeStrength: 0,
        rangedStrength: 0,
        magicDamage: 0,
        prayer: 0,
      },
    };
  }
  get attackSpeed() {
    return 4;
  }

  attackStyleForNewAttack() {
    return this.aggro?.type === UnitTypes.PLAYER ? "crush" : "heal";
  }

  get attackRange() {
    return 1;
  }

  get size() {
    return 1;
  }

  get color() {
    return "#ACFF5633";
  }

  attackAnimation(tickPercent: number, context) {
    context.transform(1, 0, Math.sin(-tickPercent * Math.PI * 2) / 2, 1, 0, 0);
  }

  hitSound() {
    return infernoSound("meleerHit");
  }

  create3dModel() {
    return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(INFERNO_ASSETS.npcs.ytHurKot.id));
  }

  override get attackAnimationId() {
    return this.attackStyle === "heal" ? 3 : 2;
  }

  override get deathAnimationId() {
    return 5;
  }
}
