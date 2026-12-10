import { ROOMS as RAID_ROOMS } from "../cox/data/rooms";

/** A scene cut from the cache: region id, plane(s) and tile rectangle in region-local cache coordinates (y north). */
export interface SceneRoom {
    id: number;
    plane: number;
    planes?: readonly number[];
    x: number;
    y: number;
    width: number;
    height: number;
    /** A 64x64 window starting halfway up region (x, y - 128), stitched by scripts/reader. */
    stitched?: boolean;
    /** Water locs that swimming npcs cross. */
    swim?: readonly string[];
}

const bossRooms = import.meta.webpackContext("../bosses", { recursive: true, regExp: /^\.\/[^/]+\/rooms\.ts$/ });

/** Every room a RoomRegion can stand in: the raid rooms plus each src/bosses/<key>/rooms.ts. */
export const SCENES: Record<string, SceneRoom> = Object.assign(
    {},
    RAID_ROOMS,
    ...bossRooms.keys().map((path) => bossRooms<{ ROOMS: Record<string, SceneRoom> }>(path).ROOMS),
);
