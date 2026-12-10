"use strict";

import { CacheRenderModel, CacheRenderReferences } from "osrs-sdk";
import { INFERNO_ASSETS } from "../assets";
import { infernoSound } from "../audio";
import { Assets, UnitOptions, ImageLoader, Location, MultiModelProjectileOffsetInterpolator, Location3, MagicWeapon, Mob, Unit, AttackBonuses, DelayedAction, AttackIndicators, SoundCache, Projectile, RangedWeapon, FollowTargetInterpolator, Region, MeleeWeapon, Collision, Random, UnitBonuses, Sound, GLTFModel, EntityNames } from "osrs-sdk";

import { YtHurKot } from "./YtHurKot";



interface JadUnitOptions extends UnitOptions {
  attackSpeed: number;
  stun: number;
  healers: number;
  isZukWave: boolean;
}

const MageStartSound = infernoSound("fireBreath", 0.1);
const RangeProjectileSound = infernoSound("fireWaveHit", 0.075);
const MageProjectileSound = infernoSound("fireWaveCastAndFire", 0.075);

const JAD_PROJECTILE_DELAY = 3;
/** Jad's mouth, cache units above the floor (as in the Fight Cave). */
const JAD_MOUTH = 400;
const JAD_TRAIL_CYCLES = 4;


class JadMagicWeapon extends MagicWeapon {
  override attack(from: Mob, to: Unit, bonuses: AttackBonuses = {}): boolean {
    DelayedAction.registerDelayedAction(
      new DelayedAction(() => {
        const overhead = to.prayerController?.matchFeature("magic");
        from.attackFeedback = AttackIndicators.HIT;
        if (overhead) {
          from.attackFeedback = AttackIndicators.BLOCKED;
        }
        super.attack(from, to, bonuses);
      }, JAD_PROJECTILE_DELAY),
    );
    if (MageStartSound) SoundCache.play(MageStartSound);
    return true;
  }

  /** A fireball from his mouth and two trailing pieces a few cycles behind, flying straight like the Fight Cave Jad's. */
  registerProjectile(from: Unit, to: Unit) {
    const pieces = [INFERNO_ASSETS.spotAnims.jadMage, INFERNO_ASSETS.spotAnims.jadMageFollow, INFERNO_ASSETS.spotAnims.jadMageEnd];
    pieces.forEach((spotAnim, i) => {
      const projectile = new Projectile(this, i === 0 ? this.damage : 0, from, to, "magic", {
        reduceDelay: JAD_PROJECTILE_DELAY,
        visuals: {
          spotAnim,
          verticalOffset: JAD_MOUTH / 128 - from.height * 0.75,
          startCycleOffset: i * JAD_TRAIL_CYCLES,
          visualHitEarlyTicks: -1,
          projectileSound: i === 0 ? MageProjectileSound : undefined,
        },
      });
      if (i === 0) to.addProjectile(projectile);
      else from.region.addProjectileGraphic(projectile.graphic);
    });
  }
}
class JadRangeWeapon extends RangedWeapon {
  attack(from: Mob, to: Unit, bonuses: AttackBonuses = {}): boolean {
    DelayedAction.registerDelayedAction(
      new DelayedAction(() => {
        const overhead = to.prayerController?.matchFeature("range");
        from.attackFeedback = AttackIndicators.HIT;
        if (overhead) {
          from.attackFeedback = AttackIndicators.BLOCKED;
        }
        super.attack(from, to, bonuses);
      }, JAD_PROJECTILE_DELAY),
    );
    return true;
  }

  registerProjectile(from: Unit, to: Unit) {
    to.addProjectile(
      new Projectile(this, this.damage, from, to, "range", {
        reduceDelay: JAD_PROJECTILE_DELAY,
        sound: RangeProjectileSound,
        visuals: {
          spotAnim: { id: INFERNO_ASSETS.spotAnims.jadRange.id },
          // allows the animation to play out even after hitting
          visualHitEarlyTicks: -1,
          motionInterpolator: new FollowTargetInterpolator(),
        },
      }),
    );
  }
}


export class JalTokJad extends Mob {
  playerPrayerScan: string | null = null;
  waveCooldown: number;
  hasProccedHealers = false;
  healers: number;
  isZukWave: boolean;


  constructor(region: Region, location: Location, options: JadUnitOptions) {
    super(region, location, options);
    this.waveCooldown = options.attackSpeed;
    this.stunned = options.stun;
    this.healers = options.healers;
    this.autoRetaliate = true;
    this.isZukWave = options.isZukWave;
  }

  mobName() {
    return EntityNames.JAL_TOK_JAD;
  }

  get combatLevel() {
    return 900;
  }

  shouldChangeAggro(projectile: Projectile) {
    return this.aggro != projectile.from && this.autoRetaliate;
  }

  setStats() {
    this.weapons = {
      stab: new MeleeWeapon(),
      magic: new JadMagicWeapon(),
      range: new JadRangeWeapon(),
    };

    // non boosted numbers
    this.stats = {
      hitpoint: 350,
      attack: 750,
      strength: 1020,
      defence: 480,
      range: 1020,
      magic: 510,
    };

    // with boosts
    this.currentStats = JSON.parse(JSON.stringify(this.stats));
  }

  damageTaken() {
    if (this.currentStats.hitpoint < this.stats.hitpoint / 2) {
      if (this.hasProccedHealers === false) {
        this.autoRetaliate = false;
        this.hasProccedHealers = true;
        for (let i = 0; i < this.healers; i++) {
          // Spawn healer

          let xOff = 0;
          let yOff = 0;

          while (Collision.collidesWithMob(this.region, this.location.x + xOff, this.location.y + yOff, 1, this)) {
            if (this.isZukWave) {
              xOff = Math.floor(Random.get() * 6);
              yOff = -Math.floor(Random.get() * 4) - this.size;
            } else {
              xOff = Math.floor(Random.get() * 11) - 5;
              yOff = Math.floor(Random.get() * 15) - 5 - this.size;
            }
          }

          const healer = new YtHurKot(
            this.region,
            { x: this.location.x + xOff, y: this.location.y + yOff },
            { aggro: this },
          );
          this.region.addMob(healer);
        }
      }
    }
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
        magic: 0,
        range: 0,
      },
      other: {
        meleeStrength: 0,
        rangedStrength: 80,
        magicDamage: 1.75,
        prayer: 0,
      },
    };
  }

  get attackSpeed() {
    return this.waveCooldown;
  }

  get flinchDelay() {
    return 2;
  }

  get attackRange() {
    return 50;
  }

  get size() {
    return 5;
  }

  get clickboxRadius() {
    return 2.5;
  }

  get clickboxHeight() {
    return 4;
  }

  attackStyleForNewAttack() {
    return Random.get() < 0.5 ? "range" : "magic";
  }

  shouldShowAttackAnimation() {
    return this.attackDelay === this.attackSpeed && this.playerPrayerScan === null;
  }

  canMeleeIfClose() {
    return "stab" as const;
  }

  magicMaxHit() {
    return 113;
  }

  hitSound(damaged: boolean) {
    return infernoSound("dragonHit", 0.1) ?? null;
  }

  attack() {
    super.attack();
    this.attackFeedback = AttackIndicators.NONE;
    return true;
  }

  create3dModel() {
    return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(INFERNO_ASSETS.npcs.jalTokJad.id));
  }

  get attackAnimationId() {
    switch (this.attackStyle) {
      case "magic":
        return 2;
      case "range":
        return 3;
      default:
        return 4;
    }
  }

  override get deathAnimationId() {
    return 6;
  }
}
