#!/usr/bin/env node
// Takes the homescreen's banner shot of every ready sim without a fetched wiki cover (those come from
// scripts/fetch-cover-art.mjs): opens play.html?sim=<key> (plus the card's query) in headless Chromium, lets the fight run, and saves the game view without the orbs and
// inventory to public/site-art/<key>.jpg. Needs `npm run build` first and Playwright installed.
// A card's art.wait counts game ticks (seconds / 0.6) since the world started, not wall time, so a
// slow or briefly sleeping machine still shoots the same moment, and the fight runs at double speed
// with the player invincible. Sims are shot ART_JOBS at a time (3, dropping to 1 once a machine turns
// out too slow for that); a sim that still has not reached its tick after ART_MAX_WAIT seconds (240)
// is shot where it is, and a sim that fails is retried alone at the end, so one slow sim never sinks
// the run.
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

const hasCover = (key, card) => !!card.cover && existsSync(join(out, `${key}-cover${extname(card.cover.file).toLowerCase()}`));

const wanted = process.argv.slice(2);
const cards = [];
for (const key of readdirSync(join(root, "src/bosses"))) {
    const file = join(root, "src/bosses", key, "card.ts");
    if (!existsSync(file) || (wanted.length && !wanted.includes(key))) continue;
    const { card } = await import(pathToFileURL(file).href);
    if (card.status === "ready" && !hasCover(key, card)) cards.push(card);
}

mkdirSync(out, { recursive: true });

// Banners show the boss only: no health bars and no player (the idle player just stands in the shot),
// the site's training overlays, the engine's RuneLite-style tiles and
// Zulrah's stand-here hint tiles start switched off, and anything else drawn over the game view
// (practice banner, loadout toast, off-prayer flash, three.js FPS meter) is hidden in case a saved
// setting or a practice query turns it on.
const OVERLAYS_OFF = { metronome: false, metronomeSound: false, prayerStrip: false, offPrayerMarkers: false, fightTimer: false };
const SHOT_SETTINGS = { entityIndicatorEnabled: false, targetTileEnabled: false, hoveredTileEnabled: false, trueTileEnabled: false, displayBossHealthBar: false };
const HIDDEN = '.hud, .hud-miss, .practice-banner, .applied-toast, body > div[style*="z-index: 10000"] { display: none !important; }';
// Software GL draws every frame on the CPU, and the world ticks inside the same animation frames, so
// frames drawn while waiting can slow the fight itself. Nobody sees the wait: draw one frame a second,
// then a few a second for the shot itself.
const WAIT_FPS = 1;
const SHOT_FPS = 10;
const TICK_SECONDS = 0.6;
// The fight runs at double speed while nobody watches; the shot is a single frame either way.
const TICK_MS = 300;
// Slower than this per game tick, several pages at once only starve each other.
const SLOW_TICK_MS = TICK_MS * 4;
const MAX_WAIT_MS = Math.max(10, Number(process.env.ART_MAX_WAIT) || 240) * 1000;
const PAGE_TIMEOUT_MS = 180000;
let jobs = Math.max(1, Number(process.env.ART_JOBS) || 3);

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function shoot(card) {
    const started = Date.now();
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
        const art = card.art ?? {};
        const query = (art.query ?? card.query ?? "").replace("{seed}", "1");
        // Nobody plays the fight, so the player would die mid-wait and the shot would be the death screen.
        await page.goto(`${base}/play.html?sim=${card.key}${query ? `&${query}` : ""}&invincible=1`);
        const tickOf = () => window.simDebug?.Trainer?.player?.region?.world?.globalTickCounter;
        await page.waitForFunction(tickOf, null, { polling: 100 });
        await page.evaluate(({ settings, tickMs }) => {
            window.simDebug.Settings.set(settings);
            window.simDebug.Settings.tickMs = tickMs;
        }, { settings: { ...SHOT_SETTINGS, renderFps: WAIT_FPS }, tickMs: TICK_MS });
        const ticks = Math.round((art.wait ?? 25) / TICK_SECONDS);
        const waitStarted = Date.now();
        const firstTick = await page.evaluate(tickOf);
        // The world stops ticking when the idle player dies, so a tick that never comes ends the wait too.
        await page.waitForFunction(({ until }) => {
            const tick = window.simDebug?.Trainer?.player?.region?.world?.globalTickCounter ?? 0;
            const now = performance.now();
            const seen = (window.__artTick ??= { tick, at: now });
            if (tick !== seen.tick) Object.assign(seen, { tick, at: now });
            return tick >= until || now - seen.at > 3000;
        }, { until: ticks }, { timeout: MAX_WAIT_MS, polling: 100 }).catch((error) => {
            if (error.name !== "TimeoutError") throw error;
        });
        const reached = await page.evaluate(tickOf);
        const msPerTick = (Date.now() - waitStarted) / Math.max(1, reached - firstTick);
        if (msPerTick > SLOW_TICK_MS && jobs > 1) {
            jobs = 1;
            console.log(`${card.key}: ${Math.round(msPerTick)} ms a tick, shooting the rest one at a time`);
        }
        await page.evaluate((fps) => window.simDebug.Settings.set({ renderFps: fps }), SHOT_FPS);
        await page.evaluate(() => {
            const player = window.simDebug.Trainer.player;
            let proto = Object.getPrototypeOf(player);
            while (proto && !Object.prototype.hasOwnProperty.call(proto, "drawHPBar")) proto = Object.getPrototypeOf(proto);
            if (proto) proto.drawHPBar = () => {};
            player.visible = () => false;
            player.drawUILayer = () => false;
        });
        if (art.yaw !== undefined) {
            await page.evaluate(({ yaw, pitch, distance }) => {
                const view = window.simDebug.Viewport.viewport.delegate;
                view.updateCamera = function () {
                    this.yaw.rotation.y = yaw;
                    if (pitch !== undefined) this.pitch.rotation.x = pitch;
                    if (distance !== undefined) this.camera.position.z = distance;
                };
            }, art);
        }
        await page.waitForTimeout(2000);
        // The orbs sit top right and the inventory bottom right of the 1040px game view.
        await page.screenshot({ path: join(out, `${card.key}.jpg`), type: "jpeg", quality: 85, clip: { x: 0, y: 30, width: 830, height: 440 } });
        const short = reached < ticks ? `, stopped at ${reached} of ${ticks} ticks after ${MAX_WAIT_MS / 1000} s` : "";
        console.log(`site-art/${card.key}.jpg (${ticks} ticks, ${Math.round((Date.now() - started) / 1000)} s${short})`);
    } finally {
        await page.close();
    }
}

async function shootAll(list, workers) {
    const queue = [...list];
    const failed = [];
    await Promise.all(Array.from({ length: Math.min(workers, queue.length) }, async (_, worker) => {
        while (queue.length && worker < jobs) {
            const card = queue.shift();
            try {
                await shoot(card);
            } catch (error) {
                console.error(`${card.key}: ${error.message.split("\n")[0]}`);
                failed.push(card);
            }
        }
    }));
    return failed;
}

let failed = await shootAll(cards, jobs);
if (failed.length) {
    console.log(`Retrying alone: ${failed.map((card) => card.key).join(", ")}`);
    jobs = 1;
    failed = await shootAll(failed, 1);
}
await browser.close();
server.close();
if (failed.length) {
    console.error(`No banner for: ${failed.map((card) => card.key).join(", ")}`);
    process.exit(1);
}
