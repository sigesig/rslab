import { Rng } from "../../core/rng.js";
import type { TemplateKind } from "./rooms.js";

/**
 * The Gauntlet's maze, ported from the server's GauntletLayout, RoomSlots and RoomContents: a 7x7 grid
 * of 16x16 rooms around the boss room, the start room beside it, every other room a rotated copy of
 * one of four templates of its kind, filled with resource nodes and monsters when it is first lit.
 */
export const GRID = 7;
export const ROOM_TILES = 16;
export const BOSS_X = 3;
export const BOSS_Z = 3;
export const VARIANTS = 4;
export const MAZE_TILES = GRID * ROOM_TILES;

export const index = (x: number, z: number) => z * GRID + x;
export const BOSS_INDEX = index(BOSS_X, BOSS_Z);

export interface MazeRoom {
    x: number;
    z: number;
    kind: TemplateKind;
    variant: number;
    /** Clockwise quarter turns of the template (server RegionRotations). */
    rotation: number;
    index: number;
}

export interface Layout {
    startIndex: number;
    rooms: MazeRoom[];
}

const START_CANDIDATES = [index(BOSS_X, BOSS_Z - 1), index(BOSS_X - 1, BOSS_Z), index(BOSS_X + 1, BOSS_Z), index(BOSS_X, BOSS_Z + 1)];

export function kindAt(x: number, z: number): TemplateKind {
    const edgeX = x === 0 || x === GRID - 1;
    const edgeZ = z === 0 || z === GRID - 1;
    return edgeX && edgeZ ? "corner" : edgeX || edgeZ ? "edge" : "middle";
}

/** The boss and start templates assume the start room is north of the boss room; each turn moves it a side clockwise. */
export function bossFacingRotation(startIndex: number): number {
    switch (startIndex) {
        case index(BOSS_X, BOSS_Z + 1):
            return 0;
        case index(BOSS_X + 1, BOSS_Z):
            return 1;
        case index(BOSS_X, BOSS_Z - 1):
            return 2;
        case index(BOSS_X - 1, BOSS_Z):
            return 3;
    }
    throw new Error("Start room must neighbour the boss room.");
}

/** Edge and corner templates have their outer wall north (and east, for corners); this turns it outwards. */
export function outwardRotation(x: number, z: number): number {
    const last = GRID - 1;
    if (x === last && z === last) return 0;
    if (x === 0 && z === last) return 3;
    if (x === 0 && z === 0) return 2;
    if (x === last && z === 0) return 1;
    if (x === 0) return 3;
    if (x === last) return 1;
    if (z === 0) return 2;
    return 0;
}

export function generateLayout(rng: Rng, startIndex = START_CANDIDATES[rng.nextInt(START_CANDIDATES.length)]): Layout {
    if (!START_CANDIDATES.includes(startIndex)) throw new Error("Start room must neighbour the boss room.");
    const facing = bossFacingRotation(startIndex);
    const rooms: MazeRoom[] = [];
    for (let i = 0; i < GRID * GRID; i++) {
        const x = i % GRID;
        const z = Math.floor(i / GRID);
        if (i === BOSS_INDEX) rooms.push({ x, z, kind: "boss", variant: 0, rotation: facing, index: i });
        else if (i === startIndex) rooms.push({ x, z, kind: "start", variant: 0, rotation: facing, index: i });
        else {
            const kind = kindAt(x, z);
            const rotation = kind === "middle" ? rng.nextInt(4) : outwardRotation(x, z);
            rooms.push({ x, z, kind, variant: rng.nextInt(VARIANTS), rotation, index: i });
        }
    }
    return { startIndex, rooms };
}

/** A template tile ([x], [z] from its south-west corner) after [rotation] clockwise turns of a [w] x [l] grid. */
export function rotate(rotation: number, x: number, z: number, w = ROOM_TILES, l = ROOM_TILES): { x: number; z: number } {
    switch (rotation & 3) {
        case 1:
            return { x: z, z: w - 1 - x };
        case 2:
            return { x: w - 1 - x, z: l - 1 - z };
        case 3:
            return { x: l - 1 - z, z: x };
        default:
            return { x, z };
    }
}

