export interface Tile {
    readonly x: number;
    readonly z: number;
}

export const tile = (x: number, z: number): Tile => ({ x, z });

export const tileKey = (t: Tile): string => `${t.x},${t.z}`;

export const sameTile = (a: Tile, b: Tile): boolean => a.x === b.x && a.z === b.z;

export const chebyshev = (a: Tile, b: Tile): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));

export const translate = (t: Tile, dx: number, dz: number): Tile => ({ x: t.x + dx, z: t.z + dz });
