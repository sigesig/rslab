// Builds per-room collision from the cache (tile settings + loc footprints and walls),
// following the client's CollisionMap rules. Output: src/generated/collision.ts.
// Flags per tile, in cache region-local coordinates (x east, y north):
//   1 = whole tile blocked, 2/4/8/16 = wall on the north/east/south/west edge.
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const reader = await import(pathToFileURL(resolve(here, "scripts/reader/src/index.js")).href);
const { RSCache, IndexType, ConfigType } = reader;
const { ROOMS: raidRooms } = await import(pathToFileURL(resolve(here, "src/cox/data/rooms.ts")).href);
// Boss arenas: src/bosses/<key>/rooms.ts, plain data like the raid rooms.
const bossRooms = await Promise.all(
  readdirSync(resolve(here, "src/bosses"))
    .map((name) => resolve(here, "src/bosses", name, "rooms.ts"))
    .filter((path) => existsSync(path))
    .map(async (path) => (await import(pathToFileURL(path).href)).ROOMS),
);
const rooms = Object.assign({}, raidRooms, ...bossRooms);
const cache = new RSCache(resolve(here, ".cache-render/openrs2/2499/cache"));
await cache.onload;

const FULL = 1, N = 2, E = 4, S = 8, W = 16;
const WALL_SIDES = [W, N, E, S];
const defs = new Map();
const def = async (id) => {
  if (!defs.has(id)) defs.set(id, await cache.getDef(IndexType.CONFIGS.id, ConfigType.OBJECT.id, id));
  return defs.get(id);
};

const GAMEVALS = Object.fromEntries(
  [...readFileSync(resolve(here, "src/generated/gamevals.ts"), "utf8").matchAll(/"([a-z]+\.[a-z0-9_]+)": (\d+)/g)].map((m) => [m[1], Number(m[2])]),
);

