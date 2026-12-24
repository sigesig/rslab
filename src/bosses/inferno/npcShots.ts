import { MagicWeapon, Projectile, RangedWeapon, mergeProjectileOptions } from "osrs-sdk";
import type { AttackBonuses, ProjectileOptions, Unit } from "osrs-sdk";
import { ClientFlight } from "../../boss-kit/clientFlight";
import { shotTiming, type ShotShape } from "./shots";

const PLAYER_HEIGHT = 0.5;

/** The tile a shot is thrown at: the glyph's own tile sits one in from the five-tile shadow the sim models it with. */
function targetTile(to: Unit) {
  return to.isPlayer || to.size < 5 ? to.location : { x: to.location.x + 1, y: to.location.y - 1 };
}

/** Delay and visuals of a recorded shot thrown now. The player resolves hits later in the same tick, other npcs from the next one. */
export function shotOptions(shape: ShotShape, from: Unit, to: Unit): ProjectileOptions {
  const { start, end, hitTicks } = shotTiming(shape, from.location, targetTile(to));
  return {
    setDelay: Math.max(1, to.isPlayer ? hitTicks + 1 : hitTicks),
    visuals: {
      startCycleOffset: start,
      endCycleOffset: end,
      verticalOffset: shape.heights[0] / 128 - from.height * 0.75,
      motionInterpolator: new ClientFlight(shape.angle, shape.progress, shape.heights[1] / 128 - to.height * PLAYER_HEIGHT),
    },
  };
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
