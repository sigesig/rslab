import { CacheRenderModel, CacheRenderReferences, CollisionType, Entity, LineOfSightMask, Projectile, Random, Trainer } from "osrs-sdk";
import type { Location, Region, ProjectileOptions } from "osrs-sdk";
import { gv } from "../../../assets";
import { hostOf } from "../host";

/** Up to 15 every two ticks while standing in it (Fortis Colosseum/Strategies#Javelin Colossus). */
export const SAND_MAX_HIT = 15;
export const SAND_TICKS = 2;

/**
 * A pool of molten sand from a sky javelin (Reentry) or an explosion (Volatility III). [permanent] pools
 * outlast the wave; the rest go when it ends. They only burn while there is something left to fight.
 */
export class MoltenSand extends Entity {
    constructor(
        region: Region,
        location: Location,
        readonly permanent: boolean,
    ) {
        super(region, location);
    }

    get collisionType() {
        return CollisionType.NONE;
    }

    get lineOfSight() {
        return LineOfSightMask.NONE;
    }

    get drawOutline() {
        return false;
    }

    get color() {
        return "#ff8800";
    }

    get size() {
        return 1;
    }

    tick() {
        const player = Trainer.player;
        if (!player || player.dying >= 0) return;
        if (player.location.x !== this.location.x || player.location.y !== this.location.y) return;
        if (!hostOf(this.region)?.sandBurns()) return;
        const damage = 1 + Math.floor(Random.get() * SAND_MAX_HIT);
        player.addProjectile(new Projectile(null, damage, player, player, "typeless", { setDelay: 0, source: "Molten sand" } as ProjectileOptions));
    }

    create3dModel() {
        return CacheRenderModel.forRenderable(this, CacheRenderReferences.asset(`loc-${gv("loc.colosseum_molten_pool_1")}`));
    }
}
