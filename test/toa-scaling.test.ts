import { test } from "node:test";
import assert from "node:assert/strict";
import { ToaScaling } from "../src/toa/scaling.js";
import { Invocations } from "../src/toa/invocations.js";

test("hitpoints scale with raid level, path level and party size", () => {
    assert.equal(new ToaScaling(0).hitpoints(400), 400);
    assert.equal(new ToaScaling(300).hitpoints(400), 880);
    assert.equal(new ToaScaling(150).hitpoints(400), 640);
    // path 2: x1.13 = 452, rounded to the nearest 10 above 300 hp
    assert.equal(new ToaScaling(0, 2).hitpoints(400), 450);
    assert.equal(new ToaScaling(0, 2).hitpoints(400, false), 400);
    // second raider +90%, third +90% more, each after +60%
    assert.equal(new ToaScaling(0, 0, 2).hitpoints(70), 135);
    assert.equal(new ToaScaling(0, 0, 3).hitpoints(70), 195);
    assert.equal(new ToaScaling(0, 0, 4).hitpoints(70), 240);
    // at or under 100 hp nothing is rounded; 101..300 rounds to 5
    assert.equal(new ToaScaling(10).hitpoints(70), 72);
    assert.equal(new ToaScaling(100).hitpoints(120), 170);
});

test("damage factor caps at 2.5 and path levels add 8% then 5% each", () => {
    assert.equal(new ToaScaling(0).maxHit(22), 22);
    assert.equal(new ToaScaling(300).maxHit(22), 48);
    assert.equal(new ToaScaling(0, 1).damageFactor(), 1.08);
    assert.ok(Math.abs(new ToaScaling(0, 3).damageFactor() - 1.18) < 1e-9);
    assert.equal(new ToaScaling(600, 6).damageFactor(), 2.5);
    assert.equal(new ToaScaling(0, 6).damageFactor(false), 1);
    assert.deepEqual(new ToaScaling(300, 4).hazard(14, 2), { min: 30, max: 32 });
});

test("accuracy factor lifts the engine attack level by (250 + raid level) / 250", () => {
    const s = new ToaScaling(250);
    assert.equal(s.accuracyFactor, 2);
    assert.equal(s.attackLevel(100), 209);
    assert.equal(new ToaScaling(0).attackLevel(100), 100);
});

test("invocations add up to the raid level with single-select categories and prerequisites", () => {
    const inv = new Invocations(["try_again", "persistence", "walk_for_it"]);
    assert.deepEqual(inv.keys, ["persistence", "walk_for_it"]);
    assert.equal(inv.raidLevel, 20);
    assert.equal(inv.toggle("insanity"), false);
    assert.ok(inv.toggle("overclocked"));
    assert.ok(inv.toggle("overclocked_2"));
    assert.ok(inv.toggle("insanity"));
    assert.equal(inv.raidLevel, 20 + 10 + 10 + 50);
    inv.toggle("overclocked");
    assert.ok(!inv.has("overclocked_2") && !inv.has("insanity"));
    assert.equal(inv.raidLevel, 20);
    inv.toggle("pathseeker");
    inv.toggle("pathmaster");
    assert.equal(inv.pathLevelStep, 3);
    assert.ok(!inv.has("pathseeker"));
});
