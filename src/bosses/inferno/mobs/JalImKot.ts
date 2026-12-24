"use strict";

import { CacheRenderModel, CacheRenderReferences } from "osrs-sdk";
import { INFERNO_ASSETS } from "../assets";
import { infernoSound } from "../audio";
import { Assets, Mob, EntityNames, MeleeWeapon, Sound, UnitBonuses, Location, Random, Collision, SoundCache, GLTFModel } from "osrs-sdk";

import { InfernoMobDeathStore } from "../InfernoMobDeathStore";

/**
 * Digging as recorded (Scim.GG, MIT, inferno-facts-spec.md): a first check 50 ticks after it appears and
 * another every 40 to 60, which it lets pass within 19 ticks of its own last swing.
 */
const FIRST_DIG_CHECK = 50;
const NO_DIG_AFTER_SWING = 19;
const DIG_TICKS = 3;
const SWING_AFTER_DIG = 9;
const nextDigCheck = () => 40 + Math.floor(Random.get() * 21);

export class JalImKot extends Mob {
  private digSequenceTime = 0;
  private digLocation: Location = { x: 0, y: 0 };
  /** Ticks until it may swing again after coming up. */
  private swingHold = 0;
  private ticksToDigCheck = FIRST_DIG_CHECK;

  mobName() {
    return EntityNames.JAL_IM_KOT;
  }

  get combatLevel() {
    return 240;
  }

  dead() {
    super.dead();
    InfernoMobDeathStore.npcDied(this);
  }

  setStats() {
    this.stunned = 1;

    this.weapons = {
      slash: new MeleeWeapon({
        sound: infernoSound("meleer")
      }),
    };

    // non boosted numbers
    this.stats = {
      attack: 210,
      strength: 290,
      defence: 120,
      range: 220,
      magic: 120,
      hitpoint: 75,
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
        stab: 65,
        slash: 65,
        crush: 65,
        magic: 30,
        range: 5,
      },
      other: {
        meleeStrength: 40,
        rangedStrength: 0,
        magicDamage: 0,
        prayer: 0,
      },
    };
  }
  
  hitSound(damaged: boolean) {
    return infernoSound("meleerHit");
  }

  get attackSpeed() {
    return 4;
  }

  attackStyleForNewAttack() {
    return "slash";
  }

  get attackRange() {
    return 1;
  }

  get size() {
    return 4;
  }

  get color() {
    return "#ACFF5633";
  }

  attackAnimation(tickPercent: number, context) {
    context.transform(1, 0, Math.sin(-tickPercent * Math.PI * 2) / 2, 1, 0, 0);
  }

  movementStep() {
    super.movementStep();
    this.swingHold--;
    if (this.dying !== -1 || this.currentStats.hitpoint <= 0) return;
    if (this.digSequenceTime) {
      if (--this.digSequenceTime === 0) {
        this.endDig();
        this.playAnimation(4);
      }
      return;
    }
    if (--this.ticksToDigCheck > 0) return;
    this.ticksToDigCheck = nextDigCheck();
    if (this.attackDelay > this.attackSpeed - NO_DIG_AFTER_SWING - 1) return;
    this.startDig();
    this.playAnimation(3);
  }

  canBeAttacked() {
    return this.digSequenceTime === 0;
  }

  /** Raised from the dead it starts over: its next dig check is 49 ticks away. */
  resurrected() {
    this.digSequenceTime = 0;
    this.swingHold = 0;
    this.ticksToDigCheck = FIRST_DIG_CHECK;
  }

  override canAttack() {
    return this.digSequenceTime === 0 && this.swingHold <= 0 && super.canAttack();
  }

  private dropPlayerTarget() {
    const player = this.region.players[0];
    if (player?.aggro === this) player.interruptCombat();
  }

  startDig() {
    if (!this.aggro) {
      return;
    }
    this.freeze(DIG_TICKS);
    this.digSequenceTime = DIG_TICKS;
    this.ticksToDigCheck += DIG_TICKS;
    this.dropPlayerTarget();
    SoundCache.play(infernoSound("digDown"));
    if (
      !Collision.collidesWithAnyEntities(this.region, this.aggro.location.x - 3, this.aggro.location.y + 3, this.size)
    ) {
      this.digLocation = {
        x: this.aggro.location.x - this.size + 1,
        y: this.aggro.location.y + this.size - 1,
      };
    } else if (
      !Collision.collidesWithAnyEntities(this.region, this.aggro.location.x, this.aggro.location.y, this.size)
    ) {
      this.digLocation = {
        x: this.aggro.location.x,
        y: this.aggro.location.y,
      };
    } else if (
      !Collision.collidesWithAnyEntities(this.region, this.aggro.location.x - 3, this.aggro.location.y, this.size)
    ) {
      this.digLocation = {
        x: this.aggro.location.x - this.size + 1,
        y: this.aggro.location.y,
      };
    } else if (
      !Collision.collidesWithAnyEntities(this.region, this.aggro.location.x, this.aggro.location.y + 3, this.size)
    ) {
      this.digLocation = {
        x: this.aggro.location.x,
        y: this.aggro.location.y + this.size - 1,
      };
    } else {
      this.digLocation = {
        x: this.aggro.location.x - 1,
        y: this.aggro.location.y + 1,
      };
    }
    this.perceivedLocation = this.location;
  }

  endDig() {
    this.dropPlayerTarget();
    this.attackDelay = this.attackSpeed;
    this.swingHold = SWING_AFTER_DIG;
    this.freeze(DIG_TICKS);
    this.setLocation(this.digLocation);
    SoundCache.play(infernoSound("digUp"));
  }

  create3dModel() {
    return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(INFERNO_ASSETS.npcs.jalImKot.id));
  }

  get deathAnimationLength() {
    return 6;
  }

  get attackAnimationId() {
    return 2;
  }

  override get deathAnimationId() {
    return 6;
  }
}
