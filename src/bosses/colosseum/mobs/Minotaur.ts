import {
  Collision,
  LineOfSight,
  Projectile,
  CacheRenderModel,
  CacheRenderReferences,
  MeleeWeapon,
  Mob,
  UnitBonuses,
} from "osrs-sdk";

import { COLOSSEUM_ASSETS } from "../assets";
import { hostOf } from "../host";
import { playDefend } from "./defend";
import { level } from "../modifiers";

/** It heals an enemy below 75% of its hitpoints whose centre it sees within 7 tiles (Mod Arcane, via the wiki). */
export const healBelow = (max: number) => Math.floor((max * 3) / 4);
export const HEAL_REACH = 7;
/** Ticks before it does anything else after a heal (Scim.GG's recordings). */
const HEAL_HOLD = 10;
/** It mends itself this much this often from the moment it walks in (Scim.GG's recordings). */
const REGEN = 5;
const REGEN_TICKS = 20;
const HEAL_GRAPHIC_HEIGHT = 128;

const centre = (mob: Mob) => ({ x: mob.location.x + Math.floor(mob.size / 2), y: mob.location.y - Math.floor(mob.size / 2) });

/** Semantic pose indices mapped to the cache sequences extracted for NPC 12812. */
export enum MinotaurAnimations {
  Idle = 0,
  Walk = 1,
  Defend = 2,
  Attack = 3,
  Heal = 4,
  Spawn = 5,
  Death = 6,
}

export class Minotaur extends Mob {
  static readonly NPC_ID = COLOSSEUM_ASSETS.npcs.minotaur.id;

  override mobName() {
    return "Minotaur";
  }

  override get combatLevel() {
    return 318;
  }

  override setStats() {
    // Melee projectiles otherwise resolve on the firing tick. The Minotaur's
    // hitsplat is observed one tick after its attack.
    this.weapons = { crush: new MeleeWeapon({ setDelay: 2 }) };
    this.stats = {
      attack: 300,
      strength: 360,
      defence: 190,
      range: 120,
      magic: 250,
      hitpoint: 225,
    };
    this.currentStats = JSON.parse(JSON.stringify(this.stats));
  }

  override get bonuses(): UnitBonuses {
    return {
      attack: { stab: 0, slash: 0, crush: 15, magic: 0, range: 0 },
      defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 12 },
      other: { meleeStrength: 64, rangedStrength: 0, magicDamage: 1, prayer: 0 },
    };
  }

  override get attackSpeed() {
    return 5;
  }

  override get attackRange() {
    return 1;
  }

  override get size() {
    return 3;
  }

  override attackStyleForNewAttack() {
    return "crush";
  }

  override get idlePoseId() {
    return MinotaurAnimations.Idle;
  }

  override get walkingPoseId() {
    return MinotaurAnimations.Walk;
  }

  override get attackAnimationId() {
    return MinotaurAnimations.Attack;
  }

  override get deathAnimationId() {
    return MinotaurAnimations.Death;
  }

  override create3dModel() {
    return CacheRenderModel.forRenderable(this, CacheRenderReferences.npc(Minotaur.NPC_ID));
  }

  override get deathAnimationLength() {
    return 5;
  }

  override damageTaken() {
    playDefend(this, MinotaurAnimations.Defend);
  }

  private hold = 0;
  private lived = 0;

  private inMeleeRange() {
    const target = this.aggro;
    if (!target) return false;
    const [x, y] = this.getClosestTileTo(target.location.x, target.location.y);
    return Math.max(Math.abs(target.location.x - x), Math.abs(target.location.y - y)) <= 1;
  }

  /** The enemy it would heal now, if the player isn't next to it. */
  private healTarget(): Mob | null {
    const host = hostOf(this.region);
    if (!host) return null;
    const from = centre(this);
    return (
      host.enemies().find((mob) => {
        if (mob === this || mob instanceof Minotaur || mob.dying >= 0 || mob.currentStats.hitpoint <= 0) return false;
        if (mob.currentStats.hitpoint >= healBelow(mob.stats.hitpoint)) return false;
        const to = centre(mob);
        if (Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) > HEAL_REACH) return false;
        return LineOfSight.hasLineOfSight(this.region, from.x, from.y, to.x, to.y, 1, HEAL_REACH, true);
      }) ?? null
    );
  }

  /** It looks for someone to heal before it moves, from where it stood. */
  override movementStep() {
    if (this.hold > 0) this.hold--;
    if (this.hold === 0 && this.attackDelay <= 0 && !this.isDying() && !this.inMeleeRange()) {
      const target = this.healTarget();
      if (target) {
        this.playAnimation(MinotaurAnimations.Heal);
        target.addSpotAnim({ id: COLOSSEUM_ASSETS.spotAnims.minotaurHeal.id, channel: "heal", height: HEAL_GRAPHIC_HEIGHT });
        target.addProjectile(new Projectile(null, -(target.stats.hitpoint - target.currentStats.hitpoint), this, target, "heal", { setDelay: 1 }));
        this.hold = HEAL_HOLD;
      }
    }
    super.movementStep();
  }

  override canAttack() {
    return this.hold === 0 && super.canAttack();
  }

  override attackStep() {
    super.attackStep();
    if (++this.lived % REGEN_TICKS === 0 && this.dying < 0) {
      this.currentStats.hitpoint = Math.min(this.stats.hitpoint, this.currentStats.hitpoint + REGEN);
    }
  }

  /** Under Red Flag others walk through it as it walks through them. */
  override get consumesSpace() {
    return !this.redFlag;
  }

  private get redFlag() {
    return level(hostOf(this.region)?.levels() ?? {}, "redFlag") > 0;
  }

  /** Red Flag: a breadth-first route round pillars to any tile next to the player. */
  override getNextMovementStep() {
    if (!this.redFlag || !this.aggro) return super.getNextMovementStep();
    const target = this.aggro;
    const size = this.size;
    const start = { x: this.location.x, y: this.location.y };
    const key = (x: number, y: number) => `${x},${y}`;
    const free = (x: number, y: number) =>
      !this.region.isMapBlocked(x, y, size) && !Collision.collidesWithAnyEntities(this.region, x, y, size);
    const besidePlayer = (x: number, y: number) => {
      const tx = Math.max(x, Math.min(target.location.x, x + size - 1));
      const ty = Math.max(y - size + 1, Math.min(target.location.y, y));
      const dx = Math.abs(target.location.x - tx);
      const dy = Math.abs(target.location.y - ty);
      return dx + dy === 1;
    };
    if (besidePlayer(start.x, start.y)) return { dx: start.x, dy: start.y };
    const previous = new Map<string, { x: number; y: number } | null>([[key(start.x, start.y), null]]);
    const queue = [start];
    for (let head = 0; head < queue.length && head < 4000; head++) {
      const at = queue[head];
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const next = { x: at.x + dx, y: at.y + dy };
        if (previous.has(key(next.x, next.y)) || !free(next.x, next.y)) continue;
        if (dx !== 0 && dy !== 0 && (!free(at.x + dx, at.y) || !free(at.x, at.y + dy))) continue;
        previous.set(key(next.x, next.y), at);
        if (besidePlayer(next.x, next.y)) {
          let step = next;
          let back = previous.get(key(step.x, step.y));
          while (back && (back.x !== start.x || back.y !== start.y)) {
            step = back;
            back = previous.get(key(step.x, step.y));
          }
          return { dx: step.x, dy: step.y };
        }
        queue.push(next);
      }
    }
    return super.getNextMovementStep();
  }
}
