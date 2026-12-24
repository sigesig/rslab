import {
  DelayedAction,
  GraphicsObject,
  Projectile,
  Random,
  CacheRenderModel,
  CacheRenderReferences,
  Mob,
  UnitBonuses,
} from "osrs-sdk";
import type { Model, ProjectileOptions } from "osrs-sdk";

import { COLOSSEUM_ASSETS } from "../assets";
import { colosseumSound, playColosseumSound } from "../audio";
import { JAVELIN_SHOT } from "../shots";
import { ShotRangedWeapon } from "./weapons";
import { DOUBLE_DOOM } from "../ColosseumPlayer";
import { hostOf } from "../host";

/** Every fifth attack is a sky javelin (after every four auto-attacks; Fortis Colosseum/Strategies). */
export const SKY_JAVELIN_EVERY = 5;
/**
 * Ticks from the throw (Scim.GG's recordings): it aims at the tile the player stands on then, lets go a tick later
 * and lands. A colossus that dies before letting go throws nothing.
 */
export const SKY_JAVELIN_AIM_TICKS = 2;
export const SKY_JAVELIN_RELEASE_TICKS = 3;
export const SKY_JAVELIN_TICKS = 6;
const FALL_DELAY_CYCLES = 30;
const LAUNCH_DELAY_CYCLES = 60;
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
      range: new ShotRangedWeapon(
        { shot: () => JAVELIN_SHOT, onShot: (_target, shot) => playColosseumSound("javelinHit", shot.end) },
        { visuals: { spotAnim: { id: COLOSSEUM_ASSETS.spotAnims.javelinColossusProjectile.id } } },
      ),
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
    return 4;
  }

  override hitSound(damaged: boolean) {
    return damaged ? colosseumSound("javelinHurt") : null;
  }

  private attacks = 0;
  private skyJavelin = false;

  override attack() {
    this.attacks++;
    this.skyJavelin = this.attacks % SKY_JAVELIN_EVERY === 0;
    if (!this.skyJavelin) return super.attack();
    if (!this.aggro) return false;
    this.addSpotAnim({ id: COLOSSEUM_ASSETS.spotAnims.javelinColossusArtilleryLaunch.id, channel: "launch", delay: LAUNCH_DELAY_CYCLES });
    // All three count from the throw: a delayed action started by another one runs a tick late.
    let tile: { x: number; y: number } | null = null;
    let released = false;
    DelayedAction.registerDelayedNpcAction(new DelayedAction(() => {
      const player = this.region.players[0];
      if (this.dying < 0 && player) tile = { x: player.location.x, y: player.location.y };
    }, SKY_JAVELIN_AIM_TICKS));
    DelayedAction.registerDelayedNpcAction(new DelayedAction(() => {
      if (this.dying >= 0 || !tile) return;
      released = true;
      this.releaseSkyJavelin(tile);
    }, SKY_JAVELIN_RELEASE_TICKS));
    DelayedAction.registerDelayedNpcAction(new DelayedAction(() => {
      if (released && tile) this.landSkyJavelin(tile);
    }, SKY_JAVELIN_TICKS));
    return true;
  }

  private releaseSkyJavelin(tile: { x: number; y: number }) {
    const { artilleryShadow, javelinColossusArtillerySpear } = COLOSSEUM_ASSETS.spotAnims;
    this.region.addEntity(new GraphicsObject(this.region, { ...tile }, artilleryShadow.id, { delay: FALL_DELAY_CYCLES }));
    this.region.addEntity(new GraphicsObject(this.region, { ...tile }, javelinColossusArtillerySpear.id, { delay: FALL_DELAY_CYCLES }));
    playColosseumSound("artilleryFall");
  }

  override get attackAnimationId() {
    return this.skyJavelin ? JavelinColossusAnimations.ArtilleryAttack : JavelinColossusAnimations.RangeAttack;
  }

  private landSkyJavelin(tile: { x: number; y: number }) {
    playColosseumSound("artilleryLand");
    this.region.addEntity(new GraphicsObject(this.region, { ...tile }, COLOSSEUM_ASSETS.spotAnims.javelinColossusArtilleryExplosion.id, {}));
    const player = this.region.players[0];
    if (player && player.dying < 0 && player.location.x === tile.x && player.location.y === tile.y) {
      const hit = new Projectile(null, Math.floor(Random.get() * (SKY_JAVELIN_MAX + 1)), this, player, "typeless", { setDelay: 0, source: "Sky javelin" } as ProjectileOptions);
      DOUBLE_DOOM.add(hit);
      player.addProjectile(hit);
    }
    hostOf(this.region)?.javelinLanded(tile);
  }
}
