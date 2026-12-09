#!/usr/bin/env node
// Takes the homescreen's banner shot of every ready sim: opens play.html?sim=<key> (plus the card's
// query) in headless Chromium, lets the fight run, and saves the game view without the orbs and
// inventory to public/site-art/<key>.jpg. Needs `npm run build` first and Playwright installed.
// A card's art.wait counts game ticks (seconds / 0.6) since the world started, not wall time, so a
// slow or briefly sleeping machine still shoots the same moment, and the fight runs at double speed
// with the player invincible. Sims are shot ART_JOBS at a time (3).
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

// Banners show the fight only: the site's training overlays, the engine's RuneLite-style tiles and
// Zulrah's stand-here hint tiles start switched off, and anything else drawn over the game view
// (practice banner, loadout toast, off-prayer flash, three.js FPS meter) is hidden in case a saved setting or a practice query turns it on.
const OVERLAYS_OFF = { metronome: false, metronomeSound: false, prayerStrip: false, offPrayerMarkers: false, fightTimer: false };
// Software GL draws every frame on the CPU; a still banner needs only a few frames a second, and with
// several sims at once full frame rate starves the page so badly that screenshots time out on fonts.
const SHOT_SETTINGS = { entityIndicatorEnabled: false, targetTileEnabled: false, hoveredTileEnabled: false, trueTileEnabled: false, renderFps: 10 };
const HIDDEN = '.hud, .hud-miss, .practice-banner, .applied-toast, body > div[style*="z-index: 10000"] { display: none !important; }';
const TICK_SECONDS = 0.6;
// The fight runs at double speed while nobody watches; the shot is a single frame either way.
const TICK_MS = 300;
const JOBS = Math.max(1, Number(process.env.ART_JOBS) || 3);

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function shoot(card) {
    const started = Date.now();
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.addInitScript(({ overlays, css }) => {
        window.localStorage.setItem("rs-lab-overlays", JSON.stringify(overlays));
        window.localStorage.setItem("zulrah-hints", "off");
        document.addEventListener("DOMContentLoaded", () => {
            const style = document.createElement("style");
            style.textContent = css;
            document.head.append(style);
        });
    }, { overlays: OVERLAYS_OFF, css: HIDDEN });
    const art = card.art ?? {};
    const query = (art.query ?? card.query ?? "").replace("{seed}", "1");
    // Nobody plays the fight, so the player would die mid-wait and the shot would be the death screen.
    await page.goto(`${base}/play.html?sim=${card.key}${query ? `&${query}` : ""}&invincible=1`);
    const tickOf = () => window.simDebug?.Trainer?.player?.region?.world?.globalTickCounter;
    await page.waitForFunction(tickOf, null, { timeout: 120000, polling: 100 });
    await page.evaluate(({ settings, tickMs }) => {
        window.simDebug.Settings.set(settings);
        window.simDebug.Settings.tickMs = tickMs;
    }, { settings: SHOT_SETTINGS, tickMs: TICK_MS });
    const ticks = Math.round((art.wait ?? 25) / TICK_SECONDS);
    // The world stops ticking when the idle player dies, so a tick that never comes ends the wait too.
    await page.waitForFunction(({ until }) => {
        const tick = window.simDebug?.Trainer?.player?.region?.world?.globalTickCounter ?? 0;
        const now = performance.now();
        const seen = (window.__artTick ??= { tick, at: now });
        if (tick !== seen.tick) Object.assign(seen, { tick, at: now });
        return tick >= until || now - seen.at > 3000;
    }, { until: ticks }, { timeout: 600000, polling: 100 });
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
    await page.screenshot({ path: join(out, `${card.key}.jpg`), type: "jpeg", quality: 85, clip: { x: 0, y: 30, width: 830, height: 440 }, timeout: 120000 });
    console.log(`site-art/${card.key}.jpg (${ticks} ticks, ${Math.round((Date.now() - started) / 1000)} s)`);
    await page.close();
}

const queue = [...cards];
await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
    while (queue.length) await shoot(queue.shift());
}));
await browser.close();
server.close();
