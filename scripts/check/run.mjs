#!/usr/bin/env node
// Plays every sim in headless Chromium and fails on the kinds of bug the site has had: wrong tick length, units and
// objects facing the wrong way, hits that miss their projectile, things that aren't drawn or can't be clicked, missing
// files, crashes and broken buttons. Run it before a deploy; docs/CHECKS.md says what it covers and what it can't.
// Needs `npm run build` first and Playwright.
// Usage: npm run check [-- [scene ...] [--jobs N] [--ticks N] [--seed N] [--no-ui] [--list] [--selftest] [--shots]]
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { availableParallelism, freemem } from "node:os";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BREAKS } from "./breaks.mjs";
import { cacheTruth } from "./cache-truth.mjs";
import { KNOWN } from "./known.mjs";
import { scenarios } from "./scenarios.mjs";
import { sourceProblems } from "./source.mjs";
import { checkSimUi, checkSitePages } from "./ui.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const dist = join(root, "dist");
const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? Number(args.splice(args.indexOf(name), 2)[1]) : fallback);
const flagged = (name) => args.includes(name) && !!args.splice(args.indexOf(name), 1);
const TICKS = option("--ticks", 100);
/** The same seed plays the same fights; another one plays others. */
const SEED = option("--seed", 1);
const JOBS = option("--jobs", Math.max(1, Math.min(6, availableParallelism(), Math.floor(freemem() / 2 ** 31))));
const [LIST, SELFTEST, NO_UI, SHOTS] = ["--list", "--selftest", "--no-ui", "--shots"].map(flagged);
/** Banners and guide pictures come from `npm run art`; without them that is one finding, not one for every picture. */
const ART = existsSync(join(dist, "site-art"));
/** Which of a sim's model files the self-test leaves out: one well past the first few, without which nothing starts. */
const MISSING_FILE = 100;
const STALE = /isn't in the asset bundle|not present in the runtime pack/;
const LOAD_MS = 240_000;
/** Cloudflare Workers' limits on the static files of the free plan. */
const MAX_FILES = 20_000;
const MAX_FILE_BYTES = 25 * 2 ** 20;

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".gif": "image/gif", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".wasm": "application/wasm" };

