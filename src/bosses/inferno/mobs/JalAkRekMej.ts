import { CacheRenderModel, CacheRenderReferences } from "osrs-sdk";
import { INFERNO_ASSETS } from "../assets";
import { infernoSound } from "../audio";
import { NpcMagicWeapon } from "../npcShots";
import { SHOTS } from "../shots";
"use strict";

import { Mob, EntityNames, Settings, UnitBonuses } from "osrs-sdk";

export class JalAkRekMej extends Mob {
  mobName() {
    return EntityNames.JAL_AK_REK_MEJ;
  }

  get combatLevel() {
    return 70;
  }
  drawUnderTile() {
    if (this.dying > -1) {
      this.region.context.fillStyle = "#964B0073";
    }
    {
      this.region.context.fillStyle = "#0000FF";
    }

    // Draw mob
    this.region.context.fillRect(
      -(this.size * Settings.tileSize) / 2,
      -(this.size * Settings.tileSize) / 2,
      this.size * Settings.tileSize,
      this.size * Settings.tileSize,
    );
  }

  setStats() {
    this.weapons = {
      magic: new NpcMagicWeapon(SHOTS.babyMagic, { visuals: { spotAnim: { id: INFERNO_ASSETS.spotAnims.babySplitterMage.id } }, sound: infernoSound("blob"), hitSound: infernoSound("blobMagicLand") }),
    };

    // non boosted numbers
    this.stats = {
      attack: 1,
      strength: 1,
      defence: 95,
      range: 1,
      magic: 120,
      hitpoint: 15,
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
        magic: 25,
        range: 0,
      },
      defence: {
        stab: 0,
        slash: 0,
        crush: 0,
        magic: 25,
        range: 0,
      },
      other: {
        meleeStrength: 0,
        rangedStrength: 0,
        magicDamage: 1.25,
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
    return 1;
  }

  attackStyleForNewAttack() {
    return "magic";
  }

  attackAnimation(tickPercent: number, context) {
    context.translate(Math.sin(tickPercent * Math.PI * 4) * 2, Math.sin(tickPercent * Math.PI * -2));
  }

  hitSound() {
    return infernoSound("blobHit");
  }

  create3dModel() {
    return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(INFERNO_ASSETS.npcs.jalAkRekMej.id));
  }

  override get attackAnimationId() {
    return 2;
  }

  override get deathAnimationId() {
    return 3;
  }
}