/** Maze tile (x east, z north from the maze's south-west corner) of a [size] footprint at template tile ([x], [z]). */
export function mazeTile(room: MazeRoom, x: number, z: number, size = 1): { x: number; z: number } {
    const a = rotate(room.rotation, x, z);
    const b = rotate(room.rotation, x + size - 1, z + size - 1);
    return { x: room.x * ROOM_TILES + Math.min(a.x, b.x), z: room.z * ROOM_TILES + Math.min(a.z, b.z) };
}

/** A collision flag turned [turns] quarters clockwise: the wall on its north side moves east, east south, and so on. */
export function turnWalls(flags: number, turns: number): number {
    let walls = flags & 30;
    for (let i = 0; i < (turns & 3); i++) walls = ((walls << 1) | (walls >> 3)) & 30;
    return (flags & 1) | walls;
}

/** A template loc ([w] x [l] tiles before its own turn [ori]) after the room's [rotation]: its room-local south-west tile, size and turn. */
export function turnLoc(rotation: number, loc: { x: number; z: number; w: number; l: number; ori: number }) {
    const [w, l] = loc.ori & 1 ? [loc.l, loc.w] : [loc.w, loc.l];
    const a = rotate(rotation, loc.x, loc.z);
    const b = rotate(rotation, loc.x + w - 1, loc.z + l - 1);
    const [tw, tl] = rotation & 1 ? [l, w] : [w, l];
    return { x: Math.min(a.x, b.x), z: Math.min(a.z, b.z), w: tw, l: tl, ori: (loc.ori + rotation) & 3 };
}

export type Edge = "west" | "east" | "south" | "north";
export const EDGES: Record<Edge, { dx: number; dz: number }> = {
    west: { dx: -1, dz: 0 },
    east: { dx: 1, dz: 0 },
    south: { dx: 0, dz: -1 },
    north: { dx: 0, dz: 1 },
};

/** The room edge nearest a maze tile (server GauntletLighting.edgeOf). */
export function edgeOf(x: number, z: number): Edge {
    const lx = x % ROOM_TILES;
    const lz = z % ROOM_TILES;
    const sides: [number, Edge][] = [
        [lx, "west"],
        [ROOM_TILES - 1 - lx, "east"],
        [lz, "south"],
        [ROOM_TILES - 1 - lz, "north"],
    ];
    return sides.reduce((best, side) => (side[0] < best[0] ? side : best))[1];
}

export function neighbour(layout: Layout, room: MazeRoom, edge: Edge): MazeRoom | null {
    const x = room.x + EDGES[edge].dx;
    const z = room.z + EDGES[edge].dz;
    if (x < 0 || z < 0 || x >= GRID || z >= GRID) return null;
    return layout.rooms[index(x, z)];
}

export function roomAt(layout: Layout, x: number, z: number): MazeRoom | null {
    const rx = Math.floor(x / ROOM_TILES);
    const rz = Math.floor(z / ROOM_TILES);
    if (rx < 0 || rz < 0 || rx >= GRID || rz >= GRID) return null;
    return layout.rooms[index(rx, rz)];
}

export type ResourceKind = "deposit" | "phren" | "fishing" | "grym" | "linum";
export const RESOURCE_KINDS: readonly ResourceKind[] = ["deposit", "phren", "fishing", "grym", "linum"];

/** Gathers each node gives before it is spent (server GauntletContents.CHARGES, wiki). */
export const CHARGES: Record<ResourceKind, number> = { deposit: 3, phren: 3, linum: 3, grym: 1, fishing: 4 };
export const RESOURCE_SIZE: Record<ResourceKind, number> = { deposit: 1, phren: 1, linum: 1, grym: 1, fishing: 2 };