async function roomCollision(room) {
  const rx = room.id >> 8, ry = room.id & 255;
  const map = await cache.getMap(rx, ry);
  const locs = (await cache.getLoc(rx, ry))?.locations ?? [];
  const settings = (p, x, y) => map?.tiles?.[p]?.[x]?.[y]?.settings ?? 0;
  const bridged = (x, y) => (settings(1, x, y) & 2) === 2;
  const effective = (p, x, y) => (bridged(x, y) ? p - 1 : p);
  const move = new Uint8Array(64 * 64), los = new Uint8Array(64 * 64);
  const mark = (grid, x, y, bit) => { if (x >= 0 && y >= 0 && x < 64 && y < 64) grid[x * 64 + y] |= bit; };
  for (let p = 0; p < 4; p++)
    for (let x = 0; x < 64; x++)
      for (let y = 0; y < 64; y++)
        if (effective(p, x, y) === room.plane && settings(p, x, y) & 1) mark(move, x, y, FULL);
  const counts = { walls: 0, objects: 0, floor: 0 };
  const swimIds = new Set((room.swim ?? []).map((name) => {
    if (!(name in GAMEVALS)) throw new Error(`Unknown swim loc ${name}; run gen-gamevals first`);
    return GAMEVALS[name];
  }));
  const swim = new Uint8Array(64 * 64);
  for (const loc of locs) {
    const { localX: x, localY: y, height: p } = loc.position;
    if (effective(p, x, y) !== room.plane) continue;
    const d = await def(loc.id);
    if (!d || d.interactType === 0) continue;
    const type = loc.type, ori = loc.orientation;
    if (swimIds.has(loc.id)) mark(swim, x, y, 1);
    if (type <= 3) {
      const sides = type === 0 ? [WALL_SIDES[ori]] : type === 2 ? [WALL_SIDES[ori], WALL_SIDES[(ori + 1) & 3]] : [];
      for (const side of sides) {
        const [dx, dy, opposite] = side === N ? [0, 1, S] : side === E ? [1, 0, W] : side === S ? [0, -1, N] : [-1, 0, E];
        for (const grid of d.blocksProjectile ? [move, los] : [move]) {
          mark(grid, x, y, side);
          mark(grid, x + dx, y + dy, opposite);
        }
      }
      if (sides.length) counts.walls++;
    } else if (type >= 9 && type <= 21) {
      const w = ori & 1 ? d.sizeY : d.sizeX, h = ori & 1 ? d.sizeX : d.sizeY;
      for (let ox = 0; ox < w; ox++)
        for (let oy = 0; oy < h; oy++) {
          mark(move, x + ox, y + oy, FULL);
          if (d.blocksProjectile) mark(los, x + ox, y + oy, FULL);
        }
      counts.objects++;
    } else if (type === 22 && d.interactType === 1 && (d.wallOrDoor === 1 || (d.wallOrDoor === -1 && d.actions.some(Boolean)))) {
      mark(move, x, y, FULL);
      counts.floor++;
    }
  }
  const cut = (grid) => {
    const rows = [];
    for (let y = room.y; y < room.y + room.height; y++) {
      let row = "";
      for (let x = room.x; x < room.x + room.width; x++) row += grid[x * 64 + y].toString(32);
      rows.push(row);
    }
    return rows;
  };
  // Floor corner heights on the room's plane, in 1/128 tiles against the centre tile (the scene
  // asset's base; the reader's sign, larger is higher), (width + 1) x (height + 1), rows south to north.
  const heights = map?.getHeights?.()?.[room.plane];
  const base = heights?.[room.x + (room.width >> 1)]?.[room.y + (room.height >> 1)] ?? 0;
  const ground = [];
  for (let y = room.y; y <= room.y + room.height; y++) {
    const row = [];
    for (let x = room.x; x <= room.x + room.width; x++) row.push((heights?.[x]?.[y] ?? base) - base);
    ground.push(row);
  }
  // A room that also draws the plane above (bridges): its bridged tiles stand on that plane's floor.
  const above = room.plane + 1;
  let upper;
  if ((room.planes ?? []).includes(above)) {
    const high = map?.getHeights?.()?.[above];
    const bridge = [];
    for (let y = room.y; y < room.y + room.height; y++) {
      let row = "";
      for (let x = room.x; x < room.x + room.width; x++) row += settings(above, x, y) & 2 ? "1" : "0";
      bridge.push(row);
    }
    const raised = [];
    for (let y = room.y; y <= room.y + room.height; y++) {
      const row = [];
      for (let x = room.x; x <= room.x + room.width; x++) row.push((high?.[x]?.[y] ?? base) - base);
      raised.push(row);
    }
    if (bridge.some((row) => row.includes("1"))) upper = { bridge, ground: raised };
  }
  const flat = !upper && ground.every((row) => row.every((h) => h === 0));
  return { move: cut(move), los: cut(los), swim: swimIds.size ? cut(swim) : undefined, ground: flat ? undefined : ground, upper, counts };
}

const out = {};
for (const [name, room] of Object.entries(rooms)) {
  const c = await roomCollision(room);
  console.log(name, c.counts);
  out[name] = { x: room.x, y: room.y, move: c.move, los: c.los, ...(c.swim ? { swim: c.swim } : {}), ...(c.ground ? { ground: c.ground } : {}), ...(c.upper ? { upper: c.upper } : {}) };
}
mkdirSync(resolve(here, "src/generated"), { recursive: true });
writeFileSync(
  resolve(here, "src/generated/collision.ts"),
  `// Generated by scripts/gen-collision.mjs from cache ${2499}. Do not edit.\n` +
    `// Rows run south to north from the room's south-west tile; one base-32 digit per tile.\n` +
    `// swim marks tiles that only water blocks (for npcs that swim through it).\n` +
    `// ground: floor corner heights (1/128 tiles, larger is higher) against the room centre, for rooms that aren't flat.\n` +
    `// upper: for rooms drawn with the plane above, its bridged tiles ("1", rows as above) and that plane's corner heights.\n` +
    `export const COLLISION: Record<string, { x: number; y: number; move: string[]; los: string[]; swim?: string[]; ground?: number[][]; upper?: { bridge: string[]; ground: number[][] } }> = ${JSON.stringify(out)};\n`,
);
process.exit(0);
