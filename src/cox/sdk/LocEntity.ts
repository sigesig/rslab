import {
    CacheRenderModel,
    CacheRenderReference,
    CacheRenderReferences,
    CollisionType,
    Entity,
    LineOfSightMask,
    Location,
    Region,
} from "osrs-sdk";

/** A cache location (loc) drawn from its extracted model, such as an acid pool or crystal bomb. */
export class LocEntity extends Entity {
    constructor(
        region: Region,
        location: Location,
        private readonly reference: CacheRenderReference,
        private readonly locSize = 1,
    ) {
        super(region, location);
    }

    override get size() {
        return this.locSize;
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
        return "#3b7a2a";
    }

    get animationIndex() {
        return 0;
    }

    override create3dModel() {
        return CacheRenderModel.forRenderable(this, this.reference);
    }

    static loc(region: Region, location: Location, locId: number, size = 1) {
        return new LocEntity(region, location, CacheRenderReferences.asset(`loc-${locId}`), size);
    }

    static npc(region: Region, location: Location, npcId: number, size = 1) {
        return new LocEntity(region, location, CacheRenderReferences.npc(npcId), size);
    }

    remove() {
        this.dying = 0;
        this.region.removeEntity(this);
    }
}
