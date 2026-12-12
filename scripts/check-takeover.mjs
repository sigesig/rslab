#!/usr/bin/env node
// Checks that a replay take-over puts each sim back exactly: opens play.html?sim=<key>&seed=7 in headless Chromium,
// lets the fight start, then plays TICKS ticks by hand with seeded dice, winds the fight back to tick REWIND
// (src/site/replay/takeover.ts) and plays the same ticks again, comparing the player, every npc, projectile and
// entity each tick. A difference means game state the history doesn't reach (a module or closure variable, a
// running generator, wall-clock time). Prints one line per sim with the history's size and its cost per tick.
// Needs `npm run build` first and Playwright installed.
// Usage: node scripts/check-takeover.mjs [key ...]   (default: every sim under src/bosses)
import { createServer } from "node:http";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const { chromium } = createRequire(import.meta.url)("playwright");
const TICKS = 60;
const REWIND = 20;
/** Ticks the fight runs on its own (player attacking) before the check starts. */
const WARM_UP = 8;

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
    const path = join(dist, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!path.startsWith(dist) || !existsSync(path)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(readFileSync(path));
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const base = `http://127.0.0.1:${server.address().port}`;

const sims = process.argv.length > 2 ? process.argv.slice(2) : readdirSync(join(root, "src", "bosses")).filter((key) => existsSync(join(root, "src", "bosses", key, "sim.tsx")));

/** Runs in the page: the check itself. */
async function check({ ticks, rewind, warmUp }) {
    const D = window.simDebug;
    const T = D.Trainer;
    const region = T.player.region;
    const world = region.world;
    const X = D.takeover;
    const V = D.Viewport.viewport;
    const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
    const target = region.mobs.find((m) => m.currentStats?.hitpoint > 0 && (!m.canBeAttacked || m.canBeAttacked()));
    if (target) T.player.setAggro(target);
    await sleep(warmUp * 600);
    world.stopTicking();
    await sleep(700);
    // The game's dice live in an object the history keeps, so a rewind rolls the same numbers again. Drawing and
    // client ticks roll dice of their own (three.js uuids for spot animation meshes, frame sounds): those get a
    // constant so they never shift the game's sequence.
    const dice = { seed: 987654321 };
    const renderDice = () => (new Error().stack || "").includes("addSpotAnim");
    const roll = () => {
        if (renderDice()) return 0.5;
        dice.seed = (dice.seed * 1103515245 + 12345) % 2147483648;
        return dice.seed / 2147483648;
    };
    const constant = () => 0.5;
    X.Random.setRandom(() => Math.random());
    X.addTakeoverRoot(() => dice);
    Math.random = constant;
    const draw = V.draw.bind(V);
    V.draw = (w) => {
        const game = Math.random;
        Math.random = constant;
        try {
            return draw(w);
        } finally {
            Math.random = game;
        }
    };
    let clock = 1e6;
    const step = () => {
        Math.random = roll;
        world.tickWorld();
        Math.random = constant;
        for (let i = 0; i < 30; i++) {
            clock += 20;
            world.tickClient(i / 30, clock);
            if (i % 10 === 0) V.draw(world);
        }
    };
    const fingerprint = () =>
        JSON.stringify({
            players: region.players.map((p) => [p.location.x, p.location.y, p.currentStats.hitpoint, p.currentStats.prayer, p.attackDelay, p.aggro?.mobName?.() ?? null, p.dying]),
            mobs: [...region.mobs, ...region.newMobs].map((m) => [m.mobName?.(), m.location.x, m.location.y, m.currentStats?.hitpoint, m.attackDelay, m.dying, m.aggro ? 1 : 0]),
            projectiles: region.projectiles.map((q) => [q.damage, q.remainingDelay]),
            // One-shot spot graphics end when their animation does, on the render clock, which keeps running while
            // the rewound models load; they carry no fight state.
            entities: region.entities.filter((e) => e.spotAnimId === undefined).length,
            items: Object.keys(region.groundItems).length,
        });
    const history = X.fightHistory(region);
    const costs = [];
    const first = [];
    for (let tick = 0; tick <= ticks; tick++) {
        if (tick > 0) step();
        const started = performance.now();
        history.capture(tick);
        costs.push(performance.now() - started);
        first.push(fingerprint());
    }
    clock = 1e6 + rewind * 600;
    X.windBack(region, history, rewind);
    // The take-over rebuilds every model; let them load (the game counts down meanwhile) before playing on.
    await sleep(2000);
    let differs = fingerprint() === first[rewind] ? null : rewind;
    for (let tick = rewind + 1; tick <= ticks && differs === null; tick++) {
        step();
        if (fingerprint() !== first[tick]) differs = tick;
    }
    costs.sort((a, b) => a - b);
    return { differs, objects: history.objects, values: history.size, msPerTick: costs[costs.length >> 1] };
}

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
let failed = 0;
for (const sim of sims) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    try {
        await page.goto(`${base}/play.html?sim=${sim}&seed=7`);
        await page.waitForFunction(() => window.simDebug?.fightLog?.live && window.simDebug.fightLog.liveTick >= 2, null, { timeout: 240_000 });
        const r = await page.evaluate(check, { ticks: TICKS, rewind: REWIND, warmUp: WARM_UP });
        if (r.differs !== null) failed++;
        const verdict = r.differs === null ? `same for ${TICKS - REWIND} ticks after the rewind` : `DIFFERS from tick ${r.differs}`;
        console.log(`${sim.padEnd(22)} ${verdict.padEnd(36)} ${String(r.objects).padStart(6)} objects, ${(r.values / (TICKS + 1)).toFixed(0).padStart(6)} values/tick, ${r.msPerTick.toFixed(2)} ms/tick`);
    } catch (error) {
        failed++;
        console.log(`${sim.padEnd(22)} failed: ${error.message.split("\n")[0]}`);
    }
    await page.close();
}
await browser.close();
server.close();
process.exitCode = failed > 0 ? 1 : 0;
