import {
  DelayedAction,
  GraphicsObject,
  Projectile,
  Random,
  CacheRenderModel,
  CacheRenderReferences,
  cacheSound,
  Mob,
  RangedWeapon,
  Sound,
  UnitBonuses,
} from "osrs-sdk";
import type { Model } from "osrs-sdk";

import { COLOSSEUM_ASSETS } from "../assets";
import { DOUBLE_DOOM } from "../ColosseumPlayer";
import { hostOf } from "../host";

/** Every fifth attack is a sky javelin (after every four auto-attacks; Fortis Colosseum/Strategies). */
export const SKY_JAVELIN_EVERY = 5;
/** It lands on the tile the player stood on, 6 ticks later. */
export const SKY_JAVELIN_TICKS = 6;
/** Up to 40 typeless damage to a player still on the tile. */
export const SKY_JAVELIN_MAX = 40;

/** Semantic pose indices mapped to the cache sequences extracted for NPC 12817. */
export enum JavelinColossusAnimations {
  Idle = 0,
  Walk = 1,
  RangeAttack = 2,
  ArtilleryAttack = 3,
  Death = 4,
}

class JavelinWeapon extends RangedWeapon {
  override calculateHitDelay(distance: number) {
    // observed this always takes 3 ticks to land. add one because it gets decremented immediately
    return 3 + 1;
  }
}

/** The Fortis Colosseum's Javelin Colossus (NPC definition 12817). */
export class JavelinColossus extends Mob {
  static readonly NPC_ID = COLOSSEUM_ASSETS.npcs.javelinColossus.id;

  override mobName() {
    return "Javelin Colossus";
  }

  override get combatLevel() {
    return 278;
  }

  override setStats() {
    this.weapons = {
      range: new JavelinWeapon({
        visuals: {
          spotAnim: {
            id: COLOSSEUM_ASSETS.spotAnims.javelinColossusProjectile.id
          },
          startCycleOffset: 60,
          endCycleOffset: 90,
        }
      }),
    };
    this.stats = {
      attack: 200,
      strength: 300,
      defence: 190,
      range: 360,
      magic: 225,
      hitpoint: 220,
    };
    this.currentStats = JSON.parse(JSON.stringify(this.stats));
  }

  override get bonuses(): UnitBonuses {
    return {
      attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 25 },
      defence: { stab: 15, slash: 15, crush: 15, magic: 20, range: 30 },
      other: { meleeStrength: 0, rangedStrength: 20, magicDamage: 1, prayer: 0 },
    };
  }

  override get attackSpeed() {
    return 5;
  }

  override get attackRange() {
    return 15;
  }

  override get maxHit() {
    return 48;
  }

  override get size() {
    return 3;
  }

  override attackStyleForNewAttack() {
    return "range";
  }

  override get idlePoseId() {
    return JavelinColossusAnimations.Idle;
  }

  override get walkingPoseId() {
    return JavelinColossusAnimations.Walk;
  }

  override get deathAnimationId() {
    return JavelinColossusAnimations.Death;
  }

  override create3dModel(): Model {
    return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(JavelinColossus.NPC_ID));
  }

  override get deathAnimationLength() {
    return 3;
  }

  private attacks = 0;
  private skyJavelin = false;

  override attack() {
    this.attacks++;
    this.skyJavelin = this.attacks % SKY_JAVELIN_EVERY === 0;
    if (!this.skyJavelin) return super.attack();
    const target = this.aggro;
    if (!target) return false;
    const tile = { x: target.location.x, y: target.location.y };
    this.playAnimation(JavelinColossusAnimations.ArtilleryAttack);
    const visual = new Projectile(null, 0, this, { ...tile, z: 0 } as never, "range", {
      setDelay: SKY_JAVELIN_TICKS,
      visuals: { spotAnim: { id: COLOSSEUM_ASSETS.spotAnims.javelinColossusArtillerySpear.id } },
    });
    this.region.addProjectileGraphic(visual.graphic);
    DelayedAction.registerDelayedNpcAction(new DelayedAction(() => this.landSkyJavelin(tile), SKY_JAVELIN_TICKS));
    return true;
  }

  override get attackAnimationId() {
    return this.skyJavelin ? JavelinColossusAnimations.ArtilleryAttack : JavelinColossusAnimations.RangeAttack;
  }

  private landSkyJavelin(tile: { x: number; y: number }) {
    this.region.addEntity(new GraphicsObject(this.region, { ...tile }, COLOSSEUM_ASSETS.spotAnims.javelinColossusArtilleryExplosion.id, {}));
    const player = this.region.players[0];
    if (player && player.dying < 0 && player.location.x === tile.x && player.location.y === tile.y) {
      const hit = new Projectile(null, Math.floor(Random.get() * (SKY_JAVELIN_MAX + 1)), this, player, "typeless", { setDelay: 0 });
      DOUBLE_DOOM.add(hit);
      player.addProjectile(hit);
    }
    hostOf(this.region)?.javelinLanded(tile);
  }
}
