import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { newAttempt } from "../src/core/attempts.js";
import type { HitTaken } from "../src/core/attempts.js";
import { deathReport, explain, mistakes } from "../src/core/deathReport.js";
import type { HitTip, TipOf } from "../src/core/deathReport.js";
import { deaths as araxxor } from "../src/bosses/araxxor/deaths.js";
import { deaths as barrows } from "../src/bosses/barrows/deaths.js";
import { deaths as cerberus } from "../src/bosses/cerberus/deaths.js";
import { deaths as colosseum } from "../src/bosses/colosseum/deaths.js";
import { deaths as cox } from "../src/bosses/cox/deaths.js";
import { deaths as doom } from "../src/bosses/doom/deaths.js";
import { deaths as duke } from "../src/bosses/duke/deaths.js";
import { deaths as fightcaves } from "../src/bosses/fightcaves/deaths.js";
import { deaths as graardor } from "../src/bosses/graardor/deaths.js";
import { deaths as grotesqueGuardians } from "../src/bosses/grotesque-guardians/deaths.js";
import { deaths as hueycoatl } from "../src/bosses/hueycoatl/deaths.js";
import { deaths as hunllef } from "../src/bosses/hunllef/deaths.js";
import { deaths as hydra } from "../src/bosses/hydra/deaths.js";
import { deaths as inferno } from "../src/bosses/inferno/deaths.js";
import { deaths as kreearra } from "../src/bosses/kreearra/deaths.js";
import { deaths as kril } from "../src/bosses/kril/deaths.js";
import { deaths as leviathan } from "../src/bosses/leviathan/deaths.js";
import { deaths as muspah } from "../src/bosses/muspah/deaths.js";
import { deaths as toa } from "../src/bosses/toa/deaths.js";
import { deaths as tormentedDemons } from "../src/bosses/tormented-demons/deaths.js";
import { deaths as vardorvis } from "../src/bosses/vardorvis/deaths.js";
import { deaths as vorkath } from "../src/bosses/vorkath/deaths.js";
import { deaths as whisperer } from "../src/bosses/whisperer/deaths.js";
import { deaths as yama } from "../src/bosses/yama/deaths.js";
import { deaths as zilyana } from "../src/bosses/zilyana/deaths.js";
import { deaths as zulrah } from "../src/bosses/zulrah/deaths.js";

const TIPS: Record<string, Record<string, HitTip>> = {
    araxxor, barrows, cerberus, colosseum, cox, doom, duke, fightcaves, graardor, "grotesque-guardians": grotesqueGuardians, hueycoatl, hunllef, hydra,
    inferno, kreearra, kril, leviathan, muspah, toa, "tormented-demons": tormentedDemons, vardorvis, vorkath, whisperer, yama, zilyana, zulrah,
};

const FIXTURE: Record<string, HitTip> = {
    Acid: { act: "Move", pray: null },
    "Boss/melee": { act: "Step back", pray: null },
    Roar: { act: "Nothing to dodge", chip: true },
    Shot: { act: "Pray its colour" },
};
const tipOf: TipOf = (source, style) => FIXTURE[`${source}/${style}`] ?? FIXTURE[source] ?? null;

const hit = (tick: number, source: string, damage: number, more: Partial<HitTaken> = {}): HitTaken => ({ tick, source, style: "typeless", damage, up: null, ...more });

function died(taken: HitTaken[], endTick = 100) {
    const log = newAttempt("test", 0);
    log.taken.push(...taken);
    log.endTick = endTick;
    log.outcome = "death";
    return log;
}

test("a hit is a prayer mistake only when the prayer that stops it was down", () => {
    assert.equal(explain(hit(1, "Boss", 20, { style: "magic", up: "missiles" }), tipOf).mistake, "prayer");
    assert.equal(explain(hit(1, "Boss", 20, { style: "magic", up: "missiles" }), tipOf).act, "Protect from Magic");
    const through = explain(hit(1, "Boss", 20, { style: "magic", up: "magic" }), tipOf);
    assert.deepEqual([through.mistake, through.through, through.act], [null, true, "Eat a little earlier"]);
    assert.equal(explain(hit(1, "Shot", 20, { need: "magic", up: null }), tipOf).protection, "magic");
    assert.equal(explain(hit(1, "Boss", 20, { style: "magic", up: undefined }), tipOf).mistake, null, "nothing known about the prayer");
});

test("a tip can say that moving is the answer, or that nothing is", () => {
    assert.deepEqual([explain(hit(1, "Boss", 20, { style: "melee", up: "melee" }), tipOf).mistake, explain(hit(1, "Boss", 20, { style: "slash" }), tipOf).act], ["dodge", "Step back"]);
    assert.equal(explain(hit(1, "Roar", 20, { style: "magic" }), tipOf).mistake, null);
    assert.equal(explain(hit(1, "Something new", 20), tipOf).mistake, null);
});

test("the report ends on the killing hit and leaves out splashes and old hits", () => {
    const report = deathReport(died([hit(10, "Acid", 40), hit(85, "Acid", 10), hit(90, "Roar", 0), hit(100, "Acid", 30, { hp: 12 })]), tipOf)!;
    assert.deepEqual(report.hits.map((h) => h.tick), [85, 100]);
    assert.equal(report.killer.damage, 30);
    assert.equal(report.lesson, report.killer);
});

