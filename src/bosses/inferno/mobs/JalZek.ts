"use strict";

import { CacheRenderModel, CacheRenderReferences } from "osrs-sdk";
import { INFERNO_ASSETS } from "../assets";
import { infernoSound } from "../audio";
import {
  Assets,
  Mob,
  Projectile,
  MeleeWeapon,
  Sound,
  UnitBonuses,
  Collision,
  SoundCache,
  AttackIndicators,
  Random,
  Viewport,
  GLTFModel,
  EntityNames,
  Trainer,
  Location,
} from "osrs-sdk";

import { chat } from "../../../app/chat";
import { InfernoMobDeathStore } from "../InfernoMobDeathStore";
import { NpcMagicWeapon } from "../npcShots";
import { SHOTS } from "../shots";
import { JalImKot } from "./JalImKot";
import type { InfernoRegion } from "../InfernoRegion";


/** Region-local x 31-37, y 28-34 (Scim.GG's recordings, MIT, inferno-facts-spec.md). */
const REBIRTH = { minX: 25, maxX: 31, minY: 26, maxY: 32 };
const REVIVED_ATTACK_DELAY = 4;
const RESURRECT_DELAY = 8;

export class JalZek extends Mob {
  shouldRespawnMobs = false;

  mobName() {
    return EntityNames.JAL_ZEK;
  }

  shouldChangeAggro(projectile: Projectile) {
    return this.aggro != projectile.from && this.autoRetaliate;
  }

  get combatLevel() {
    return 490;
  }

  dead() {
    super.dead();
    InfernoMobDeathStore.npcDied(this);
  }

  setStats() {
    const region = this.region as InfernoRegion;
    this.shouldRespawnMobs = region.wave >= 69;

    this.stunned = 1;

    this.weapons = {
      stab: new MeleeWeapon(),
      magic: new NpcMagicWeapon(SHOTS.mager, {
        sound: infernoSound("mageRanger"),
        visuals: { spotAnim: { id: INFERNO_ASSETS.spotAnims.zekProjectile.id } },
      }),
    };

    // non boosted numbers
    this.stats = {
      attack: 370,
      strength: 510,
      defence: 260,
      range: 510,
      magic: 300,
      hitpoint: 220,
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
        magic: 80,
        range: 0,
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
        rangedStrength: 0,
        magicDamage: 1.0,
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
    return 4;
  }

  hitSound(damaged: boolean) {
    return infernoSound("mageRangerHit");
  }

  attackStyleForNewAttack() {
    return "magic";
  }

  canMeleeIfClose() {
    return "stab" as const;
  }

  magicMaxHit() {
    return 70;
  }

  get maxHit() {
    return 70;
  }

  attackAnimation(tickPercent: number, context) {
    context.rotate(tickPercent * Math.PI * 2);
  }

  /**
   * Where a fallen monster comes back: any free tile of the box seen in the recordings, never on the
   * player, though it may overlap the living.
   */
  private respawnLocation(mob: Mob): Location | null {
    const player = this.region.players[0].location;
    const free: Location[] = [];
    for (let x = REBIRTH.minX; x <= REBIRTH.maxX; x++) {
      for (let y = REBIRTH.minY; y <= REBIRTH.maxY; y++) {
        if (Collision.collidesWithAnyEntities(this.region, x, y, mob.size)) continue;
        if (Collision.collisionMath(x, y, mob.size, player.x, player.y, 1)) continue;
        free.push({ x, y });
      }
    }
    return free.length ? free[Math.floor(Random.get() * free.length)] : null;
  }

  /** Raises a monster killed this wave at just over half health. It walks at once but holds its attack 4 ticks. */
  private resurrect(): boolean {
    const mob = InfernoMobDeathStore.selectMobToResurect(this.region);
    if (!mob) return false;
    const at = this.respawnLocation(mob);
    if (!at) return false;
    mob.cancelDeath();
    mob.currentStats.hitpoint = Math.floor(mob.stats.hitpoint / 2) + 1;
    mob.stunned = 0;
    mob.frozen = 0;
    mob.attackDelay = REVIVED_ATTACK_DELAY + 1;
    if (mob instanceof JalImKot) mob.resurrected();
    mob.setLocation(at);
    mob.playAnimation(mob.idlePoseId);
    mob.aggro = Trainer.player;
    mob.addSpotAnim({ id: INFERNO_ASSETS.spotAnims.rebirth.id, height: 150 / 128, channel: "rebirth" });
    this.region.addMob(mob);
    this.playAnimation(3);
    SoundCache.play(infernoSound("resurrect"));
    chat.push("Jal-Zek uses his power to trigger the rebirth of a fallen foe.");
    return true;
  }

  create3dModel() {
    return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(INFERNO_ASSETS.npcs.jalZek.id));
  }

  attackIfPossible() {
    this.hadLOS = this.hasLOS;
    this.setHasLOS();

    if (!this.aggro || !this.canAttack() || this.attackDelay > 0 || !this.hasLOS) return;
    const { x, y } = this.aggro.location;
    if (Collision.collisionMath(this.location.x, this.location.y, this.size, x, y, 1)) return;

    this.attackFeedback = AttackIndicators.NONE;
    if (!this.shouldRespawnMobs && Random.get() < 0.1 && this.resurrect()) {
      this.attackDelay = RESURRECT_DELAY;
      return;
    }
    this.attackStyle = this.attackStyleForNewAttack();
    this.attack() && this.didAttack();
  }

  override get attackAnimationId() {
    return this.attackStyle === "stab" ? 4 : 2;
  }

  override get deathAnimationId() {
    return 5;
  }
}