export type MonsterKind = "rat" | "spider" | "bat" | "unicorn" | "scorpion" | "wolf" | "bear" | "dragon" | "dark_beast";
export const WEAK: readonly MonsterKind[] = ["rat", "spider", "bat"];
export const STRONG: readonly MonsterKind[] = ["unicorn", "scorpion", "wolf"];
export const DEMI: readonly MonsterKind[] = ["bear", "dragon", "dark_beast"];
export type Tier = "weak" | "strong" | "demi";
export const tierOf = (kind: MonsterKind): Tier => (WEAK.includes(kind) ? "weak" : STRONG.includes(kind) ? "strong" : "demi");

export interface Tile {
    x: number;
    z: number;
}

type Slots = Partial<Record<ResourceKind, readonly Tile[]>>;

const T = (...pairs: [number, number][]): Tile[] => pairs.map(([x, z]) => ({ x, z }));

/** Where each template variant can hold nodes and monsters (server dbtable gauntlet_room_slots). */
const SLOT_ROWS: { kind: TemplateKind; variant: number; slots: Slots }[] = [
    {
        kind: "middle",
        variant: 0,
        slots: {
            deposit: T([13, 3], [3, 3], [8, 6], [10, 11], [10, 5], [2, 12], [2, 2], [3, 13], [4, 11]),
            phren: T([13, 3], [2, 12], [3, 13], [3, 3], [8, 6], [0, 1], [10, 5], [11, 10], [12, 12], [12, 2], [13, 13], [15, 2], [2, 2], [5, 4]),
            fishing: T([11, 10], [12, 12], [10, 5], [12, 2], [15, 2], [2, 12], [3, 13], [3, 3], [4, 11], [4, 5], [7, 5], [8, 6]),
            grym: T([12, 2], [2, 2], [3, 13], [5, 10], [10, 5], [12, 12], [15, 2], [2, 12], [4, 5], [7, 5], [8, 6]),
            linum: T([0, 1], [11, 10], [11, 4], [13, 13], [13, 3], [5, 4], [7, 5], [8, 6], [10, 11], [10, 5], [4, 11]),
        },
    },
    {
        kind: "middle",
        variant: 1,
        slots: {
            deposit: T([11, 10], [8, 11], [12, 12], [13, 13], [15, 11], [2, 12], [3, 13], [3, 3]),
            phren: T([11, 4], [12, 12], [12, 2], [2, 12], [3, 13], [8, 11], [15, 11]),
            fishing: T([12, 12], [2, 2], [8, 11], [11, 10], [11, 4], [13, 13], [13, 3], [3, 13], [5, 4]),
            grym: T([11, 4], [12, 2], [15, 11], [2, 12], [8, 11], [10, 11], [10, 5], [13, 3], [14, 12], [3, 13], [3, 3], [4, 11], [5, 10]),
            linum: T([2, 2], [5, 10], [5, 4], [10, 5], [11, 10], [13, 13], [13, 3], [4, 5], [8, 11], [9, 12]),
        },
    },
    {
        kind: "middle",
        variant: 2,
        slots: {
            deposit: T([11, 10], [11, 4], [11, 7], [4, 5], [5, 10], [5, 4], [12, 1], [13, 0], [13, 13], [13, 3], [3, 13], [3, 3], [4, 11]),
            phren: T([11, 10], [4, 11], [11, 7], [12, 12], [12, 2], [2, 2], [3, 13]),
            fishing: T([10, 5], [5, 10], [10, 6], [11, 10], [11, 4], [12, 12], [2, 12], [2, 2], [5, 4]),
            grym: T([13, 0], [10, 11], [11, 4], [12, 1], [12, 2], [3, 13], [3, 3]),
            linum: T([10, 11], [12, 1], [3, 13], [10, 6], [11, 10], [12, 12], [12, 2], [13, 0], [2, 12], [2, 2], [5, 4]),
        },
    },
    {
        kind: "middle",
        variant: 3,
        slots: {
            deposit: T([2, 12], [4, 12], [10, 11], [10, 6], [13, 11], [13, 2], [2, 11], [4, 11], [5, 13]),
            phren: T([10, 13], [12, 10], [12, 12], [3, 13], [4, 12], [9, 5], [10, 11], [11, 10], [13, 2], [14, 1], [2, 12], [3, 10], [5, 10]),
            fishing: T([11, 10], [11, 12], [12, 12], [14, 1], [2, 11], [2, 12], [3, 10], [4, 12]),
            grym: T([10, 6], [12, 12], [13, 11], [14, 1], [4, 11], [9, 5], [10, 13], [11, 10], [11, 12], [2, 11], [3, 10], [5, 10]),
            linum: T([10, 11], [10, 13], [13, 13], [13, 2], [2, 11], [5, 13], [11, 10], [11, 12], [12, 10], [14, 1], [4, 12], [5, 10], [9, 5]),
        },
    },
    {
        kind: "edge",
        variant: 0,
        slots: {
            deposit: T([10, 5], [11, 13], [11, 2], [12, 11], [11, 10], [11, 5], [12, 2], [12, 6], [3, 3]),
            phren: T([12, 1], [4, 12], [4, 5], [5, 4], [3, 10]),
            fishing: T([12, 11], [12, 12], [4, 12], [5, 4]),
            grym: T([11, 13], [11, 4], [3, 3], [5, 4]),
            linum: T([12, 11], [3, 3], [11, 4], [12, 1], [13, 3], [4, 12]),
        },
    },
    {
        kind: "edge",
        variant: 1,
        slots: {
            deposit: T([11, 1], [11, 4], [12, 7], [3, 13], [13, 12], [3, 15], [4, 11]),
            phren: T([11, 1], [3, 13], [4, 11], [10, 3], [11, 6], [12, 0], [13, 3], [2, 12], [4, 14], [5, 10]),
            fishing: T([12, 4], [12, 7], [13, 12], [11, 1]),
            grym: T([3, 15], [10, 12], [11, 1], [11, 4], [13, 12], [3, 8]),
            linum: T([10, 12], [10, 3], [11, 4], [11, 6], [12, 4], [12, 7], [3, 15], [4, 14], [9, 11]),
        },
    },
    {
        kind: "edge",
        variant: 2,
        slots: {
            deposit: T([10, 11], [11, 12], [11, 4], [6, 10], [6, 8]),
            phren: T([10, 3], [11, 12], [11, 4], [5, 7], [6, 10]),
            fishing: T([13, 11], [2, 1], [2, 13], [5, 5], [5, 7], [5, 9], [6, 10], [6, 6], [6, 8]),
            grym: T([13, 3], [10, 11], [11, 4], [6, 10], [6, 6], [6, 8]),
            linum: T([2, 15], [13, 11], [13, 3], [2, 1], [2, 13], [5, 5], [5, 7], [5, 9], [6, 6]),
        },
    },
    {
        kind: "edge",
        variant: 3,
        slots: {
            deposit: T([11, 9], [13, 13], [3, 13], [5, 9], [8, 4]),
            phren: T([13, 13], [5, 9], [8, 4]),
            fishing: T([11, 9], [13, 13], [3, 13], [8, 4]),
            grym: T([11, 10], [11, 9], [13, 14], [3, 13], [5, 9]),
            linum: T([0, 3], [10, 11], [11, 10], [11, 9], [12, 15], [13, 13], [13, 14], [3, 14], [4, 11], [5, 10], [8, 4]),
        },
    },
    {
        kind: "corner",
        variant: 0,
        slots: {
            deposit: T([13, 3], [3, 13], [4, 0], [4, 7]),
            phren: T([4, 4]),
            linum: T([13, 5], [3, 1], [4, 11], [10, 5], [11, 4], [4, 0], [5, 10]),
        },
    },
    { kind: "corner", variant: 1, slots: { linum: T([1, 3], [11, 4], [12, 13], [13, 3], [5, 1], [7, 4]) } },
    { kind: "corner", variant: 2, slots: { deposit: T([4, 11]), grym: T([2, 5]) } },
    { kind: "corner", variant: 3, slots: { fishing: T([0, 4], [11, 14], [4, 5]) } },
];