test("a hit landing on someone already dead didn't kill them", () => {
    const report = deathReport(died([hit(100, "Acid", 6, { hp: 6 }), hit(100, "Roar", 6, { hp: 0 })]), tipOf)!;
    assert.deepEqual([report.killer.source, report.hits.length], ["Acid", 1]);
});

test("an unavoidable killing hit points at the costliest mistake before it", () => {
    const taken = [hit(88, "Acid", 9), hit(90, "Shot", 25, { need: "magic" }), hit(92, "Acid", 9), hit(94, "Acid", 9), hit(100, "Roar", 5)];
    const report = deathReport(died(taken), tipOf)!;
    assert.equal(report.killer.mistake, null);
    assert.deepEqual([report.lesson?.source, report.lesson?.tick], ["Acid", 94]);
    assert.equal(deathReport(died([hit(100, "Roar", 5)]), tipOf)!.lesson, null);
});

test("a bigger mistake before the killing hit is the one to practise", () => {
    const report = deathReport(died([hit(95, "Shot", 60, { need: "magic" }), hit(100, "Acid", 5)]), tipOf)!;
    assert.deepEqual([report.killer.source, report.lesson?.source], ["Acid", "Shot"]);
});

test("a hit that says which prayer stops it finds the tip for that style", () => {
    assert.equal(explain(hit(1, "Boss", 20, { need: "melee" }), tipOf).act, "Step back");
});

test("no report without a death or without a hit", () => {
    assert.equal(deathReport(died([]), tipOf), null);
    assert.equal(deathReport({ ...died([hit(100, "Acid", 9)]), outcome: "kill" }, tipOf), null);
});

test("mistakes counts the avoidable hits of the whole attempt by source", () => {
    const log = died([hit(1, "Acid", 9), hit(2, "Acid", 0), hit(3, "Roar", 9), hit(50, "Acid", 4), hit(60, "Shot", 25, { need: "magic" })]);
    assert.deepEqual(mistakes(log, tipOf), [
        { source: "Acid", mistake: "dodge", hits: 2, damage: 13 },
        { source: "Shot", mistake: "prayer", hits: 1, damage: 25 },
    ]);
});

function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return sourceFiles(path);
        return /\.tsx?$/.test(entry.name) && !["deaths.ts", "guide.ts", "targets.ts", "gear.ts", "tiles.ts"].includes(entry.name) ? [path] : [];
    });
}

const SHARED = ["src/boss-kit"];
const DIRS: Record<string, string[]> = { cox: ["src/cox"], toa: ["src/toa"] };
const codeOf = (boss: string) => (DIRS[boss] ?? [`src/bosses/${boss}`]).flatMap(sourceFiles).map((path) => readFileSync(path, "utf8")).join("\n");

/** Names given to hits: the last argument of a hazard call, a projectile's source, a sim's own words for its sources. */
function namesIn(code: string): string[] {
    const names = new Set<string>();
    for (const line of code.split("\n")) {
        const hazard = line.match(/\.hazard\((.*)$/)?.[1] ?? line.match(/this\.(?:hazard|hurt|strikeTiles|hazardHit|splash)\((.*)$/)?.[1];
        for (const [, name] of (hazard ?? "").matchAll(/"([A-Z][^"]+)"/g)) names.add(name);
        for (const [, name] of line.matchAll(/source: "([A-Z][^"/]+)" \}/g)) names.add(name);
    }
    return [...names];
}

test("every named hit in a fight has a tip, and every tip has a hit", () => {
    const shared = SHARED.flatMap(sourceFiles).map((path) => readFileSync(path, "utf8")).join("\n");
    // The Inferno's monsters take their names from the SDK.
    const sdkNames = ".deps/osrs-sdk/src/sdk/EntityName.ts";
    const names = existsSync(sdkNames) ? readFileSync(sdkNames, "utf8") : Object.keys(inferno).map((key) => `"${key.split("/")[0]}"`).join();
    for (const [boss, tips] of Object.entries(TIPS)) {
        const code = codeOf(boss);
        const keys = new Set(Object.keys(tips).map((key) => key.split("/")[0]));
        for (const name of namesIn(code)) assert.ok(keys.has(name), `${boss}: no tip for "${name}"`);
        for (const key of keys) assert.ok([code, shared, names].some((text) => text.includes(`"${key}"`)), `${boss}: tip for "${key}", which nothing there is called`);
    }
});

test("every boss with a sim has tips, short enough for the death screen", () => {
    assert.deepEqual(Object.keys(TIPS).sort(), readdirSync("src/bosses").sort());
    for (const [boss, tips] of Object.entries(TIPS))
        for (const [key, tip] of Object.entries(tips)) {
            assert.ok(tip.act.length <= 42, `${boss} ${key}: act is ${tip.act.length} long`);
            assert.ok((tip.note?.length ?? 0) <= 75, `${boss} ${key}: note is ${tip.note?.length} long`);
        }
});
