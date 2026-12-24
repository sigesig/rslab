import { MagicWeapon, Projectile, RangedWeapon, mergeProjectileOptions } from "osrs-sdk";
import type { AttackBonuses, ProjectileOptions, Unit } from "osrs-sdk";
import { npcShotOptions } from "../../../boss-kit/npcShot";
import type { NpcShot } from "../../../boss-kit/shot.js";

interface Flight {
  /** The shot thrown at a target this many tiles off the thrower's centre. */
  shot: (distance: number) => NpcShot;
  /** Runs as the shot leaves; [accurate] whether its accuracy roll succeeded (a prayed hit can still be accurate). */
  onShot?: (target: Unit, shot: NpcShot, accurate: boolean) => void;
}

const centreDistance = (from: Unit, to: Unit) => {
  const half = Math.floor(from.size / 2);
  return Math.max(Math.abs(to.location.x - from.location.x - half), Math.abs(to.location.y - from.location.y + half));
};

function throwShot(weapon: MagicWeapon | RangedWeapon, flight: Flight, style: string, from: Unit, to: Unit, options: ProjectileOptions[]) {
  const shot = flight.shot(centreDistance(from, to));
  to.addProjectile(new Projectile(weapon, weapon.damage, from, to, style, mergeProjectileOptions(...options, npcShotOptions(shot, from, to))));
  flight.onShot?.(to, shot, weapon.lastHitHit);
}

export class ShotMagicWeapon extends MagicWeapon {
  constructor(private readonly flight: Flight, options: ProjectileOptions = {}, private readonly fixedMaxHit?: number) {
    super(options);
  }

  override _maxHit(from: Unit, to: Unit, bonuses: AttackBonuses) {
    return this.fixedMaxHit ?? super._maxHit(from, to, bonuses);
  }

  override registerProjectile(from: Unit, to: Unit, _bonuses: AttackBonuses, options: ProjectileOptions = {}) {
    throwShot(this, this.flight, "magic", from, to, [this.projectileOptions, options]);
  }
}

export class ShotRangedWeapon extends RangedWeapon {
  constructor(private readonly flight: Flight, options: ProjectileOptions = {}, private readonly fixedMaxHit?: number) {
    super(options);
  }

  override _maxHit(from: Unit, to: Unit, bonuses: AttackBonuses) {
    return this.fixedMaxHit ?? super._maxHit(from, to, bonuses);
  }

  override registerProjectile(from: Unit, to: Unit, _bonuses: AttackBonuses, options: ProjectileOptions = {}) {
    throwShot(this, this.flight, "range", from, to, [this.projectileOptions, options]);
  }
}
