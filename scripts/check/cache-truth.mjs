// What the game cache says, for the check to compare the sims with: how the map places every object in the scenes the
// sims stand in, and each npc's size and turn speed. Kept next to the cache, rebuilt when a list of rooms or npcs changes.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** { npcs: { [id]: { size, turn } }, locs: { [room]: { "<loc id>:<x>,<z>": [[type, orientation], ...] } } }, or null without the cache. */
export async function cacheTruth(root) {
    const home = join(root, ".cache-render/openrs2/2499");
    if (!existsSync(join(home, "cache"))) return null;
    const load = async (path) => (await import(pathToFileURL(path).href)).ROOMS;
    const bosses = join(root, "src/bosses");
    const rooms = await load(join(root, "src/cox/data/rooms.ts"));
    const all = { ...rooms };
    for (const key of readdirSync(bosses)) {
        const path = join(bosses, key, "rooms.ts");
        if (existsSync(path)) Object.assign(all, await load(path));
    }
    const gamevals = readFileSync(join(root, "src/generated/gamevals.ts"), "utf8");
    const npcIds = [...new Set([...gamevals.matchAll(/"npc\.[a-z0-9_]+": (\d+)/g)].map((match) => Number(match[1])))];
    const version = createHash("sha1").update(JSON.stringify([1, all, npcIds])).digest("hex");
    const store = join(home, "check-truth.json");
    if (existsSync(store)) {
        const saved = JSON.parse(readFileSync(store, "utf8"));
        if (saved.version === version) return saved;
    }
    const { RSCache, IndexType, ConfigType } = await import(pathToFileURL(join(root, "scripts/reader/src/index.js")).href);
    const cache = new RSCache(join(home, "cache"));
    await cache.onload;
    const npcs = {};
    for (const id of npcIds) {
        const def = await cache.getDef(IndexType.CONFIGS.id, ConfigType.NPC.id, id);
        if (def) npcs[id] = { size: def.size ?? 1, turn: def.rotationSpeed ?? 32 };
    }
    const locs = {};
    for (const [room, { id }] of Object.entries(all)) {
        const placed = (locs[room] = {});
        for (const loc of (await cache.getLoc(id >> 8, id & 255))?.locations ?? []) {
            (placed[`${loc.id}:${loc.position.localX},${loc.position.localY}`] ??= []).push([loc.type, loc.orientation]);
        }
    }
    cache.close(); // its worker threads would keep the check from ever ending
    const truth = { version, npcs, locs };
    writeFileSync(store, JSON.stringify(truth));
    return truth;
}
