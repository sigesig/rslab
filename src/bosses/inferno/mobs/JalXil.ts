"use strict";

import { CacheRenderModel, CacheRenderReferences } from "osrs-sdk";
import { INFERNO_ASSETS } from "../assets";
import { infernoSound } from "../audio";
import { Assets, MultiModelProjectileOffsetInterpolator, Location3, Mob, MeleeWeapon, Sound, UnitBonuses, Projectile, GLTFModel, EntityNames } from "osrs-sdk";

import { InfernoMobDeathStore } from "../InfernoMobDeathStore";
import { NpcRangedWeapon } from "../npcShots";
import { SHOTS } from "../shots";

// draw the projectiles coming from the shoulders but converging on the target.
// the projectile is already rotated towards the target so we only need to offset on the x direction
const JalXilOffsetsInterpolator: MultiModelProjectileOffsetInterpolator ={
  interpolateOffsets: function (from: Location3, to: Location3, percent: number): Location3[] {
    const r = 0.6 * (1.0 - percent);
    const res = [
      { x: r, y: 0, z: 0},
      { x: -r, y: 0, z: 0}
    ];
    return res;
  }
}

export class JalXil extends Mob {
  mobName() {
    return EntityNames.JAL_XIL;
  }

  get combatLevel() {
    return 370;
  }

  override get height() {
    return 4;
  }

  dead() {
    super.dead();
    InfernoMobDeathStore.npcDied(this);
  }

  setStats() {
    this.stunned = 1;
    this.weapons = {
      crush: new MeleeWeapon(),
      range: new NpcRangedWeapon(SHOTS.ranger, {
        visuals: {
          spotAnim: { id: INFERNO_ASSETS.spotAnims.xilProjectile.id },
          projectileSound: infernoSound("mageRanger"),
        },
      }),
    };

    // non boosted numbers
    this.stats = {
      attack: 140,
      strength: 180,
      defence: 60,
      range: 250,
      magic: 90,
      hitpoint: 125,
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
        rangedStrength: 50,
        magicDamage: 0,
        prayer: 0,
      },
    };
  }

  get attackSpeed() {
    return 4;
  }

  get attackRange() {
    return 15;
  }

  get size() {
    return 3;
  }

  hitSound(damaged: boolean) {
    return infernoSound("mageRangerHit");
  }

  shouldChangeAggro(projectile: Projectile) {
    return this.aggro != projectile.from && this.autoRetaliate;
  }

  attackStyleForNewAttack() {
    return "range";
  }

  canMeleeIfClose() {
    return "crush" as const;
  }

  attackAnimation(tickPercent: number, context) {
    context.rotate(Math.sin(-tickPercent * Math.PI));
  }

  override create3dModel() {
    return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(INFERNO_ASSETS.npcs.jalXil.id));
  }

  override get deathAnimationLength() {
    return 5;
  }

  override get deathAnimationId() {
    return 4;
  }

  override get attackAnimationId() {
    return this.attackStyle === "range" ? 2 : 3;
  }
}
