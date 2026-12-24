#!/usr/bin/env node
// Takes the pictures of the step-by-step guide cards (src/bosses/<key>/guide.ts): for each step with a `shot`,
// opens play.html?sim=<key>&<query>&invincible=1 in headless Chromium, steps the fight by hand (no waiting for real
// time, so a tick always looks the same) to the step's world tick and saves the game view to
// public/site-art/guide-<key>-<n>.jpg. Steps with the same query share one page, in tick order. Does nothing when GUIDES_ON in src/site/guide.ts
// is false. Needs `npm run build` first and Playwright installed.
// Usage: node scripts/shoot-guides.mjs [key ...]   (key:3,5 takes only the pictures of steps 3 and 5)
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

const wanted = new Map(process.argv.slice(2).map((arg) => arg.split(":")).map(([key, steps]) => [key, steps?.split(",").map(Number)]));
const pages = new Map();
for (const key of readdirSync(join(root, "src/bosses"))) {
    const file = join(root, "src/bosses", key, "guide.ts");
    if (!existsSync(file) || (wanted.size && !wanted.has(key))) continue;
    const { guide } = await import(pathToFileURL(file).href);
    guide.forEach((step, i) => {
        if (!step.shot) return;
        const id = `${key}?${step.shot.query ?? ""}`;
        if (!pages.has(id)) pages.set(id, { key, query: step.shot.query ?? "", shots: [] });
        pages.get(id).shots.push({ ...step.shot, n: i + 1 });
    });
}
const isWanted = (key, n) => wanted.get(key)?.includes(n) ?? true;
for (const [id, { key, shots }] of pages) if (!shots.some(({ n }) => isWanted(key, n))) pages.delete(id);
mkdirSync(out, { recursive: true });

// The same switches as the banner shots: no training overlays, RuneLite tiles, hint tiles or anything else over the game view.
const OVERLAYS_OFF = { metronome: false, metronomeSound: false, prayerStrip: false, offPrayerMarkers: false, fightTimer: false };
const SHOT_SETTINGS = { entityIndicatorEnabled: false, targetTileEnabled: false, hoveredTileEnabled: false, trueTileEnabled: false, displayBossHealthBar: false };
const HIDDEN = '.hud, .hud-miss, .kill-card, .practice-banner, .applied-toast, body > div[style*="z-index: 10000"] { display: none !important; }';
const PAGE_TIMEOUT_MS = 300000;
const PAGES_AT_ONCE = 3;
/** Models only load once they are drawn, so the last ticks before the picture are drawn too, with real time in between. */
const DRAWN_TICKS = 5;
const FIRST_LOAD_MS = 1200;
const LOAD_MS = 200;
/** The page shows a drawing only once the next one starts, and a new graphic takes a few to load, so the picture is drawn this often. */
const DRAWS = 5;
/** The game's clock moves this much between those drawings: graphics on a unit fall to its feet when redrawn without time passing. */
const BETWEEN_DRAWS_MS = 20;
const SHOWN_MS = 60;
/** Graphics only play out while they are drawn, so ones left from before the drawn ticks are taken away at this age. */
const GRAPHIC_TICKS = 8;
const DEFAULT_AFTER_MS = 1500;

