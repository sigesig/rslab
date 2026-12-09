import * as THREE from "three";
import { CacheRenderSceneModel, CollisionType, Entity, LineOfSightMask } from "osrs-sdk";
import type { Location3, Model } from "osrs-sdk";
import { SCENES } from "../../site/scenes";
import { MAZE_TILES, MazeRoom, ROOM_TILES } from "./maze";

/**
 * One template room's cache scene, turned and moved to its place in the maze. A cache scene is built
 * where its tiles stand in their own map square; the pivot puts the template's centre on the maze
 * room's centre and turns it a quarter clockwise per rotation (clockwise from above is -y in three.js,
 * whose x and z are the trainer's x and y).
 */
class TurnedSceneModel extends CacheRenderSceneModel {
    private readonly pivot = new THREE.Group();

    constructor(
        sceneId: string,
        private readonly from: { x: number; z: number },
        private readonly to: { x: number; z: number },
        private readonly turns: number,
    ) {
        super(sceneId);
    }

    override draw(scene: THREE.Scene, clockDelta: number, tickPercent: number, _location: Location3, angle: number, pitch: number, visible: boolean, offsets: Location3[]) {
        if (this.pivot.parent !== scene) scene.add(this.pivot);
        this.pivot.position.set(this.to.x, 0, this.to.z);
        this.pivot.rotation.y = (-this.turns * Math.PI) / 2;
        this.pivot.visible = visible;
        super.draw(this.pivot as unknown as THREE.Scene, clockDelta, tickPercent, { x: -this.from.x, y: -this.from.z, z: 0 }, angle, pitch, visible, offsets);
    }

    override destroy(scene: THREE.Scene) {
        super.destroy(this.pivot as unknown as THREE.Scene);
        scene.remove(this.pivot);
    }
}

/** A lit room of the maze: its template's terrain and scenery, drawn under the trainer grid. */
export class MazeRoomScene extends Entity {
    constructor(
        region: ConstructorParameters<typeof Entity>[0],
        private readonly room: MazeRoom,
        private readonly sceneName: string,
    ) {
        super(region, { x: room.x * ROOM_TILES, y: MAZE_TILES - 1 - room.z * ROOM_TILES });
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

    override draw() {}

    override getPerceivedLocation() {
        return { ...this.location, z: 0 };
    }

    override create3dModel(): Model {
        const source = SCENES[this.sceneName];
        // Centres in three.js units: a trainer tile (x, y) spans x..x+1 and y-1..y.
        const from = { x: source.x + ROOM_TILES / 2, z: 63 - source.y - ROOM_TILES / 2 };
        const to = { x: this.room.x * ROOM_TILES + ROOM_TILES / 2, z: MAZE_TILES - 1 - this.room.z * ROOM_TILES - ROOM_TILES / 2 };
        return new TurnedSceneModel(`room:${this.sceneName}`, from, to, this.room.rotation);
    }
}
