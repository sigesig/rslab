import { test } from "node:test";
import assert from "node:assert/strict";
import { HISTORY_LENGTH, addToHistory, anyBest, newAttempt, noteCombat, takeOverAttempt, updateBest } from "../src/core/attempts.js";
import type { AttemptLog, AttemptSummary, Outcome } from "../src/core/attempts.js";
import { avoidableHits, compareHalves, damagePerMinute, killers, missedShare, triesOf, variantsOf } from "../src/core/progress.js";

function go(at: number, outcome: Outcome, { ticks = 100, practice = false, variant = "" } = {}): AttemptLog {
    const log = newAttempt("duke", at, "Max", practice, variant);
    noteCombat(log, 0);
    log.endTick = ticks;
    log.outcome = outcome;
    return log;
}

const save = (logs: AttemptLog[]) => logs.reduce((history, log) => addToHistory(history, log), [] as AttemptSummary[]);

const entry = (at: number, outcome: Outcome, rest: Partial<AttemptSummary> = {}): AttemptSummary => ({ at, outcome, ticks: 100, taken: 0, dealt: 0, practice: false, ...rest });

test("a saved try keeps its hits, prayers, gear and what hurt most", () => {
    const log = go(5, "death", { variant: "Awakened" });
    for (const [source, damage] of [["Duke", 30], ["Gas", 20], ["Duke", 0], ["Vent", 10], ["Poison", 2], ["Eye", 0]] as const) log.taken.push({ tick: 1, source, style: "", damage });
    log.prayers.push({ tick: 1, prayed: true }, { tick: 2, prayed: false });
    const [saved] = save([log]);
    assert.equal(saved.hits, 6);
    assert.equal(saved.prayerChecks, 2);
    assert.equal(saved.prayerMissed, 1);
    assert.equal(saved.gear, "Max");
    assert.equal(saved.variant, "Awakened");
    assert.deepEqual(saved.sources?.map((s) => s.source), ["Duke", "Gas", "Vent"]);
});

test("practice runs, take-overs and restarts neither count as tries nor push tries out", () => {
    const tries = Array.from({ length: HISTORY_LENGTH }, (_, i) => go(i, "death"));
    const noise = Array.from({ length: 30 }, (_, i) => go(100 + i, i % 2 ? "restart" : "kill", { practice: i % 2 === 0 }));
    const over = takeOverAttempt(tries[3], 50, 200);
    over.endTick = 90;
    over.outcome = "kill";
    const history = save([...tries, ...noise, over]);
    assert.deepEqual(triesOf(history).map((t) => t.at), tries.map((t) => t.startedAt));
    assert.equal(history.length, HISTORY_LENGTH * 2);
});

test("each version of a fight keeps its own last tries, newest version first", () => {
    const history = save([...Array.from({ length: 25 }, (_, i) => go(i, "kill")), ...Array.from({ length: 3 }, (_, i) => go(50 + i, "death", { variant: "Awakened" }))]);
    assert.deepEqual(variantsOf(history), ["Awakened", ""]);
    assert.equal(triesOf(history, "Awakened").length, 3);
    assert.deepEqual(triesOf(history).map((t) => t.at), Array.from({ length: 20 }, (_, i) => i + 5));
});

test("tries saved before prayers were recorded read as unknown, not as perfect", () => {
    assert.equal(missedShare(entry(1, "kill")), null);
    assert.equal(missedShare(entry(1, "kill"), entry(2, "kill", { prayerChecks: 4, prayerMissed: 1 })), 0.25);
    assert.deepEqual(variantsOf([entry(1, "kill")]), [""]);
});

test("damage is per minute, over all the tries' time", () => {
    assert.equal(damagePerMinute(entry(1, "death", { ticks: 50, taken: 99 }), entry(2, "kill", { ticks: 150, taken: 101 })), 100);
    assert.equal(damagePerMinute(entry(1, "death", { ticks: 0, taken: 9 })), null);
});

test("the latest half is compared with as many tries before it", () => {
    const tries = [
        entry(0, "kill", { ticks: 999 }),
        entry(1, "death"),
        entry(2, "death"),
        entry(3, "kill", { ticks: 300 }),
        entry(4, "kill", { ticks: 200 }),
        entry(5, "kill", { ticks: 220 }),
        entry(6, "death"),
    ];
    assert.equal(compareHalves(tries.slice(0, 5)), null);
    const { before, latest } = compareHalves(tries)!;
    assert.deepEqual([before.tries, before.kills, before.killTicks], [3, 1, 300]);
    assert.deepEqual([latest.tries, latest.kills, latest.killTicks], [3, 2, 210]);
});

test("each version of a fight has its own best", () => {
    const slow = updateBest({}, go(1, "kill", { ticks: 300 }));
    const zuk = updateBest(slow.bests, go(2, "kill", { ticks: 50, variant: "From wave 69" }));
    assert.equal(zuk.isNew, true);
    assert.equal(zuk.previous, null);
    assert.equal(anyBest(zuk.bests, "duke")?.ticks, 300);
    const only = updateBest({}, go(2, "kill", { ticks: 50, variant: "Awakened" })).bests;
    assert.deepEqual([anyBest(only, "duke")?.ticks, anyBest(only, "duke")?.variant], [50, "Awakened"]);
    assert.equal(anyBest(only, "du"), null);
});

test("killers and avoidable hits add up over the tries, and old tries have none", () => {
    const log = go(3, "death");
    log.killedBy = "Acid";
    const [saved] = addToHistory([], log, [{ source: "Acid", hits: 2, damage: 20, mistake: "dodge" } as never]);
    assert.equal(saved.killedBy, "Acid");
    assert.deepEqual(saved.avoidable, [{ source: "Acid", hits: 2, damage: 20 }]);
    const tries = [entry(1, "death"), entry(2, "death", { killedBy: "Fire", avoidable: [{ source: "Fire", hits: 1, damage: 90 }, { source: "Acid", hits: 1, damage: 5 }] }), entry(4, "death", { killedBy: "Acid" }), saved];
    assert.deepEqual(killers(tries), [{ source: "Acid", deaths: 2 }, { source: "Fire", deaths: 1 }]);
    assert.deepEqual(avoidableHits(tries), [{ source: "Fire", hits: 1, damage: 90 }, { source: "Acid", hits: 3, damage: 25 }]);
    assert.equal(avoidableHits([entry(1, "death")]), null);
});

test("a try with many avoidable sources keeps the ones that did the most damage", () => {
    const small = ["a", "b", "c", "d", "e", "f"].map((source) => ({ source, hits: 5, damage: 10 }));
    const [saved] = addToHistory([], go(1, "death"), [...small, { source: "Crystal bomb", hits: 1, damage: 60 }]);
    assert.equal(saved.avoidable?.length, 6);
    assert.deepEqual(saved.avoidable?.[0], { source: "Crystal bomb", hits: 1, damage: 60 });
});
