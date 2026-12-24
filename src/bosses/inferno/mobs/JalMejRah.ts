"use strict";

import { CacheRenderModel, CacheRenderReferences } from "osrs-sdk";
import { INFERNO_ASSETS } from "../assets";
import { infernoSound } from "../audio";
import { Assets, Unit, AttackBonuses, ProjectileOptions, Player, Mob, Sound, UnitBonuses, GLTFModel, EntityNames } from "osrs-sdk";

import { InfernoMobDeathStore } from "../InfernoMobDeathStore";
import { NpcRangedWeapon } from "../npcShots";
import { SHOTS } from "../shots";

class JalMejRahWeapon extends NpcRangedWeapon {
  attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}): boolean {
    super.attack(from, to, bonuses, options);
    const player = to as Player;
    // Wiki: Protect from Missiles stops the drain of 3 run energy and of a point of each combat stat.
    if (player.prayerController?.overhead()?.feature() === "range") return true;
    player.currentStats.run = Math.max(0, player.currentStats.run - 300);
    if (this.damage > 0) {
      for (const stat of ["attack", "strength", "defence", "range", "magic"] as const) {
        player.currentStats[stat] = Math.max(0, player.currentStats[stat] - 1);
      }
    }
    return true;
  }
}
export class JalMejRah extends Mob {
  mobName() {
    return EntityNames.JAL_MEJ_RAJ;
  }

  get combatLevel() {
    return 85;
  }

  dead() {
    super.dead();
    InfernoMobDeathStore.npcDied(this);
  }

  setStats() {
    this.stunned = 1;

    this.weapons = {
      range: new JalMejRahWeapon(SHOTS.bat, { sound: infernoSound("bat"), visuals: { spotAnim: { id: INFERNO_ASSETS.spotAnims.harpieProjectile.id } } }),
    };

    // non boosted numbers
    this.stats = {
      attack: 0,
      strength: 0,
      defence: 55,
      range: 120,
      magic: 120,
      hitpoint: 25,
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
        range: 25,
      },
      defence: {
        stab: 30,
        slash: 30,
        crush: 30,
        magic: -20,
        range: 45,
      },
      other: {
        meleeStrength: 0,
        rangedStrength: 30,
        magicDamage: 0,
        prayer: 0,
      },
    };
  }
  get attackSpeed() {
    return 3;
  }

  get attackRange() {
    return 4;
  }

  get size() {
    return 2;
  }

  attackStyleForNewAttack() {
    return "range";
  }

  attackAnimation(tickPercent: number, context) {
    context.translate(Math.sin(tickPercent * Math.PI * 4) * 2, Math.sin(tickPercent * Math.PI * -2));
  }

  hitSound() {
    return infernoSound("batHit");
  }

  create3dModel() {
    return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(INFERNO_ASSETS.npcs.jalMejRah.id));
  }

  override get attackAnimationId() {
    return 2;
  }

  override get deathAnimationId() {
    return 4;
  }
}
