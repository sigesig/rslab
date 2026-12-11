#!/usr/bin/env node
// Downloads the homescreen banner of every sim whose card names an OSRS Wiki screenshot (card.cover)
// to public/site-art/<key>-cover.<ext>. The screenshots are Jagex's game content, hosted by the wiki,
// so they are fetched at build time like the cache assets and never committed. Sims without a cover
// keep the shot from scripts/shoot-site-art.mjs, and so does any sim whose cover can't be fetched
// (wiki unreachable): this script then warns and exits 0, and shoot-site-art.mjs shoots that sim.
// Usage: node scripts/fetch-cover-art.mjs [key ...]
import { mkdirSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import { extname, join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "site-art");
const API = "https://oldschool.runescape.wiki/api.php";
// The wiki asks scripts for a descriptive User-Agent.
const HEADERS = { "User-Agent": "boss-practice-site-build/1.0 (cover art fetch)" };
// Wide enough for the homescreen backdrop; the wiki serves smaller files as they are.
const WIDTH = 1600;

const wanted = process.argv.slice(2);
mkdirSync(out, { recursive: true });

const cards = [];
for (const key of readdirSync(join(root, "src/bosses"))) {
    const file = join(root, "src/bosses", key, "card.ts");
    if (existsSync(file)) cards.push((await import(pathToFileURL(file).href)).card);
}
// Sims still in the works can show a cover too (src/site/upcoming.ts); a built card with the same key wins.
const { UPCOMING } = await import(pathToFileURL(join(root, "src/site/upcoming.ts")).href);
cards.push(...UPCOMING.filter((soon) => !cards.some((card) => card.key === soon.key)));

let failed = 0;
for (const card of cards) {
    const key = card.key;
    if (!card.cover || (wanted.length && !wanted.includes(key))) continue;
    try {
        const query = new URLSearchParams({ action: "query", format: "json", titles: `File:${card.cover.file}`, prop: "imageinfo", iiprop: "url", iiurlwidth: String(WIDTH) });
        const info = await (await fetch(`${API}?${query}`, { headers: HEADERS })).json();
        const page = Object.values(info.query?.pages ?? {})[0];
        const image = page?.imageinfo?.[0];
        if (!image) throw new Error(`no such wiki file: ${card.cover.file}`);
        const res = await fetch(image.thumburl ?? image.url, { headers: HEADERS });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const target = join(out, `${key}-cover${extname(card.cover.file).toLowerCase()}`);
        writeFileSync(target, Buffer.from(await res.arrayBuffer()));
        console.log(`${key}: ${card.cover.file}`);
    } catch (err) {
        failed++;
        console.error(`${key}: ${err.message}`);
    }
}
if (failed) console.warn(`${failed} cover(s) not fetched; those sims keep their own shot (npm run art shoots them)`);
