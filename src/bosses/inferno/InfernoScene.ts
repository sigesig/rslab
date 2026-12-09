"use strict";

import { CacheRenderSceneModel, CollisionType, Entity, LineOfSightMask, Model } from "osrs-sdk";
import { INFERNO_ASSETS } from "./assets";

/**
 * The Inferno from the cache (region 9043). Upstream's tile grid is region-local x - 6 and
 * y = 60 - local y, the same shim the Colosseum scene uses; the floor sits at the region origin.
 */
const CacheSceneOffset = { x: -6, y: -3, elevation: 0 };

export class InfernoScene extends Entity {
  get collisionType() {
    return CollisionType.NONE;
  }

  get size() {
    return 1;
  }

  get drawOutline() {
    return false;
  }

  draw() {
    // force empty draw
  }

  get color() {
    return "#222222";
  }

  get lineOfSight() {
    return LineOfSightMask.NONE;
  }

  getPerceivedRotation() {
    return -Math.PI / 2;
  }

  create3dModel(): Model {
    return new CacheRenderSceneModel(`region:${INFERNO_ASSETS.regions.inferno.id}`, {
      elevation: CacheSceneOffset.elevation,
      originOffset: CacheSceneOffset,
    });
  }
}