const SPARSE_TILES = 6;
const key = (t: Tile) => `${t.x},${t.z}`;
const distinct = (tiles: readonly Tile[]) => [...new Map(tiles.map((t) => [key(t), t])).values()];

export class TemplateSlots {
    readonly all: readonly Tile[];

    constructor(private readonly resources: Slots) {
        this.all = distinct(RESOURCE_KINDS.flatMap((kind) => resources[kind] ?? []));
    }

    of(kind: ResourceKind): readonly Tile[] {
        return this.resources[kind] ?? [];
    }
}

/** Slots per template; a template with fewer than six tiles borrows the union of its kind's (server fillSparse). */
export const SLOTS: ReadonlyMap<string, TemplateSlots> = (() => {
    const raw = new Map(SLOT_ROWS.map((row) => [`${row.kind}${row.variant}`, new TemplateSlots(row.slots)]));
    const out = new Map(raw);
    for (const kind of ["middle", "edge", "corner"] as const) {
        const ofKind = SLOT_ROWS.filter((row) => row.kind === kind).map((row) => raw.get(`${kind}${row.variant}`)!);
        const union = new TemplateSlots(Object.fromEntries(RESOURCE_KINDS.map((r) => [r, distinct(ofKind.flatMap((s) => s.of(r)))])));
        for (let variant = 0; variant < VARIANTS; variant++) {
            const existing = raw.get(`${kind}${variant}`);
            if (!existing || existing.all.length < SPARSE_TILES) out.set(`${kind}${variant}`, union);
        }
    }
    return out;
})();

