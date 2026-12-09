#!/usr/bin/env node
// Takes the homescreen's banner shot of every ready sim: opens play.html?sim=<key> (plus the card's
// query) in headless Chromium, lets the fight run, and saves the game view without the orbs and
// inventory to public/site-art/<key>.jpg. Needs `npm run build` first and Playwright installed.
// Usage: node scripts/shoot-site-art.mjs [key ...]
import { createServer } from "node:http";
import { mkdirSync, readFileSync, readdirSync, existsSync } from "node:fs";
import { extname, join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const out = join(root, "public", "site-art");
const { chromium } = createRequire(import.meta.url)("playwright");

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".bin": "application/octet-stream" };
const server = createServer((req, res) => {
    const path = join(dist, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!path.startsWith(dist) || !existsSync(path)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(readFileSync(path));
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const base = `http://127.0.0.1:${server.address().port}`;

const wanted = process.argv.slice(2);
const cards = [];
for (const key of readdirSync(join(root, "src/bosses"))) {
    const file = join(root, "src/bosses", key, "card.ts");
    if (!existsSync(file) || (wanted.length && !wanted.includes(key))) continue;
    const { card } = await import(pathToFileURL(file).href);
    if (card.status === "ready") cards.push(card);
}

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const card of cards) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const art = card.art ?? {};
    const query = (art.query ?? card.query ?? "").replace("{seed}", "1");
    await page.goto(`${base}/play.html?sim=${card.key}${query ? `&${query}` : ""}`);
    await page.waitForFunction(() => document.querySelector("#world"), null, { timeout: 60000 });
    await page.waitForTimeout((art.wait ?? 25) * 1000);
    if (art.yaw !== undefined) {
        await page.evaluate(({ yaw, pitch, distance }) => {
            const view = window.simDebug.Viewport.viewport.delegate;
            view.updateCamera = function () {
                this.yaw.rotation.y = yaw;
                if (pitch !== undefined) this.pitch.rotation.x = pitch;
                if (distance !== undefined) this.camera.position.z = distance;
            };
        }, art);
        await page.waitForTimeout(2000);
    }
    // The orbs sit top right and the inventory bottom right of the 1040px game view.
    await page.screenshot({ path: join(out, `${card.key}.jpg`), type: "jpeg", quality: 85, clip: { x: 0, y: 30, width: 830, height: 440 } });
    console.log(`site-art/${card.key}.jpg`);
    await page.close();
}
await browser.close();
server.close();