/** In the page: stops the game's own loops and clock, and hands out functions that step and draw it instead. */
function takeOverClock({ settings, graphicTicks }) {
    const { Trainer, Settings, Viewport } = window.simDebug;
    const player = Trainer.player;
    const world = player.region.world;
    const view = Viewport.viewport.delegate;
    const TICK_MS = 600;
    const CYCLE_MS = 20;
    world.stopTicking();
    Settings.set({ ...settings, renderFps: 0.001 });
    let clock = performance.now();
    performance.now = () => clock;
    const run = (ms) => {
        for (let done = 0; done < ms; done += CYCLE_MS) {
            clock += CYCLE_MS;
            world.tickClient(Math.min(1, (clock - world.tickTimer) / TICK_MS), clock);
        }
    };
    const followCamera = view.updateCamera;
    let target;
    /** Keeps the player on [target]: the biggest monster, or the nearest one whose name has it. */
    const fight = () => {
        if (!target || player.aggro) return;
        const away = (mob) => Math.max(Math.abs(mob.location.x - player.location.x), Math.abs(mob.location.y - player.location.y));
        const foes = player.region.mobs.filter((mob) => mob.currentStats?.hitpoint > 0 && (mob.canBeAttacked?.() ?? true));
        const foe = target === true ? foes.sort((a, b) => b.size - a.size)[0] : foes.filter((mob) => mob.mobName?.()?.includes(target)).sort((a, b) => away(a) - away(b))[0];
        if (foe) player.setAggro(foe);
    };
    const graphicAges = new WeakMap();
    const clearOldGraphics = () => {
        for (const entity of player.region.entities) {
            if (entity.spotAnimId === undefined) continue;
            const age = (graphicAges.get(entity) ?? 0) + 1;
            graphicAges.set(entity, age);
            if (age > graphicTicks) entity.dying = 0;
        }
    };
    window.guideShots = {
        run,
        runTo(tick) {
            while (world.globalTickCounter < tick) {
                run(TICK_MS - (clock - world.tickTimer));
                world.tickTimer = clock;
                if (world.getReadyTimer > 0) world.getReadyTimer--;
                fight();
                world.tickWorld();
                clearOldGraphics();
            }
        },
        act({ attack, walk, place, script }) {
            if (attack !== undefined) target = attack;
            if (attack === false) player.setAggro(null);
            if (place) {
                player.setLocation({ x: place.x, y: 63 - place.z });
                player.destinationLocation = { ...player.location };
            }
            if (walk) player.moveTo(walk.x, 63 - walk.z);
            if (!script) return;
            // The fight only sees the player's new tile on its next tick.
            if (place) window.guideShots.runTo(world.globalTickCounter + 1);
            new Function("region", "player", script)(player.region, player);
        },
        look({ hidePlayer, yaw, pitch, distance }) {
            player.visible = () => !hidePlayer;
            view.updateCamera = yaw === undefined ? followCamera : function () {
                this.yaw.rotation.y = yaw;
                if (pitch !== undefined) this.pitch.rotation.x = pitch;
                if (distance !== undefined) this.camera.position.z = distance;
            };
        },
        draw() {
            world.tickPercent = Math.min(1, (clock - world.tickTimer) / TICK_MS);
            Viewport.viewport.draw(world);
            view.render();
        },
    };
    world.tickTimer = clock;
}

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let failed = 0;

async function shoot({ key, query, shots }) {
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
        await page.waitForFunction(() => window.simDebug?.Trainer?.player?.region?.world?.globalTickCounter, null, { polling: 20 });
        await page.evaluate(takeOverClock, { settings: SHOT_SETTINGS, graphicTicks: GRAPHIC_TICKS });
        for (const shot of [...shots].sort((a, b) => a.tick - b.tick)) {
            await page.evaluate((shot) => {
                if (shot.at) window.guideShots.runTo(shot.at);
                window.guideShots.act(shot);
                window.guideShots.look(shot);
            }, shot);
            if (!isWanted(key, shot.n)) continue;
            for (let tick = shot.tick - DRAWN_TICKS; tick <= shot.tick; tick++) {
                await page.evaluate((until) => {
                    window.guideShots.runTo(until);
                    window.guideShots.draw();
                }, tick);
                await page.waitForTimeout(tick === shot.tick - DRAWN_TICKS ? FIRST_LOAD_MS : LOAD_MS);
                if (tick === shot.tick) break;
                await page.evaluate(() => {
                    for (const ms of [100, 200]) {
                        window.guideShots.run(ms);
                        window.guideShots.draw();
                    }
                });
            }
            const tick = await page.evaluate((after) => {
                window.guideShots.run(after);
                window.guideShots.draw();
                return window.simDebug.Trainer.player.region.world.globalTickCounter;
            }, shot.after ?? DEFAULT_AFTER_MS);
            for (let i = 1; i < DRAWS; i++) {
                await page.waitForTimeout(SHOWN_MS);
                await page.evaluate((ms) => {
                    window.guideShots.run(ms);
                    window.guideShots.draw();
                }, BETWEEN_DRAWS_MS);
            }
            await page.waitForTimeout(SHOWN_MS);
            await page.screenshot({ path: join(out, `guide-${key}-${shot.n}.jpg`), type: "jpeg", quality: 85, clip: { x: 0, y: 30, width: 830, height: 440 } });
            console.log(`site-art/guide-${key}-${shot.n}.jpg (tick ${tick})`);
        }
    } catch (error) {
        failed++;
        console.error(`${key} ${query}: ${error.message.split("\n")[0]}`);
    } finally {
        await page.close();
    }
}

const queue = [...pages.values()];
await Promise.all(Array.from({ length: PAGES_AT_ONCE }, async () => {
    while (queue.length) await shoot(queue.shift());
}));
await browser.close();
server.close();
if (failed) process.exit(1);
