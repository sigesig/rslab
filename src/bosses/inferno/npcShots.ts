import { MagicWeapon, Projectile, RangedWeapon, mergeProjectileOptions } from "osrs-sdk";
import type { AttackBonuses, ProjectileOptions, Unit } from "osrs-sdk";
import { npcShotOptions } from "../../boss-kit/npcShot";
import { shotTiming, type ShotShape } from "./shots";

/** The tile a shot is thrown at: the glyph's own tile sits one in from the five-tile shadow the sim models it with. */
function targetTile(to: Unit) {
  return to.isPlayer || to.size < 5 ? to.location : { x: to.location.x + 1, y: to.location.y - 1 };
}

/** Delay and visuals of a recorded shot thrown now. */
export function shotOptions(shape: ShotShape, from: Unit, to: Unit): ProjectileOptions {
  const timing = shotTiming(shape, from.location, targetTile(to));
  return npcShotOptions({ ...timing, heights: shape.heights, angle: shape.angle, progress: shape.progress }, from, to);
}

export class NpcRangedWeapon extends RangedWeapon {
  constructor(private readonly shape: ShotShape, options: ProjectileOptions = {}) {
    super(options);
  }

  override registerProjectile(from: Unit, to: Unit, bonuses: AttackBonuses, options: ProjectileOptions = {}) {
    super.registerProjectile(from, to, bonuses, mergeProjectileOptions(shotOptions(this.shape, from, to), options));
  }
}

export class NpcMagicWeapon extends MagicWeapon {
  constructor(private readonly shape: ShotShape, options: ProjectileOptions = {}) {
    super(options);
  }

  override registerProjectile(from: Unit, to: Unit, bonuses: AttackBonuses, options: ProjectileOptions = {}) {
    to.addProjectile(
      new Projectile(this, this.damage, from, to, "magic", mergeProjectileOptions(this.projectileOptions, shotOptions(this.shape, from, to), options)),
    );
  }
}
