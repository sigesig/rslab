#!/usr/bin/env node
// Takes the pictures of the step-by-step guide cards (src/bosses/<key>/guide.ts): for each step with a `shot`,
// opens play.html?sim=<key>&<query>&invincible=1 in headless Chromium, lets the fight run on its own to the
// step's world tick, holds the world there and saves the game view to public/site-art/guide-<key>-<n>.jpg.
// Steps with the same query share one page, in tick order. Does nothing when GUIDES_ON in src/site/guide.ts
// is false. Needs `npm run build` first and Playwright installed.
// Usage: node scripts/shoot-guides.mjs [key ...]
import { createServer } from "node:http";
import { mkdirSync, readFileSync, readdirSync, existsSync } from "node:fs";
import { extname, join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
if (!/export const GUIDES_ON = true;/.test(readFileSync(join(root, "src/site/guide.ts"), "utf8"))) {
    console.log("Guides are off (GUIDES_ON in src/site/guide.ts): no guide pictures.");
    process.exit(0);
}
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
const pages = new Map();
for (const key of readdirSync(join(root, "src/bosses"))) {
    const file = join(root, "src/bosses", key, "guide.ts");
    if (!existsSync(file) || (wanted.length && !wanted.includes(key))) continue;
    const { guide } = await import(pathToFileURL(file).href);
    guide.forEach((step, i) => {
        if (!step.shot) return;
        const id = `${key}?${step.shot.query ?? ""}`;
        if (!pages.has(id)) pages.set(id, { key, query: step.shot.query ?? "", shots: [] });
        pages.get(id).shots.push({ ...step.shot, n: i + 1 });
    });
}
mkdirSync(out, { recursive: true });

// The same switches as the banner shots: no training overlays, RuneLite tiles, hint tiles or anything else over the game view.
const OVERLAYS_OFF = { metronome: false, metronomeSound: false, prayerStrip: false, offPrayerMarkers: false, fightTimer: false };
const SHOT_SETTINGS = { entityIndicatorEnabled: false, targetTileEnabled: false, hoveredTileEnabled: false, trueTileEnabled: false, displayBossHealthBar: false };
const HIDDEN = '.hud, .hud-miss, .practice-banner, .applied-toast, body > div[style*="z-index: 10000"] { display: none !important; }';
const FAST_MS = 300;
const PAGE_TIMEOUT_MS = 300000;

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let failed = 0;

for (const { key, query, shots } of pages.values()) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(PAGE_TIMEOUT_MS);
    try {
        await page.addInitScript(({ overlays, css }) => {
            window.localStorage.setItem("rs-lab-overlays", JSON.stringify(overlays));
            window.localStorage.setItem("zulrah-hints", "off");
            window.localStorage.setItem("rs-lab-accel-notice", "dismissed");
            document.addEventListener("DOMContentLoaded", () => {
                const style = document.createElement("style");
                style.textContent = css;
                document.head.append(style);
            });
        }, { overlays: OVERLAYS_OFF, css: HIDDEN });
        await page.goto(`${base}/play.html?sim=${key}${query ? `&${query}` : ""}&invincible=1`);
        const tickOf = () => window.simDebug?.Trainer?.player?.region?.world?.globalTickCounter;
        await page.waitForFunction(tickOf, null, { polling: 100 });
        await page.evaluate((settings) => window.simDebug.Settings.set(settings), { ...SHOT_SETTINGS, renderFps: 2 });
        for (const shot of [...shots].sort((a, b) => a.tick - b.tick)) {
            if (shot.attack) {
                await page.waitForFunction(() => window.simDebug.Trainer.player.region.mobs.length > 0, null, { polling: 100 });
                await page.evaluate(() => {
                    const player = window.simDebug.Trainer.player;
                    const boss = [...player.region.mobs].sort((a, b) => b.size - a.size)[0];
                    player.setAggro(boss);
                });
            }
            if (shot.walk) await page.evaluate(({ x, z }) => window.simDebug.Trainer.player.moveTo(x, 63 - z), shot.walk);
            // Fast until a few ticks before, then the real 600 ms, then hold the world on the tick (no next tick
            // is due until the hold is let go).
            await page.evaluate((ms) => {
                window.simDebug.Settings.tickMs = ms;
                window.simDebug.Trainer.player.region.world.nextTickTimer = performance.now();
            }, FAST_MS);
            await page.waitForFunction((until) => (window.simDebug.Trainer.player.region.world.globalTickCounter ?? 0) >= until, shot.tick - 3, { polling: 50 });
            await page.evaluate(() => (window.simDebug.Settings.tickMs = 600));
            await page.waitForFunction((until) => (window.simDebug.Trainer.player.region.world.globalTickCounter ?? 0) >= until, shot.tick, { polling: 20 });
            await page.evaluate(() => (window.simDebug.Trainer.player.region.world.nextTickTimer = Infinity));
            await page.evaluate(({ hidePlayer, yaw, pitch, distance }) => {
                const player = window.simDebug.Trainer.player;
                player.visible = hidePlayer ? () => false : () => true;
                const view = window.simDebug.Viewport.viewport.delegate;
                window.__followCamera ??= view.updateCamera;
                if (yaw === undefined) {
                    view.updateCamera = window.__followCamera;
                    return;
                }
                view.updateCamera = function () {
                    this.yaw.rotation.y = yaw;
                    if (pitch !== undefined) this.pitch.rotation.x = pitch;
                    if (distance !== undefined) this.camera.position.z = distance;
                };
            }, shot);
            // Animations run on client cycles, which go on while the world holds: let them run [after] ms into
            // the tick, then stop them for the picture.
            await page.evaluate(() => window.simDebug.Settings.set({ renderFps: 10 }));
            await page.waitForTimeout(shot.after ?? 1500);
            await page.evaluate(() => {
                const world = window.simDebug.Trainer.player.region.world;
                world.__clientTick ??= world.doClientTick;
                world.doClientTick = () => {};
            });
            await page.waitForTimeout(500);
            const tick = await page.evaluate(tickOf);
            await page.screenshot({ path: join(out, `guide-${key}-${shot.n}.jpg`), type: "jpeg", quality: 85, clip: { x: 0, y: 30, width: 830, height: 440 } });
            await page.evaluate(() => {
                const world = window.simDebug.Trainer.player.region.world;
                world.doClientTick = world.__clientTick;
                window.simDebug.Settings.set({ renderFps: 2 });
            });
            console.log(`site-art/guide-${key}-${shot.n}.jpg (tick ${tick})`);
        }
    } catch (error) {
        failed++;
        console.error(`${key} ${query}: ${error.message.split("\n")[0]}`);
    } finally {
        await page.close();
    }
}
await browser.close();
server.close();
if (failed) process.exit(1);