/** dist/ over http with the live site's headers (_headers), so its content security policy applies here too. */
async function serve() {
    const rules = [];
    for (const line of existsSync(join(dist, "_headers")) ? readFileSync(join(dist, "_headers"), "utf8").split("\n") : []) {
        if (/^\//.test(line)) rules.push([line.trim().replace(/\*$/, ""), {}]);
        else if (/^\s+[\w-]+:/.test(line)) rules.at(-1)[1][line.slice(0, line.indexOf(":")).trim()] = line.slice(line.indexOf(":") + 1).trim();
    }
    const server = createServer((req, res) => {
        const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
        const path = join(dist, url === "/" ? "index.html" : url);
        if (!path.startsWith(dist) || !existsSync(path) || !statSync(path).isFile()) return res.writeHead(404).end();
        const headers = Object.assign({}, ...rules.filter(([prefix]) => url.startsWith(prefix)).map(([, own]) => own));
        res.writeHead(200, { ...headers, "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(readFileSync(path));
    });
    await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
    return { base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

/** Collects what [page] requests in vain, logs as an error or throws; the returned function empties the list. */
function listen(page, base) {
    const heard = [];
    const add = (check, what, detail = "") => heard.push({ check, what, detail, count: 1 });
    const file = (url) => url.replace(base, "").slice(0, 120);
    page.on("pageerror", (error) => add("errors", `page error: ${error.message.split("\n")[0]}`, error.stack?.split("\n")[1]?.trim()));
    page.on("console", (message) => {
        if (message.type() !== "error" || /^Failed to load resource/.test(message.text())) return;
        add("errors", `console error: ${message.text().split("\n")[0].slice(0, 200)}`);
    });
    page.on("response", (response) => response.status() >= 400 && (ART || !response.url().includes("/site-art/")) && add("assets", `missing file: ${file(response.url())}`, response.status()));
    page.on("requestfailed", (request) => request.failure()?.errorText !== "net::ERR_ABORTED" && add("assets", `failed to load: ${file(request.url())}`, request.failure()?.errorText));
    page.on("request", (request) => !request.url().startsWith(base) && !/^(blob|data):/.test(request.url()) && add("assets", `asks another site: ${request.url().slice(0, 120)}`));
    page.on("crash", () => add("errors", "the page crashed"));
    return () => heard.splice(0);
}

const merge = (problems) => {
    const by = new Map();
    for (const problem of problems) {
        const key = `${problem.check}|${problem.what}`;
        const seen = by.get(key);
        if (seen) seen.count += problem.count;
        else by.set(key, { ...problem });
    }
    return [...by.values()];
};

/** Plays one scene and returns what is wrong with it. [broken] puts one old bug back first. */
async function checkScene(browser, base, truth, scene, { ui, broken } = {}) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const heard = listen(page, base);
    const problems = [];
    let facts = {};
    try {
        // Software rendering brings up a notice about it that players with a graphics card never see.
        await page.addInitScript(() => localStorage.setItem("rs-lab-accel-notice", "1"));
        await page.addInitScript({ path: join(here, "page-clock.js") });
        await page.addInitScript((seed) => (window.__seed = seed), SEED);
        if (truth) await page.addInitScript((value) => (window.__cacheTruth = value), truth);
        if (broken?.missing) {
            let nth = 0;
            await page.route(/osrs-assets\/.*\.bin/, (route) => (++nth === MISSING_FILE ? route.fulfill({ status: 404 }) : route.continue()));
        }
        await page.goto(`${base}/play.html?${scene.query}&invincible=1`);
        const state = await page.waitForFunction(() => (document.querySelector("[role=alert].splash")?.innerText ?? (window.simDebug?.trainer && !document.querySelector(".splash") && window.simDebug.trainer.world.globalTickCounter > 0 && "ready")) || false, null, { timeout: LOAD_MS, polling: 250 });
        const said = await state.jsonValue();
        if (said !== "ready") throw new Error(`the sim doesn't start: ${said.replace(/\s+/g, " ")}`);
        await page.evaluate(() => window.__clock.start());
        await page.evaluate(readFileSync(join(here, "page-audit.js"), "utf8"));
        if (broken?.apply) await page.evaluate(broken.apply);
        const step = async (name, run) => {
            try {
                await run();
            } catch (error) {
                problems.push({ check: "errors", what: `${name} crashed: ${error.message.split("\n")[0].replace(/^page\.\w+: /, "")}`, detail: error.message.split("\n")[1]?.trim() ?? "", count: 1 });
            }
        };
        const audit = (name, ...rest) => step(name, () => page.evaluate(([fn, params]) => window.__audit[fn](...params), [name, rest]));
        await audit("restart");
        await audit("checkClock");
        await audit("restart");
        await audit("checkClickable");
        await audit("checkTiles");
        await audit("fight", TICKS, scene.quiet);
        await audit("restart");
        await audit("checkPickup");
        await audit("restart");
        await audit("checkOptions");
        if (ui) await step("ui", async () => problems.push(...(await checkSimUi(page))));
        const result = await page.evaluate(() => window.__audit.summary());
        problems.push(...result.problems);
        facts = result.facts;
        if (SHOTS) {
            mkdirSync(join(root, ".check"), { recursive: true });
            await page.screenshot({ path: join(root, ".check", `${scene.name.replace(/\W+/g, "-")}.png`) });
        }
    } catch (error) {
        problems.push({ check: "errors", what: error.message.split("\n")[0], detail: "", count: 1 });
    }
    problems.push(...heard());
    await context.close();
    return { problems: merge(problems), facts };
}

/** Runs [work] over [items], [JOBS] at a time. */
async function pool(items, work) {
    const queue = [...items];
    await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
        while (queue.length) await work(queue.shift());
    }));
}

function distProblems() {
    const problems = [];
    let files = 0;
    const walk = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const path = join(dir, entry.name);
            if (entry.isDirectory()) walk(path);
            else {
                files++;
                const { size } = statSync(path);
                if (size > MAX_FILE_BYTES) problems.push({ check: "deploy", what: `${path.slice(dist.length + 1)} is ${(size / 2 ** 20).toFixed(1)} MiB, over Cloudflare's 25`, detail: "", count: 1 });
            }
        }
    };
    walk(dist);
    if (!ART) problems.push({ check: "deploy", what: "no banners or guide pictures in dist/site-art: run `npm run art`, then build again", detail: "", count: 1 });
    if (files > MAX_FILES) problems.push({ check: "deploy", what: `${files} files, over Cloudflare's ${MAX_FILES}`, detail: "", count: 1 });
    return { problems, files };
}

