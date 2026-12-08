import { Region } from "osrs-sdk";
import { COLLISION } from "../../generated/collision";

/** Tiles outside the room's rectangle are solid: the room is all there is. */
const MAP_FULL = 1;

/**
 * Loads a room's cache collision into the region, in trainer coordinates (y = 63 - cache y).
 * [seeThrough] tiles (trainer coordinates) keep their movement flags but stop blocking projectiles.
 */
export function applyRoomCollision(
    region: Region,
    room: keyof typeof COLLISION,
    seeThrough: (x: number, y: number) => boolean = () => false,
): Uint8Array | null {
    const data = COLLISION[room];
    const width = region.width;
    const move = new Uint8Array(width * region.height).fill(MAP_FULL);
    const los = new Uint8Array(width * region.height).fill(MAP_FULL);
    const fill = (grid: Uint8Array, rows: string[]) =>
        rows.forEach((row, dy) => {
            for (let dx = 0; dx < row.length; dx++) {
                const x = data.x + dx;
                const y = 63 - (data.y + dy);
                grid[y * width + x] = parseInt(row[dx], 32);
            }
        });
    fill(move, data.move);
    fill(los, data.los);
    for (let i = 0; i < los.length; i++) if (los[i] && seeThrough(i % width, Math.floor(i / width))) los[i] = 0;
    region.setMapCollision(move, los);
    if (!data.swim) return null;
    const swim = new Uint8Array(width * region.height);
    fill(swim, data.swim);
    return swim;
}
