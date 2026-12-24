"use strict";
import { CacheRenderModel, CacheRenderReferences } from "osrs-sdk";
import { INFERNO_ASSETS } from "../assets";
import { infernoSound } from "../audio";
import { Assets, Mob, MeleeWeapon, Sound, UnitBonuses, Random, AttackIndicators, Unit, Viewport, GLTFModel, EntityNames, Trainer } from "osrs-sdk";

import { JalAkRekKet } from "./JalAkRekKet";
import { JalAkRekMej } from "./JalAkRekMej";
import { JalAkRekXil } from "./JalAkRekXil";
import { InfernoMobDeathStore } from "../InfernoMobDeathStore";
import { NpcMagicWeapon, NpcRangedWeapon } from "../npcShots";
import { SHOTS } from "../shots";

export class JalAk extends Mob {
  playerPrayerScan: string | null = null;

  mobName() {
    return EntityNames.JAL_AK;
  }

  get combatLevel() {
    return 165;
  }

  dead() {
    super.dead();
    InfernoMobDeathStore.npcDied(this);
  }

  setStats() {
    this.stunned = 1;

    this.weapons = {
      crush: new MeleeWeapon({ sound: infernoSound("blob") }),
      magic: new NpcMagicWeapon(SHOTS.blobMagic, {
        sound: infernoSound("blob"),
        hitSound: infernoSound("blobMagicLand"),
        visuals: { spotAnim: { id: INFERNO_ASSETS.spotAnims.splitterMage.id } },
      }),
      range: new NpcRangedWeapon(SHOTS.blobRanged, {
        hitSound: infernoSound("blobRangedLand"),
        visuals: { spotAnim: { id: INFERNO_ASSETS.spotAnims.splitterRange.id } },
      }),
    };

    // non boosted numbers
    this.stats = {
      attack: 160,
      strength: 160,
      defence: 95,
      range: 160,
      magic: 160,
      hitpoint: 40,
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
        magic: 45,
        range: 40,
      },
      defence: {
        stab: 25,
        slash: 25,
        crush: 25,
        magic: 25,
        range: 25,
      },
      other: {
        meleeStrength: 45,
        rangedStrength: 45,
        magicDamage: 1.0,
        prayer: 0,
      },
    };
  }
  /** It reads the player's prayer and shoots 3 ticks later, then reads again 3 ticks after that: a shot every 6. */
  get attackSpeed() {
    return 3;
  }

  get attackRange() {
    return 15;
  }

  get size() {
    return 3;
  }

  get height() {
    return 2;
  }

  
  attackAnimation(tickPercent: number, context) {
    context.scale(1 + Math.sin(tickPercent * Math.PI) / 4, 1 - Math.sin(tickPercent * Math.PI) / 4);
  }

  shouldShowAttackAnimation() {
    return this.attackDelay === this.attackSpeed && this.playerPrayerScan === null;
  }

  attackStyleForNewAttack() {
    if (this.playerPrayerScan !== "magic" && this.playerPrayerScan !== "range") {
      return Random.get() < 0.5 ? "magic" : "range";
    }
    return this.playerPrayerScan === "magic" ? "range" : "magic";
  }

  magicMaxHit() {
    return 29;
  }

  attackIfPossible() {
    this.attackFeedback = AttackIndicators.NONE;

    this.hadLOS = this.hasLOS;
    this.setHasLOS();

    if (this.canAttack() === false || this.attackDelay > 0 || !this.aggro) {
      return;
    }

    // Reading a prayer commits it to the shot, line of sight or not, unless the player is out of range by then.
    if (this.playerPrayerScan) {
      this.attackStyle = this.attackStyleForNewAttack();
      const inRange = this.distanceToTarget() <= this.attackRange;
      this.playerPrayerScan = null;
      if (inRange) {
        this.attack() && this.didAttack();
        return;
      }
    }

    if (!this.hasLOS || this.distanceToTarget() === 0) return;
    const prayer = (this.aggro as Unit).prayerController?.overhead()?.feature() ?? "none";
    if (this.isWithinMeleeRange() && prayer !== "melee" && Random.get() < 0.5) {
      this.attackStyle = "crush";
      this.attack() && this.didAttack();
      this.attackDelay = 2 * this.attackSpeed;
      return;
    }
    this.playerPrayerScan = prayer;
    this.attackFeedback = AttackIndicators.SCAN;
    this.attackDelay = this.attackSpeed;
  }

  /** Tiles from its edge to the target; 0 = the target stands under it. */
  private distanceToTarget() {
    const { x, y } = (this.aggro as Unit).location;
    const [nearX, nearY] = this.getClosestTileTo(x, y);
    return Math.max(Math.abs(nearX - x), Math.abs(nearY - y));
  }

  removedFromWorld() {
    const player = Trainer.player;
    const xil = new JalAkRekXil(
      this.region,
      { x: this.location.x + 1, y: this.location.y - 1 },
      { aggro: player, cooldown: 4 },
    );
    this.region.addMob(xil as Mob);

    const ket = new JalAkRekKet(this.region, this.location, {
      aggro: player,
      cooldown: 4,
    });
    this.region.addMob(ket as Mob);

    const mej = new JalAkRekMej(
      this.region,
      { x: this.location.x + 2, y: this.location.y - 2 },
      { aggro: player, cooldown: 4 },
    );
    this.region.addMob(mej as Mob);
  }

  hitSound() {
    return infernoSound("blobHit");
  }

  create3dModel() {
    return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(INFERNO_ASSETS.npcs.jalAk.id));
  }

  override get attackAnimationId() {
    return this.attackStyle === "magic" ? 2 : this.attackStyle === "range" ? 4 : 3;
  }

  override get deathAnimationId() {
    return 6;
  }
}
