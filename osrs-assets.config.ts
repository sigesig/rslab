import { existsSync, readdirSync } from "node:fs";
import { defineConfig } from "osrs-sdk-assets";
import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { COX_ASSETS } from "./src/assets";

/** Each src/bosses/<key>/assets.ts exports its npcs, spot anims, rooms, ... as ASSETS. */
const bossDir = new URL("./src/bosses/", import.meta.url);
const bosses = readdirSync(bossDir).filter((name) => existsSync(new URL(`${name}/assets.ts`, bossDir)));
const fragments: CacheAssets[] = await Promise.all(bosses.map(async (name) => (await import(`./src/bosses/${name}/assets.ts`)).ASSETS));

/** Category by category; two bosses may share an entry only if it is the same cache id. */
function merge(parts: CacheAssets[]): CacheAssets {
    const out: Record<string, Record<string, { id: number }>> = {};
    for (const part of parts)
        for (const [category, entries] of Object.entries(part)) {
            const into = (out[category] ??= {});
            for (const [name, entry] of Object.entries(entries as Record<string, { id: number }>)) {
                if (into[name] && into[name].id !== entry.id) throw new Error(`Two different ${category}.${name} assets: ${into[name].id} and ${entry.id}`);
                into[name] = entry;
            }
        }
    return out as CacheAssets;
}

export default defineConfig({
    cache: { openrs2: 2499 },
    assets: merge([COX_ASSETS, ...fragments]),
    outDir: "./public/osrs-assets",
});
