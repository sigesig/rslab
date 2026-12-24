import { Tile } from "../../core/tile.js";

export type Side = "east" | "west";
/** Where the head looks, named after its cache animations: "left" is the left (melee) claw's side of the room. */
export type Zone = "left" | "front" | "right";

/** The combat floor in the room's own local coordinates (the same 64x64 grid the server uses). */
export const OLM_ARENA = { minX: 28, maxX: 37, minZ: 35, maxZ: 52, centreZ: 44, entranceZ: 34, entranceMinX: 31, entranceMaxX: 34 } as const;

const CORNER_ROCK: Tile = { x: 37, z: 52 };

/** The floor: ten columns by eighteen rows without the rock in the north east corner, plus the four entrance tiles. */
export function isOlmFloor(t: Tile): boolean {
    if (t.z === OLM_ARENA.entranceZ) return t.x >= OLM_ARENA.entranceMinX && t.x <= OLM_ARENA.entranceMaxX;
    if (t.x < OLM_ARENA.minX || t.x > OLM_ARENA.maxX || t.z < OLM_ARENA.minZ || t.z > OLM_ARENA.maxZ) return false;
    return t.x !== CORNER_ROCK.x || t.z !== CORNER_ROCK.z;
}

/** Rows from the middle of the room towards the left (melee) claw; negative towards the right (mage) claw. */
export const towardsLeftClaw = (side: Side, t: Tile): number => (side === "east" ? OLM_ARENA.centreZ - t.z : t.z - OLM_ARENA.centreZ);

const FRONT_REACH = 5;

/** The three views overlap: the middle one reaches five rows either way, the side ones everything from the middle row on. */
export function inView(zone: Zone, side: Side, t: Tile): boolean {
    if (!isOlmFloor(t)) return false;
    const s = towardsLeftClaw(side, t);
    if (zone === "front") return Math.abs(s) <= FRONT_REACH;
    return zone === "left" ? s >= 0 : s <= 0;
}

/** The floor tile column the head's shots leave from: beside the wall, two rows towards the side it faces. */
export function mouthTile(side: Side, zone: Zone): Tile {
    const s = zone === "front" ? 0 : zone === "left" ? MOUTH_TURN : -MOUTH_TURN;
    return side === "east"
        ? { x: OLM_ARENA.maxX + 1, z: OLM_ARENA.centreZ - s }
        : { x: OLM_ARENA.minX - 1, z: OLM_ARENA.centreZ + s };
}

const MOUTH_TURN = 2;
const ROW = OLM_ARENA.maxX - OLM_ARENA.minX + 1;
/** Olm aims at the floor by index, row by row from the south: 0 to 170, so never the entrance or most of the last row. */
export const LAST_FLOOR_INDEX = 170;

export const floorTile = (index: number): Tile => ({ x: OLM_ARENA.minX + (index % ROW), z: OLM_ARENA.minZ + Math.floor(index / ROW) });

/** The floor indices the head aims at from [mouth]: the rows it faces. */
export function facedFloor(mouth: Tile): readonly [number, number] {
    if (mouth.z < OLM_ARENA.centreZ) return [0, 100];
    if (mouth.z > OLM_ARENA.centreZ) return [90, LAST_FLOOR_INDEX];
    return [40, 150];
}

/** [count] tiles over the floor indices [from, to], one at random in each equal stretch, so they spread out. */
export function spreadTiles([from, to]: readonly [number, number], count: number, nextInt: (bound: number) => number): Tile[] {
    const stride = Math.ceil((to - from) / count);
    return Array.from({ length: count }, (_, k) => {
        const first = from + k * stride;
        const last = Math.min(first + stride - 1, to);
        return floorTile(first + nextInt(last - first + 1));
    });
}

/** Both fire wall rows need floor and must be in the head's view, else the cast is wasted (a "flame skip"). */
export const fireWallFits = (zone: Zone, side: Side, t: Tile): boolean =>
    t.z > OLM_ARENA.minZ &&
    t.z < OLM_ARENA.maxZ - 1 &&
    [t.z - 1, t.z + 1].every((z) => inView(zone, side, { x: OLM_ARENA.minX, z }));
