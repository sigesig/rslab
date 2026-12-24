/**
 * The Inferno's projectiles as the game sends them (recorded timings by Scim.GG, MIT:
 * docs/encounters/inferno-facts-spec.md and zuk-facts-spec.md). Cycles are 20 ms, 30 a tick.
 * A shot is due on `end + perTile * distance` cycles, the distance counted from one tile of the attacker
 * ([from], off its south-west tile) to the target's tile, and its hit lands on the tick that falls in.
 */
export interface ShotShape {
    start: number;
    end: number;
    perTile: number;
    /** Tiles east and north of the attacker's south-west tile. */
    from: number;
    /** Heights in cache units (128 a tile), launch angle in 1/256ths of a turn, and how far out it appears. */
    heights: readonly [number, number];
    angle: number;
    progress: number;
}

export const SHOTS = {
    bat: { start: 10, end: 32, perTile: 8, from: 0, heights: [200, 124], angle: 16, progress: 128 },
    blobRanged: { start: 10, end: 32, perTile: 8, from: 1, heights: [160, 124], angle: 16, progress: 32 },
    blobMagic: { start: 28, end: 28, perTile: 8, from: 1, heights: [160, 124], angle: 16, progress: 32 },
    babyRanged: { start: 10, end: 32, perTile: 8, from: 0, heights: [80, 124], angle: 16, progress: 32 },
    babyMagic: { start: 28, end: 28, perTile: 8, from: 0, heights: [80, 124], angle: 16, progress: 32 },
    ranger: { start: 60, end: 46, perTile: 8, from: 1, heights: [256, 124], angle: 16, progress: 0 },
    mager: { start: 28, end: 28, perTile: 8, from: 2, heights: [400, 124], angle: 0, progress: 32 },
    jadMagic: { start: 2, end: 2, perTile: 8, from: 2, heights: [512, 124], angle: 16, progress: 32 },
    zuk: { start: 50, end: 16, perTile: 10, from: 3, heights: [390, 124], angle: 0, progress: 128 },
} as const satisfies Record<string, ShotShape>;

interface Tile {
    x: number;
    y: number;
}

export interface ShotTiming {
    start: number;
    end: number;
    /** Ticks from the attack to the hit; 0 = the same tick. */
    hitTicks: number;
}

/** Timing of a shot between two tiles; y counts southward, so an attacker's body lies at lower y. */
export function shotTiming(shape: ShotShape, attacker: Tile, target: Tile): ShotTiming {
    const distance = Math.max(Math.abs(target.x - (attacker.x + shape.from)), Math.abs(target.y - (attacker.y - shape.from)));
    const end = shape.end + shape.perTile * distance;
    return { start: Math.min(shape.start, end - 1), end, hitTicks: Math.floor(end / 30) };
}