const used = new Set();
const known = (scene, problem) => {
    const entry = KNOWN.find((k) => k.check === problem.check && k.what.test(problem.what) && (!k.scene || k.scene.test(scene)));
    if (entry) used.add(entry);
    return entry;
};
let failures = 0;
const report = { scenes: {} };
/** Findings already printed for another scene: something shared by every sim is told once. */
const told = new Map();
function print(name, problems, note = "") {
    const fresh = problems.filter((problem) => !known(name, problem));
    const old = problems.filter((problem) => known(name, problem));
    const news = fresh.filter(({ check, what }) => !told.has(`${check}|${what}`));
    failures += news.length;
    report.scenes[name] = { problems: fresh, known: old };
    console.log(`${fresh.length ? "FAIL" : "ok  "} ${name.padEnd(34)} ${note}`);
    for (const { check, what, detail, count } of news) console.log(`       ${check}: ${what}${detail ? ` (${detail})` : ""}${count > 1 ? ` x${count}` : ""}`);
    for (const { check, what } of news) told.set(`${check}|${what}`, name);
    const again = fresh.filter((problem) => !news.includes(problem));
    if (again.length) console.log(`       and ${again.length} already listed under ${[...new Set(again.map(({ check, what }) => told.get(`${check}|${what}`)))].join(", ")}`);
    for (const problem of old) console.log(`       known: ${problem.what} (${known(name, problem).why})`);
}

const list = await scenarios(root, SELFTEST ? [] : args, SEED).catch((error) => {
    console.error(error.message);
    process.exit(2);
});
if (LIST) {
    for (const { name } of list) console.log(name);
    process.exit(0);
}
if (!existsSync(join(dist, "play.html")) || !existsSync(join(dist, "osrs-assets/manifest.json"))) {
    console.error("No built site in dist/ (with its game assets). Run `npm run build` first.");
    process.exit(2);
}
let chromium;
try {
    ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
    console.error("The check needs Playwright: npm install --no-save playwright && npx playwright install chromium");
    process.exit(2);
}

const started = Date.now();
const truth = await cacheTruth(root);
if (!truth) console.log("No game cache in .cache-render: npc sizes, turn speeds and map object facing are not checked.");
const { base, close } = await serve();
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--mute-audio"] });

if (SELFTEST) {
    const wanted = args.length ? BREAKS.filter((broken) => args.some((arg) => broken.name.includes(arg) || broken.finds === arg)) : BREAKS;
    // Each bug's scene once as it is, so what the break adds is told apart from what was wrong already.
    const clean = new Map();
    await pool([...new Set(wanted.map((broken) => broken.scene))], async (name) => {
        const { problems } = await checkScene(browser, base, truth, list.find((scene) => scene.name === name), { ui: wanted.some((broken) => broken.scene === name && broken.finds === "ui") });
        clean.set(name, new Set(problems.map((problem) => `${problem.check}|${problem.what}`)));
    });
    await pool(wanted, async (broken) => {
        const { problems } = await checkScene(browser, base, truth, list.find((scene) => scene.name === broken.scene), { ui: broken.finds === "ui", broken });
        const caught = problems.find((problem) => problem.check === broken.finds && broken.says.test(problem.what) && !clean.get(broken.scene).has(`${problem.check}|${problem.what}`));
        if (!caught) failures++;
        console.log(`${caught ? "caught" : "MISSED"}  ${broken.name}${caught ? `\n          ${caught.check}: ${caught.what}${caught.detail ? ` (${caught.detail})` : ""}` : ""}`);
    });
} else {
    if (!args.length) {
        print("source", sourceProblems(root));
        const { problems, files } = distProblems();
        print("files", problems, `${files} of ${MAX_FILES}`);
        if (!NO_UI) await checkSitePages(browser, base, listen, root).then((pages) => pages.forEach(({ name, problems: found }) => print(name, merge(found))));
    }
    const seen = new Set();
    await pool(list, async (scene) => {
        const ui = !NO_UI && !seen.has(scene.sim);
        seen.add(scene.sim);
        const from = Date.now();
        const { problems, facts } = await checkScene(browser, base, truth, scene, { ui });
        print(scene.name, problems, `${Math.round((Date.now() - from) / 1000)} s, ${facts.ticks ?? 0} ticks, ${facts.projectiles ?? 0} projectiles, ${facts.timedHits ?? 0} hits timed, ${facts.clicked ?? 0} clickable, ${facts.locsFaced ?? 0} objects, hits ${facts.dealt ?? 0}/${facts.taken ?? 0}`);
        report.scenes[scene.name].facts = facts;
    });
    if (!args.length && !NO_UI) for (const entry of KNOWN) if (!used.has(entry)) console.log(`note: known finding no longer turns up, remove it from scripts/check/known.mjs: ${entry.what}`);
    mkdirSync(join(root, ".check"), { recursive: true });
    writeFileSync(join(root, ".check/report.json"), JSON.stringify(report, null, 1));
}
await browser.close();
close();
const took = `${Math.round((Date.now() - started) / 6000) / 10} min`;
if (STALE.test(JSON.stringify(report))) console.log("\nGraphics or sounds the code names are missing from the bundle. If the code is newer than your assets, run `npm run assets` and `npm run build`, then check again.");
console.log(failures ? `\n${failures} ${SELFTEST ? "old bugs missed" : "problems found"}, ${took}.` : `\nAll good, ${took}.`);
process.exitCode = failures ? 1 : 0;
