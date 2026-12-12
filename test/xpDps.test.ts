import { test } from "node:test";
import assert from "node:assert/strict";
import { DpsMeter, HitRoll, attackCalc, expectedHit, rate } from "../src/core/dpsMeter.js";
import { LIFETIME_MS, STACK_PX, UNGROUPED_DELAY_MS, XpDropQueue, XpSkill, dropAlpha, magicXp, wholeXp } from "../src/core/xpDrops.js";
import { OVERLAY_DEFAULTS, parseOverlays, serializeOverlays } from "../src/core/overlays.js";

test("hitpoints xp shows whole numbers, carrying the fractions tick to tick", () => {
    const totals = new Map<XpSkill, number>();
    const shown = [1, 2, 3, 4, 5, 6].map(() => wholeXp(totals, [{ skill: "hitpoint", xp: 1.33 }])[0]?.xp ?? 0);
    assert.deepEqual(shown, [1, 1, 1, 2, 1, 1]);
    assert.equal(shown.reduce((a, b) => a + b, 0), 7);
});

test("one tick's xp is one grouped drop with every skill's icon in skill order", () => {
    const queue = new XpDropQueue();
    const [line] = queue.add(0, [
        { skill: "hitpoint", xp: 13.3 },
        { skill: "strength", xp: 40 },
    ], 10, true);
    assert.deepEqual(line.skills, ["strength", "hitpoint"]);
    assert.equal(line.xp, 53);
    assert.equal(line.hit, 10);
});

test("ungrouped drops come one per skill, a moment apart, with the hit on the first only", () => {
    const queue = new XpDropQueue();
    const lines = queue.add(0, [
        { skill: "range", xp: 40 },
        { skill: "hitpoint", xp: 13.3 },
    ], 10, false);
    assert.deepEqual(lines.map((l) => [l.skills, l.xp, l.hit, l.bornMs]), [
        [["range"], 40, 10, 0],
        [["hitpoint"], 13, 0, UNGROUPED_DELAY_MS],
    ]);
});

test("drops fade only in the last fifth of their life and leave after it", () => {
    assert.equal(dropAlpha(0), 1);
    assert.equal(dropAlpha(LIFETIME_MS * 0.8), 1);
    assert.ok(Math.abs(dropAlpha(LIFETIME_MS * 0.9) - 0.5) < 1e-9);
    const queue = new XpDropQueue();
    queue.add(0, [{ skill: "magic", xp: 50 }], 0, true);
    assert.equal(queue.visible(LIFETIME_MS - 1).length, 1);
    assert.equal(queue.visible(LIFETIME_MS).length, 0);
});

test("drops of back-to-back ticks never overlap", () => {
    const queue = new XpDropQueue();
    queue.add(0, [{ skill: "attack", xp: 4 }], 1, true);
    queue.add(600, [{ skill: "attack", xp: 4 }], 1, true);
    queue.add(600, [{ skill: "attack", xp: 4 }], 1, true);
    const visible = queue.visible(600);
    for (let i = 1; i < visible.length; i++) assert.ok(visible[i - 1].rise - visible[i].rise >= STACK_PX - 1e-9);
});

test("a tick with less than one whole xp makes no drop", () => {
    const queue = new XpDropQueue();
    assert.deepEqual(queue.add(0, [{ skill: "hitpoint", xp: 0.4 }], 0, true), []);
});

const hit = (over: Partial<HitRoll> = {}): HitRoll => ({
    tick: 1,
    weapon: "Abyssal whip",
    style: "Lash (Slash)",
    target: "Vorkath",
    attackRoll: 30000,
    defenceRoll: 10000,
    accuracy: 0.5,
    maxHit: 40,
    damage: 12,
    landed: true,
    speedTicks: 4,
    special: false,
    ...over,
});

test("expected damage is chance times the middle of the hit range", () => {
    assert.equal(expectedHit({ accuracy: 0.5, maxHit: 40 }), 10);
    assert.equal(expectedHit({ accuracy: 1, maxHit: 0 }), 0);
    assert.equal(expectedHit({ accuracy: 1, maxHit: 41, minHit: 7 }), 24);
});

test("an attack's dps is its expected damage over its speed", () => {
    const calc = attackCalc([hit()])!;
    assert.equal(calc.perAttack, 10);
    assert.ok(Math.abs(calc.dps - 10 / 2.4) < 1e-9);
    assert.ok(Math.abs(rate(120, 100) - 2) < 1e-9);
    assert.equal(rate(10, 0), 0);
});

test("the meter groups a tick's hits into one attack and keeps specials apart", () => {
    const meter = new DpsMeter();
    meter.record(hit({ maxHit: 40 }));
    meter.record(hit({ maxHit: 20, damage: 0, landed: false }));
    meter.flush();
    assert.equal(meter.latest!.hits.length, 2);
    assert.equal(meter.latest!.perAttack, 15);
    meter.record(hit({ tick: 5, special: true, weapon: "Dragon claws" }));
    meter.flush();
    assert.equal(meter.latest!.hits.length, 2);
    assert.equal(meter.latestSpecial!.weapon, "Dragon claws");
    assert.deepEqual(meter.totals, { attacks: 2, hits: 3, landed: 2, damage: 24, specials: 1, maxDealt: 12 });
    meter.reset();
    assert.equal(meter.latest, null);
    assert.equal(meter.totals.hits, 0);
});

test("xp drops default on, the DPS panel off, and old saves pick up the new switches", () => {
    assert.equal(OVERLAY_DEFAULTS.xpDrops, true);
    assert.equal(OVERLAY_DEFAULTS.dpsPanel, false);
    const old = parseOverlays(JSON.stringify({ version: 2, fightTimer: false }));
    assert.equal(old.fightTimer, false);
    assert.equal(old.xpGrouped, true);
    const saved = parseOverlays(serializeOverlays({ ...OVERLAY_DEFAULTS, dpsPanel: true, xpDrops: false }));
    assert.equal(saved.dpsPanel, true);
    assert.equal(saved.xpDrops, false);
});

test("magic xp: base xp even on a splash, 2 a damage, defensive casting 1.33 Magic and 1 Defence", () => {
    assert.deepEqual(magicXp(0, 50.5, false), [{ skill: "magic", xp: 50.5 }]);
    assert.deepEqual(magicXp(10, 50.5, false), [{ skill: "magic", xp: 70.5 }, { skill: "hitpoint", xp: 13.3 }]);
    const defensive = magicXp(52, 0, true);
    assert.deepEqual(defensive.map((g) => g.skill), ["magic", "defence", "hitpoint"]);
    assert.ok(Math.abs(defensive[0].xp - 69.16) < 1e-9);
    assert.equal(defensive[1].xp, 52);
});