export const slotsOf = (room: MazeRoom): TemplateSlots => SLOTS.get(`${room.kind}${room.variant}`) ?? new TemplateSlots({});

export interface ResourceSpawn {
    kind: ResourceKind;
    tile: Tile;
}
export interface MonsterSpawn {
    kind: MonsterKind;
    tile: Tile;
}
export interface RoomContents {
    resources: ResourceSpawn[];
    monsters: MonsterSpawn[];
}

const DEMI_CHANCE = 0.1;
const OBJECT_CHANCE = 0.75;
const NPC_ALONGSIDE_OBJECTS_CHANCE = 0.25;
const GRYM_CHANCE = 0.2;
const WEAK_CHANCE_INNER = 0.75;
const GUARANTEED_NODES = 3;
/** A resource room holds at most five nodes (wiki The Gauntlet; the server allows six). */
export const MAX_NODES = 5;
/** Weak monsters come one to three to a room (wiki Crystalline Rat; the server allows four). */
export const MAX_WEAK = 3;
/** Template tile a demi-boss stands on. */
export const DEMI_TILE: Tile = { x: 7, z: 7 };
const DEPLETING: readonly ResourceKind[] = ["deposit", "phren", "linum", "fishing"];
/** The rooms straight out from the boss on each side always hold a demi-boss (wiki, July 2026). */
const DEMI_CELLS = [index(3, 0), index(6, 3), index(3, 6), index(0, 3)];

type Guarantee = { nodes: ResourceKind } | "weak" | null;

class Builder {
    readonly resources: ResourceSpawn[] = [];
    readonly monsters: MonsterSpawn[] = [];

    constructor(
        readonly slots: TemplateSlots,
        private readonly rng: Rng,
    ) {}

    private free(candidates: readonly Tile[]): Tile | null {
        const taken = [...this.resources.map((r) => r.tile), ...this.monsters.map((m) => m.tile)];
        return this.rng.shuffle(candidates).find((tile) => taken.every((t) => Math.max(Math.abs(t.x - tile.x), Math.abs(t.z - tile.z)) > 1)) ?? null;
    }

