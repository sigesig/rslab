"use strict";

import { CacheRenderModel, CacheRenderReferences } from "osrs-sdk";
import { INFERNO_ASSETS } from "../assets";
import { infernoSound } from "../audio";
import { Assets, UnitOptions, ImageLoader, Location, MultiModelProjectileOffsetInterpolator, Location3, MagicWeapon, Mob, Unit, AttackBonuses, DelayedAction, AttackIndicators, SoundCache, Projectile, ArcProjectileMotionInterpolator, RangedWeapon, FollowTargetInterpolator, Region, MeleeWeapon, Collision, Random, UnitBonuses, Sound, GLTFModel, EntityNames } from "osrs-sdk";

import { shotOptions } from "../npcShots";
import { SHOTS } from "../shots";
import { YtHurKot } from "./YtHurKot";



interface JadUnitOptions extends UnitOptions {
  attackSpeed: number;
  stun: number;
  healers: number;
  isZukWave: boolean;
}

const JAD_PROJECTILE_DELAY = 3;
const JAD_ROCK_TICKS = 2;


/** The attack leaves 3 ticks after the wind-up, with the player's prayer as it is by then. */
function release(from: Mob, attack: () => void) {
  DelayedAction.registerDelayedNpcAction(
    new DelayedAction(() => {
      if (from.dying === -1) attack();
    }, JAD_PROJECTILE_DELAY),
  );
}

class JadMagicWeapon extends MagicWeapon {
  override attack(from: Mob, to: Unit, bonuses: AttackBonuses = {}): boolean {
    release(from, () => {
      from.attackFeedback = to.prayerController?.matchFeature("magic") ? AttackIndicators.BLOCKED : AttackIndicators.HIT;
      super.attack(from, to, bonuses);
    });
    SoundCache.play(infernoSound("fireBreath"));
    return true;
  }

  registerProjectile(from: Unit, to: Unit) {
    const { setDelay, visuals } = shotOptions(SHOTS.jadMagic, from, to);
    to.addProjectile(
      new Projectile(this, this.damage, from, to, "magic", {
        setDelay,
        hitSound: infernoSound("fireWaveHit", 0.075),
        visuals: {
          spotAnim: { id: INFERNO_ASSETS.spotAnims.jadMage.id },
          startCycleOffset: visuals?.startCycleOffset,
          endCycleOffset: visuals?.endCycleOffset,
          motionInterpolator: new ArcProjectileMotionInterpolator(1),
          projectileSound: infernoSound("fireWaveCastAndFire", 0.075),
        },
      }),
    );
  }
}

class JadRangeWeapon extends RangedWeapon {
  attack(from: Mob, to: Unit, bonuses: AttackBonuses = {}): boolean {
    release(from, () => {
      from.attackFeedback = to.prayerController?.matchFeature("range") ? AttackIndicators.BLOCKED : AttackIndicators.HIT;
      super.attack(from, to, bonuses);
    });
    return true;
  }

  registerProjectile(from: Unit, to: Unit) {
    to.addProjectile(
      new Projectile(this, this.damage, from, to, "range", {
        setDelay: to.isPlayer ? JAD_ROCK_TICKS + 1 : JAD_ROCK_TICKS,
        sound: infernoSound("fireWaveHit", 0.075),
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

  /** Free tiles its healers may come up on: a ring around it, or in front of TzKal-Zuk the strip north of it. */
  private healerTiles(): Location[] {
    const { x, y } = this.location;
    const centre = { x: x + 2, y: y - 2 };
    const player = this.region.players[0].location;
    const tiles: Location[] = [];
    for (let tx = x - 7; tx <= x + 11; tx++) {
      for (let ty = y - 11; ty <= y + 7; ty++) {
        const inPlace = this.isZukWave
          ? tx >= x && tx <= x + 2 && ty <= y - 5 && ty >= y - 8
          : Math.hypot(tx - centre.x, ty - centre.y) >= 4 && Math.hypot(tx - centre.x, ty - centre.y) <= 8;
        if (!inPlace || (tx === player.x && ty === player.y)) continue;
        if (Collision.collidesWithMob(this.region, tx, ty, 1, this) || Collision.collidesWithAnyEntities(this.region, tx, ty, 1)) continue;
        tiles.push({ x: tx, y: ty });
      }
    }
    return tiles;
  }

  damageTaken() {
    if (this.currentStats.hitpoint < this.stats.hitpoint / 2) {
      if (this.hasProccedHealers === false) {
        this.autoRetaliate = false;
        this.hasProccedHealers = true;
        const tiles = this.healerTiles();
        for (let i = 0; i < this.healers; i++) {
          const at = tiles.splice(Math.floor(Random.get() * tiles.length), 1)[0];
          if (!at) break;
          const healer = new YtHurKot(this.region, at, { aggro: this }, this.isZukWave ? 1 : 2);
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
    return infernoSound("dragonHit");
  }

  /** His healers stay at his side while he dies and go when he does. */
  override removedFromWorld() {
    for (const mob of [...this.region.mobs, ...this.region.newMobs]) {
      if (mob instanceof YtHurKot && mob.myJad === this) mob.dying = 0;
    }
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

  /** The recordings' 6 ticks from the start of its death, which plays a tick after the last hit. */
  override get deathAnimationLength() {
    return 7;
  }

  override get deathAnimationId() {
    return 6;
  }
}
