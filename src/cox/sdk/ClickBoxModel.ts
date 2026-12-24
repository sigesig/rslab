import * as THREE from "three";
import type { Location3, Model, Renderable } from "osrs-sdk";

/** Draws nothing but can be clicked: for something the room's scenery already draws, which the engine never clicks. */
export class ClickBoxModel implements Model {
    private readonly mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;

    constructor(
        owner: Renderable,
        private readonly tiles: number,
        private readonly height: number,
    ) {
        this.mesh = new THREE.Mesh(new THREE.BoxGeometry(tiles, height, tiles), new THREE.MeshBasicMaterial({ visible: false }));
        this.mesh.userData.clickable = owner.selectable;
        this.mesh.userData.unit = owner;
    }

    draw(scene: THREE.Scene, _clockDelta: number, _tickPercent: number, { x, y, z }: Location3) {
        if (this.mesh.parent !== scene) scene.add(this.mesh);
        this.mesh.position.set(x + this.tiles / 2, z + this.height / 2, y - this.tiles / 2);
    }

    destroy(scene: THREE.Scene) {
        scene.remove(this.mesh);
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
    }

    getWorldPosition() {
        return this.mesh.getWorldPosition(new THREE.Vector3());
    }

    async preload() {}
}
