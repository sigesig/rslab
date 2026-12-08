import { CacheRenderSceneModel, CollisionType, Entity, LineOfSightMask, Model } from "osrs-sdk";

/** Cache-compiled terrain and scenery (`region:<id>` or `room:<name>`), drawn under the trainer grid. */
export class RegionScene extends Entity {
    constructor(
        region: ConstructorParameters<typeof Entity>[0],
        private readonly sceneId: string,
        private readonly elevation = 0,
    ) {
        super(region, { x: 0, y: 0 });
    }

    override get collisionType() {
        return CollisionType.NONE;
    }

    override get lineOfSight() {
        return LineOfSightMask.NONE;
    }

    override get drawOutline() {
        return false;
    }

    override get color() {
        return "#222222";
    }

    override draw() {}

    /** The scene carries its own floor heights, so it must not be lifted by the floor under its origin. */
    override getPerceivedLocation() {
        return { ...this.location, z: 0 };
    }

    override getPerceivedRotation() {
        return -Math.PI / 2;
    }

    override create3dModel(): Model {
        return new CacheRenderSceneModel(this.sceneId, {
            elevation: this.elevation,
            originOffset: { x: 0, y: 0 },
        });
    }
}
