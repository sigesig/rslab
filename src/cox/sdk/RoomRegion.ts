import { CardinalDirection, Player, Region, Settings } from "osrs-sdk";
import type { Loadout, Location } from "osrs-sdk";
import { Tile } from "../../core/tile";
import type { TileFrame } from "../../core/tilePacks";
import { randomSeed } from "../../core/rng";
import { SCENES } from "../../site/scenes";
import { chat } from "../../app/chat";
import { toTrainer } from "./coords";
import { RegionScene } from "./RegionScene";
import { applyRoomCollision } from "./mapCollision";
import { COLLISION } from "../../generated/collision";

function frameOfScene(room: string): TileFrame {
    const scene = SCENES[room];
    return { region: scene.id, planes: scene.planes ?? [scene.plane], stitched: scene.stitched };
}

/**
 * One room (raid room or boss arena, see SCENES) as a trainer region: the room's cache scene and collision on the 64x64 grid of
 * its map region, the player at the entrance, and whatever the room's controller adds.
 */
export abstract class RoomRegion extends Region {
    seed = randomSeed();
    /** Tiles (trainer coordinates, y * 64 + x) that only water blocks, or null for a dry room. */
    swim: Uint8Array | null = null;

    constructor(
        loadouts: Loadout[],
        readonly room: string,
        private readonly title: string,
    ) {
        super(loadouts);
    }

    /** Region-local sim tile (x east, z north) where the player starts. */
    protected abstract get start(): Tile;

    protected abstract setup(player: Player): void;

    /** Runs after the engine has put the picked loadout on the player, which replaces anything [setup] gave them. */
    protected afterLoadout(player: Player): void {}

    override reset(startWorld = true) {
        const reset = super.reset(startWorld);
        this.afterLoadout(reset.player);
        return reset;
    }

    /** Tiles (trainer coordinates) whose scenery the room's content lets projectiles pass over. */
    protected seeThrough(x: number, y: number): boolean {
        return false;
    }

    /** A tile given relative to the room's south-west corner, as the server's room tables give it. */
    protected roomTile(x: number, z: number): Tile {
        return { x: SCENES[this.room].x + x, z: SCENES[this.room].y + z };
    }

    /** Whether a [size] swimmer can't stand with its south-west corner at ([x], [y]). */
    swimBlocked(x: number, y: number, size: number): boolean {
        for (let xx = x; xx < x + size; xx++)
            for (let yy = y; yy > y - size; yy--) {
                if (xx < 0 || yy < 0 || xx >= this.width || yy >= this.height) return true;
                if (this.mapFlags(xx, yy) & Region.MAP_FULL && !this.swim?.[yy * this.width + xx]) return true;
            }
        return false;
    }

    getName() {
        return this.title;
    }

    /** Where this room's grid sits on the map, for RuneLite tile marker packs. */
    get tileFrame(): TileFrame {
        return frameOfScene(this.groundRoom);
    }

    /** Every grid this region can show, so packs for a scene it swaps to later are ready there. */
    get tileFrames(): TileFrame[] {
        return this.groundRooms.map(frameOfScene);
    }

    /** The room whose floor the 3D view stands units on (a region that swaps scenes in place overrides it). */
    protected get groundRoom(): string {
        return this.room;
    }

    /** Every room [groundRoom] can be. */
    protected get groundRooms(): readonly string[] {
        return [this.room];
    }

    /** The cache floor's height under a trainer-space point, between its tile corners, a bridge's own floor on a bridged tile (3D view only; the reader's heights grow upwards, like the scene's). */
    override groundHeight(x: number, y: number): number {
        const data = COLLISION[this.groundRoom];
        if (!data?.ground || !Settings.use3dView) return 0;
        const gx = x - data.x;
        const gz = 63 - y - data.y;
        const x0 = Math.floor(gx);
        const z0 = Math.floor(gz);
        const grid = data.upper?.bridge[z0]?.[x0] === "1" ? data.upper.ground : data.ground;
        const corner = (cx: number, cz: number) => {
            const row = grid[Math.max(0, Math.min(grid.length - 1, cz))];
            return row[Math.max(0, Math.min(row.length - 1, cx))];
        };
        const fx = gx - x0;
        const fz = gz - z0;
        const south = corner(x0, z0) * (1 - fx) + corner(x0 + 1, z0) * fx;
        const north = corner(x0, z0 + 1) * (1 - fx) + corner(x0 + 1, z0 + 1) * fx;
        return (south * (1 - fz) + north * fz) / 128;
    }

    get width() {
        return 64;
    }

    get height() {
        return 64;
    }

    get initialFacing() {
        return CardinalDirection.NORTH;
    }

    drawDefaultFloor() {
        return !Settings.use3dView;
    }

    /** The player for this room; a room may draw a body under the gear (boss-kit KitPlayer). */
    protected makePlayer(location: Location): Player {
        return new Player(this, location);
    }

    initialiseRegion() {
        chat.clear();
        const player = this.makePlayer(toTrainer(this.start));
        this.addPlayer(player);
        this.swim = applyRoomCollision(this, this.room, (x, y) => this.seeThrough(x, y));
        if (Settings.use3dView) this.addEntity(new RegionScene(this, `room:${this.room}`));
        this.setup(player);
        return { player };
    }
}
