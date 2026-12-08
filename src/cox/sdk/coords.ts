import type { Location } from "osrs-sdk";
import { Tile } from "../../core/tile";

/** Region-local cache coordinates (z north) to trainer coordinates (y south) and back. */
export const REGION_SIZE = 64;

export const toTrainer = (t: Tile): Location => ({ x: t.x, y: REGION_SIZE - 1 - t.z });

export const toSim = (l: Location): Tile => ({ x: l.x, z: REGION_SIZE - 1 - l.y });
