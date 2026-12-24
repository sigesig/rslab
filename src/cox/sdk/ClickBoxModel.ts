import type { Model } from "osrs-sdk";
import * as THREE from "three";

/** Where the invisible box you click stands, in tiles from its npc's south-west corner. */
export interface ClickBox {
    width: number;
    depth: number;
    height: number;
    east?: number;
    north?: number;
}

type At = Parameters<Model["draw"]>[3];

/** Something to click that draws nothing: scenery the map already draws (map scenery can't be clicked). */
export class ClickBoxModel implements Model {
    private readonly mesh: THREE.Mesh;

    constructor(
        private readonly box: ClickBox,
        unit: object,
    ) {
        this.mesh = new THREE.Mesh(new THREE.BoxGeometry(box.width, box.height, box.depth));
        this.mesh.visible = false;
        this.mesh.userData.clickable = true;
        this.mesh.userData.unit = unit;
    }

    draw(scene: THREE.Scene, _clockDelta: number, _tickPercent: number, at: At) {
        if (this.mesh.parent !== scene) scene.add(this.mesh);
        const { width, depth, height, east = 0, north = 0 } = this.box;
        this.mesh.position.set(at.x + east + width / 2, at.z + height / 2, at.y - north - depth / 2);
        this.mesh.updateMatrixWorld();
    }

    destroy(scene: THREE.Scene) {
        scene.remove(this.mesh);
        this.mesh.geometry.dispose();
    }

    getWorldPosition() {
        return this.mesh.getWorldPosition(new THREE.Vector3());
    }

    async preload() {}
}
