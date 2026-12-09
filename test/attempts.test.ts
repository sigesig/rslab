import { test } from "node:test";
import assert from "node:assert/strict";
import { addToHistory, fightTicks, formatTicks, HISTORY_LENGTH, newAttempt, noteCombat, summarize, tickAt, updateBest } from "../src/core/attempts.js";
import type { AttemptLog } from "../src/core/attempts.js";

function kill(ticks: number, startedAt = 1000, practice = false): AttemptLog {
    const log = newAttempt("vorkath", startedAt, "max", practice);
    noteCombat(log, 10);
    log.endTick = 10 + ticks;
    log.outcome = "kill";
    return log;
}

test("the fight clock starts at the first hit, not at the end of the countdown", () => {
    const log = newAttempt("zulrah", 0);
    log.endTick = 40;
    assert.equal(fightTicks(log), 40);
    noteCombat(log, 15);
    noteCombat(log, 12);
    noteCombat(log, 30);
    assert.equal(log.firstCombatTick, 12);
    assert.equal(fightTicks(log), 28);
});

test("damage taken adds up per source, biggest first, and dps is per fight second", () => {
    const log = newAttempt("zulrah", 0);
    noteCombat(log, 0);
    log.taken.push({ tick: 1, source: "Zulrah", style: "range", damage: 20 });
    log.taken.push({ tick: 3, source: "Venom", style: "venom", damage: 6 });
    log.taken.push({ tick: 5, source: "Zulrah", style: "magic", damage: 15 });
    log.taken.push({ tick: 6, source: "Snakeling", style: "magic", damage: 0 });
    log.dealt.push({ tick: 2, target: "Zulrah", damage: 30 }, { tick: 4, target: "Zulrah", damage: 0 });
    log.prayers.push({ tick: 1, prayed: true }, { tick: 5, prayed: false });
    log.endTick = 50;
    const stats = summarize(log);
    assert.equal(stats.damageTaken, 41);
    assert.equal(stats.hitsTaken, 4);
    assert.deepEqual(stats.bySource, [
        { source: "Zulrah", damage: 35, hits: 2 },
        { source: "Venom", damage: 6, hits: 1 },
        { source: "Snakeling", damage: 0, hits: 1 },
    ]);
    assert.equal(stats.damageDealt, 30);
    assert.equal(stats.dps, 1);
    assert.equal(stats.prayerChecks, 2);
    assert.equal(stats.prayerMissed, 1);
});

test("a fight that never started has no dps", () => {
    assert.equal(summarize(newAttempt("x", 0)).dps, 0);
});

test("kill times read like the game's timers", () => {
    assert.equal(formatTicks(0), "0:00.0");
    assert.equal(formatTicks(1), "0:00.6");
    assert.equal(formatTicks(100), "1:00.0");
    assert.equal(formatTicks(251), "2:30.6");
});

test("only faster real kills become personal bests", () => {
    const first = updateBest({}, kill(200));
    assert.equal(first.isNew, true);
    assert.equal(first.previous, null);
    assert.equal(first.bests.vorkath.ticks, 200);

    const slower = updateBest(first.bests, kill(250));
    assert.equal(slower.isNew, false);
    assert.equal(slower.bests.vorkath.ticks, 200);

    const same = updateBest(first.bests, kill(200));
    assert.equal(same.isNew, false);

    const faster = updateBest(first.bests, kill(150));
    assert.equal(faster.isNew, true);
    assert.equal(faster.previous?.ticks, 200);
    assert.equal(faster.bests.vorkath.ticks, 150);

    assert.equal(updateBest({}, kill(100, 0, true)).isNew, false);
    const died = kill(100);
    died.outcome = "death";
    assert.equal(updateBest({}, died).isNew, false);
});

test("history keeps the newest attempts first and drops unfinished ones", () => {
    let history = addToHistory([], newAttempt("x", 0));
    assert.equal(history.length, 0);
    for (let i = 0; i < HISTORY_LENGTH + 5; i++) history = addToHistory(history, kill(100 + i, i));
    assert.equal(history.length, HISTORY_LENGTH);
    assert.equal(history[0].at, HISTORY_LENGTH + 4);
    assert.equal(history[0].ticks, 100 + HISTORY_LENGTH + 4);
});

test("a moment in the recording maps to the last tick that had happened by then", () => {
    const times = [0, 600, 1200, 1800];
    assert.equal(tickAt(times, -5), 0);
    assert.equal(tickAt(times, 0), 0);
    assert.equal(tickAt(times, 599), 0);
    assert.equal(tickAt(times, 600), 1);
    assert.equal(tickAt(times, 1700), 2);
    assert.equal(tickAt(times, 99999), 3);
    assert.equal(tickAt([], 50), 0);
});
