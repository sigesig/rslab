// The buttons and windows around the fights, pressed with a real mouse: a sim's sidebar, settings, guide, loadout and
// death screen, and the site's own pages. page-ui.js does the looking.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const pageUi = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "page-ui.js"), "utf8");
const SIZES = [
    { width: 1120, height: 640 },
    { width: 1366, height: 650 },
    { width: 1920, height: 1080 },
];
const CLICK = { timeout: 4000 };
const firstLine = (error) => error.message.split("\n").find((line) => /intercepts|not visible|outside|Timeout/.test(line))?.trim() ?? error.message.split("\n")[0];

/** The page has to have __audit (its clock is the check's, so nothing moves under the mouse). */
export async function checkSimUi(page) {
    const problems = [];
    const add = (what, detail = "") => problems.push({ check: "ui", what, detail, count: 1 });
    await page.evaluate(pageUi);
    const look = async (where) => {
        for (const size of SIZES) {
            await page.setViewportSize(size);
            await page.waitForTimeout(60);
            for (const what of await page.evaluate(() => window.__ui.audit())) add(`${where}: ${what}`, `${size.width}x${size.height}`);
        }
    };
    const press = async (name, options = {}) => {
        const button = page.getByRole(options.role ?? "button", { name, exact: options.exact ?? true }).first();
        try {
            await button.click(CLICK);
            await page.waitForTimeout(80);
            return true;
        } catch (error) {
            add(`"${name}" can't be pressed`, firstLine(error));
            return false;
        }
    };

    /** Escape closes the window that is open, and only that: the game keeps its tab. */
    const escape = async (name) => {
        const before = await page.evaluate(() => window.__audit.openTabName());
        await page.keyboard.press("Escape");
        await page.waitForTimeout(80);
        const left = page.locator('[role=dialog]:visible');
        if (await left.count()) {
            add(`Escape doesn't close ${name}`);
            // By hand, wherever its button is, so the rest can still be checked.
            await page.evaluate(() => [...document.querySelectorAll("[role=dialog] button")].find((button) => /close|cancel|done|✕|^x$/i.test(button.ariaLabel || button.innerText))?.click());
            await page.waitForTimeout(80);
        }
        const after = await page.evaluate(() => window.__audit.openTabName());
        if (before !== after) add(`Escape in ${name} also switches the game's tab`, `${before} to ${after}`);
    };

    await look("fight");
    if (await press("Settings")) {
        const tabs = await page.getByRole("tab").allInnerTexts();
        if (tabs.length < 2) add("the Settings window has no tabs");
        for (const tab of tabs) {
            if (!(await press(tab, { role: "tab" }))) continue;
            await look(`Settings, ${tab}`);
            const picked = await page.getByRole("tab", { name: tab, exact: true }).first().getAttribute("aria-selected");
            if (picked !== "true") add(`the ${tab} tab doesn't open`);
            const { found } = await page.evaluate(() => window.__ui.toggles());
            found.forEach((what) => add(`Settings, ${tab}: ${what}`));
        }
        await escape("Settings");
    }
    for (const window of [/^Guide/, /^(Replays|Stats)/, /^Loadout$/]) {
        const button = page.locator("#right_panel").getByRole("button", { name: window }).first();
        if (!(await button.isVisible())) continue;
        const name = (await button.innerText()).trim();
        try {
            await button.click(CLICK);
        } catch (error) {
            add(`"${name}" can't be pressed`, firstLine(error));
            continue;
        }
        await page.waitForTimeout(150);
        await look(name);
        await escape(name);
    }

    // The game's own tabs are painted on the canvas: each has to paint and take a right click, armed or not.
    for (const tab of [...(await page.evaluate(() => window.__audit.tabNames())), "unarmed", null]) {
        try {
            if (tab === "unarmed") await page.evaluate(() => window.__audit.unarm());
            const at = await page.evaluate((name) => window.__audit.openTab(name), tab === "unarmed" ? "COMBAT" : tab);
            await page.mouse.click(at.x, at.y, { button: "right" });
            await page.mouse.move(5, 5);
        } catch (error) {
            add(`the game's ${tab ?? "closed"} tab crashes`, error.message.split("\n")[0]);
        }
    }
    await page.evaluate(() => window.__audit.openTab("INVENTORY"));

    const ticks = () => page.evaluate(() => window.simDebug.trainer.world.isPaused);
    const alive = () => page.evaluate(() => window.simDebug.Trainer.player?.currentStats.hitpoint > 0 && window.simDebug.trainer.region.players.length > 0);
    await page.evaluate(() => window.__audit.restart());
    await page.evaluate(() => window.__audit.die());
    const again = page.getByRole("button", { name: /^(Try again|Retry|New raid|Start again)/ }).first();
    try {
        await again.waitFor({ state: "visible", timeout: 5000 });
        await look("Death screen");
        const settings = page.locator("#right_panel").getByRole("button", { name: "Settings", exact: true }).first();
        if (await settings.click({ timeout: 1000 }).then(() => true, () => false)) {
            await page.getByLabel("Search settings").pressSequentially("a b");
            await page.keyboard.press("Enter");
            await page.waitForTimeout(80);
            const restarted = await alive();
            await page.getByLabel("Search settings").fill(""); // Escape in a filled search box only empties it
            await page.keyboard.press("Escape");
            await page.waitForTimeout(80);
            if (restarted) {
                add("typing in Settings while dead starts the fight again");
                await page.evaluate(() => window.__audit.die());
            }
        }
        await again.click(CLICK);
        await page.waitForTimeout(600);
        await page.evaluate(() => window.__audit.play(8));
        if (!(await alive())) add("Try again doesn't bring the player back");
        if (await ticks()) add("the fight stays paused after Try again");
    } catch (error) {
        add("no working way back in after a death", firstLine(error));
    }
    await page.evaluate(() => (window.simDebug.practice.invincible = true));
    const fresh = page.locator(".fight-buttons button").first();
    try {
        await fresh.click(CLICK);
        await page.evaluate(() => window.__audit.play(3));
        if (!(await alive())) add("the restart button leaves no player");
    } catch (error) {
        add("the restart button can't be pressed", firstLine(error));
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    return problems;
}

/** The homescreen at desktop and phone size, every boss's entry on it, and the loadout builder for every boss. */
export async function checkSitePages(browser, base, listen, root) {
    const results = [];
    const cards = [];
    for (const key of readdirSync(join(root, "src/bosses"))) if (existsSync(join(root, "src/bosses", key, "sim.tsx"))) cards.push((await import(pathToFileURL(join(root, "src/bosses", key, "card.ts")).href)).card);
    const ready = cards.filter((card) => card.status === "ready");

    const visit = async (name, run) => {
        const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
        const page = await context.newPage();
        const heard = listen(page, base);
        const problems = [];
        const add = (what, detail = "") => problems.push({ check: "ui", what, detail, count: 1 });
        try {
            await page.addInitScript(() => localStorage.setItem("rs-lab-accel-notice", "1"));
            await run(page, add);
        } catch (error) {
            add(`stopped: ${error.message.split("\n")[0]}`);
        }
        problems.push(...heard());
        await context.close();
        results.push({ name, problems });
    };
    const look = async (page, add, where) => {
        for (const what of await page.evaluate(() => window.__ui.audit(document.body))) add(what, `${where ? `${where}, ` : ""}${page.viewportSize().width}x${page.viewportSize().height}`);
    };

    await visit("homescreen", async (page, add) => {
        await page.goto(`${base}/index.html`, { waitUntil: "networkidle" });
        await page.evaluate(pageUi);
        for (const size of [...SIZES, { width: 390, height: 844 }]) {
            await page.setViewportSize(size);
            await look(page, add);
        }
        await page.setViewportSize(SIZES[0]);
        for (const card of ready) {
            const row = page.locator(".boss-row", { has: page.getByText(card.name, { exact: true }) }).first();
            await row.click(CLICK).catch((error) => add(`${card.name} can't be picked`, firstLine(error)));
            await page.waitForTimeout(120);
            await look(page, add, card.name);
            const links = await page.locator('a[href*="play.html"]').evaluateAll((all) => all.map((a) => a.getAttribute("href")));
            if (!links.some((href) => new URL(href, "http://x").searchParams.get("sim") === card.key)) add(`${card.name} has no link to its fight`);
        }
    });
    await visit("loadout builder", async (page, add) => {
        for (const card of ready) {
            await page.goto(`${base}/builder.html?boss=${card.key}`, { waitUntil: "networkidle" });
            await page.evaluate(pageUi);
            if ((await page.locator("button").count()) < 3) add(`${card.key}: the builder is empty`);
            await look(page, add, card.key);
        }
    });
    return results;
}
