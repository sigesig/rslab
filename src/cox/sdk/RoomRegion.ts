import { CardinalDirection, Player, Region, Settings } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";
import { Tile } from "../../core/tile";
import { ROOMS, RoomName } from "../data/rooms";
import { chat } from "../../app/chat";
import { toTrainer } from "./coords";
import { RegionScene } from "./RegionScene";
import { applyRoomCollision } from "./mapCollision";

/**
 * One raid room as a trainer region: the room's cache scene and collision on the 64x64 grid of
 * its map region, the player at the entrance, and whatever the room's controller adds.
 */
export abstract class RoomRegion extends Region {
    seed = Date.now() >>> 0;
    /** Tiles (trainer coordinates, y * 64 + x) that only water blocks, or null for a dry room. */
    swim: Uint8Array | null = null;

    constructor(
        loadouts: Loadout[],
        readonly room: RoomName,
        private readonly title: string,
    ) {
        super(loadouts);
    }

    /** Region-local sim tile (x east, z north) where the player starts. */
    protected abstract get start(): Tile;

    protected abstract setup(player: Player): void;

    /** Tiles (trainer coordinates) whose scenery the room's content lets projectiles pass over. */
    protected seeThrough(x: number, y: number): boolean {
        return false;
    }

    /** A tile given relative to the room's south-west corner, as the server's room tables give it. */
    protected roomTile(x: number, z: number): Tile {
        return { x: ROOMS[this.room].x + x, z: ROOMS[this.room].y + z };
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

    initialiseRegion() {
        chat.clear();
        const player = new Player(this, toTrainer(this.start));
        this.addPlayer(player);
        this.swim = applyRoomCollision(this, this.room, (x, y) => this.seeThrough(x, y));
        if (Settings.use3dView) this.addEntity(new RegionScene(this, `room:${this.room}`));
        this.setup(player);
        return { player };
    }
}
