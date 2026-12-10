import type { Location } from "osrs-sdk";
import { Tile } from "../../core/tile";

/** Region-local cache coordinates (z north) to trainer coordinates (y south) and back. */
export const REGION_SIZE = 64;

export const toTrainer = (t: Tile): Location => ({ x: t.x, y: REGION_SIZE - 1 - t.z });

export const toSim = (l: Location): Tile => ({ x: l.x, z: REGION_SIZE - 1 - l.y });

/**
 * A loc orientation (0-3, a quarter turn clockwise each) as a unit rotation. Unit rotation -PI/2 draws a cache
 * model as the cache has it, so orientation 0 is -PI/2, not 0. A diagonal (shape 11) loc turns a further eighth.
 */
export const locFacing = (ori: number, diagonal = false): number => -Math.PI / 2 - (ori * Math.PI) / 2 - (diagonal ? Math.PI / 4 : 0);

export type Side = "north" | "east" | "south" | "west";

/** The side a front-only loc (access flags open on its south at orientation 0) is used from; it turns with the loc. */
export const locFront = (ori: number): Side => (["south", "west", "north", "east"] as const)[((ori % 4) + 4) % 4];