    place(kind: ResourceKind) {
        if (this.resources.length >= MAX_NODES) return;
        const tile = this.free(this.slots.of(kind));
        if (tile) this.resources.push({ kind, tile });
    }

    placeMonster(kind: MonsterKind) {
        const tile = this.free(this.slots.all);
        if (tile) this.monsters.push({ kind, tile });
    }
}

const between = (rng: Rng, from: number, until: number) => from + rng.nextInt(until - from);

/** What every resource room holds, decided when the run starts (server RoomContentsGenerator). */
export function generateContents(layout: Layout, corrupted: boolean, rng: Rng): Map<number, RoomContents> {
    const builders = new Map<number, Builder>();
    for (const room of layout.rooms) if (room.kind !== "start" && room.kind !== "boss") builders.set(room.index, new Builder(slotsOf(room), rng));

    const demi = new Map<number, MonsterKind>();
    for (const room of layout.rooms) {
        if (!builders.has(room.index)) continue;
        const eligible = room.kind === "edge" || room.kind === "corner";
        if (DEMI_CELLS.includes(room.index) || (eligible && rng.next() < DEMI_CHANCE)) demi.set(room.index, rng.pick(DEMI));
    }

    const wanted: Guarantee[] = corrupted ? [{ nodes: "fishing" }] : [{ nodes: "deposit" }, { nodes: "linum" }, { nodes: "phren" }, "weak"];
    const candidates = rng.shuffle(layout.rooms.filter((r) => r.x >= 2 && r.x <= 4 && r.z >= 2 && r.z <= 4 && builders.has(r.index)).map((r) => r.index));
    const guaranteed = new Map<number, Guarantee>();
    for (const guarantee of wanted) {
        const pick =
            candidates.find((i) => guarantee === "weak" || guarantee === null || builders.get(i)!.slots.of(guarantee.nodes).length >= GUARANTEED_NODES) ?? candidates[0];
        if (pick === undefined) continue;
        candidates.splice(candidates.indexOf(pick), 1);
        guaranteed.set(pick, guarantee);
    }

    for (const [i, builder] of builders) {
        const room = layout.rooms[i];
        const demiKind = demi.get(i);
        if (demiKind) {
            builder.monsters.push({ kind: demiKind, tile: DEMI_TILE });
            continue;
        }
        fill(room, builder, guaranteed.get(i) ?? null, rng);
    }
    return new Map([...builders].map(([i, b]) => [i, { resources: b.resources, monsters: b.monsters }]));
}

function fill(room: MazeRoom, builder: Builder, guarantee: Guarantee, rng: Rng) {
    const nodes = guarantee !== null && guarantee !== "weak" ? guarantee.nodes : null;
    if (nodes) for (let i = 0; i < GUARANTEED_NODES; i++) builder.place(nodes);
    const spawnObjects = nodes !== null || rng.next() < OBJECT_CHANCE;
    const spawnNpcs = guarantee === "weak" || !spawnObjects || rng.next() < NPC_ALONGSIDE_OBJECTS_CHANCE;
    if (spawnObjects && !nodes) {
        const count = between(rng, spawnNpcs ? 1 : 2, 4);
        for (let i = 0; i < count; i++) builder.place(rng.pick(DEPLETING));
    }
    if (rng.next() < GRYM_CHANCE) {
        const count = rng.nextInt(6) <= 1 ? between(rng, 1, 4) : between(rng, 1, 3);
        for (let i = 0; i < count; i++) builder.place("grym");
    }
    if (spawnNpcs) {
        const inner = room.x >= 1 && room.x <= 5 && room.z >= 1 && room.z <= 5;
        const weak = guarantee === "weak" || (inner && rng.next() < WEAK_CHANCE_INNER);
        const pool = weak ? WEAK : STRONG;
        const count = weak ? between(rng, 1, MAX_WEAK + 1) : 2;
        for (let i = 0; i < count; i++) builder.placeMonster(rng.pick(pool));
    }
}
