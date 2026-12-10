import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { metronomeBeat, OVERLAY_DEFAULTS, parseOverlays, serializeOverlays, tickClock } from "../src/core/overlays.js";
import { PrayerLog } from "../src/core/prayerLog.js";

test("a check on the prayer held since last tick is prayed, a new one is a flick, a wrong one is missed", () => {
    const log = new PrayerLog();
    log.begin(1, "magic");
    assert.equal(log.check("magic", true), "prayed");
    log.end("magic");
    log.begin(2, null);
    assert.equal(log.check("missiles", true), "flicked");
    log.end("missiles");
    log.begin(3, "missiles");
    assert.equal(log.check("melee", false), "missed");
    log.end(null);
    assert.deepEqual(log.totals, { checks: 3, prayed: 1, flicked: 1, missed: 1 });
    assert.deepEqual(
        log.recent.map((r) => [r.tick, r.overhead, r.checks.map((c) => c.result)]),
        [
            [1, "magic", ["prayed"]],
            [2, "missiles", ["flicked"]],
            [3, null, ["missed"]],
        ],
    );
});

test("one attack asked about twice in a tick counts once, and checks outside a tick are ignored", () => {
    const log = new PrayerLog();
    assert.equal(log.check("magic", false), null);
    log.begin(1, null);
    assert.equal(log.check("magic", false), "missed");
    assert.equal(log.check("magic", false), null);
    assert.equal(log.check("melee", false), "missed");
    log.end(null);
    assert.equal(log.check("magic", false), null);
    assert.equal(log.totals.checks, 2);
});

test("the log keeps only the last ticks and restarts clean", () => {
    const log = new PrayerLog(3);
    for (let tick = 1; tick <= 5; tick++) {
        log.begin(tick, null);
        log.check("magic", false);
        log.end(null);
    }
    assert.deepEqual(log.recent.map((r) => r.tick), [3, 4, 5]);
    assert.equal(log.totals.missed, 5);
    log.reset();
    assert.equal(log.recent.length, 0);
    assert.equal(log.totals.checks, 0);
});

test("SimPlayer reports every protection check to the hook", () => {
    const seen: [string, boolean][] = [];
    SimPlayer.onPrayerCheck = (_, protection, prayed) => seen.push([protection, prayed]);
    try {
        const player = new SimPlayer("You", { x: 0, y: 0 } as never);
        player.overhead = "magic";
        assert.equal(player.protects("magic"), true);
        assert.equal(player.protects("melee"), false);
    } finally {
        SimPlayer.onPrayerCheck = null;
    }
    assert.deepEqual(seen, [
        ["magic", true],
        ["melee", false],
    ]);
});

test("overlay settings fall back to defaults for anything unreadable", () => {
    assert.deepEqual(parseOverlays(null), OVERLAY_DEFAULTS);
    assert.deepEqual(parseOverlays("not json"), OVERLAY_DEFAULTS);
    const read = parseOverlays(JSON.stringify({ metronome: false, metronomeCycle: 12, prayerStrip: "yes", fightTimer: false, extra: 1 }));
    assert.equal(read.metronome, false);
    assert.equal(read.metronomeCycle, OVERLAY_DEFAULTS.metronomeCycle);
    assert.equal(read.prayerStrip, OVERLAY_DEFAULTS.prayerStrip);
    assert.equal(read.fightTimer, false);
    assert.equal("extra" in read, false);
});

test("tick and flick counters start off, also for settings saved before they were optional", () => {
    assert.equal(OVERLAY_DEFAULTS.metronome, false);
    assert.equal(OVERLAY_DEFAULTS.prayerStrip, false);
    const old = parseOverlays(JSON.stringify({ metronome: true, metronomeCycle: 5, prayerStrip: true, fightTimer: false }));
    assert.equal(old.metronome, false);
    assert.equal(old.prayerStrip, false);
    assert.equal(old.metronomeCycle, 5);
    assert.equal(old.fightTimer, false);
    const chosen = { ...OVERLAY_DEFAULTS, metronome: true, prayerStrip: true };
    assert.deepEqual(parseOverlays(serializeOverlays(chosen)), chosen);
});

test("metronome beats run 1..cycle and timers read like the game's", () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5].map((t) => metronomeBeat(t, 4)), [1, 2, 3, 4, 1, 2]);
    assert.equal(metronomeBeat(7, 1), 1);
    assert.equal(tickClock(0), "0:00.0");
    assert.equal(tickClock(1), "0:00.6");
    assert.equal(tickClock(100), "1:00.0");
    assert.equal(tickClock(171), "1:42.6");
});

test("the FPS meter is off by default, also for settings saved before it existed", () => {
    assert.equal(OVERLAY_DEFAULTS.fpsMeter, false);
    assert.equal(parseOverlays(JSON.stringify({ metronome: true, version: 2 })).fpsMeter, false);
    assert.equal(parseOverlays(JSON.stringify({ fpsMeter: true, version: 2 })).fpsMeter, true);
});
