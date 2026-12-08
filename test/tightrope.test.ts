import assert from "node:assert/strict";
import { test } from "node:test";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { RENDER_RANGE, TightropeFight, crossRequirement, deathlyCount, landingDelay } from "../src/cox/rooms/tightrope.js";
import { CoxScaling } from "../src/cox/scaling.js";

const spots = {
    rangers: [{ x: 1, z: 1 }, { x: 2, z: 1 }, { x: 3, z: 1 }],
    mages: [{ x: 1, z: 5 }, { x: 2, z: 5 }, { x: 3, z: 5 }],
};

const fight = (seed = 1) => {
    const fx = new Fx(new Rng(seed));
    return { fx, fight: new TightropeFight(fx, CoxScaling.SOLO_MAXED, spots) };
};

test("two rangers and two mages up to three raiders, three of each beyond", () => {
    assert.deepEqual([1, 2, 3, 4, 10].map(deathlyCount), [2, 2, 2, 3, 3]);
    const { fight: f } = fight();
    assert.equal(f.rangers.length, 2);
    assert.equal(f.mages.length, 2);
});

test("guardians ignore raiders until the rope or a hit, and forget them out of range", () => {
    const { fight: f } = fight();
    const [ranger, , mage] = f.guardians;
    assert.ok(f.guardians.every((g) => !f.isAwake(g)));
    f.provoke(ranger);
    assert.ok(f.isAwake(ranger));
    assert.ok(!f.isAwake(mage));
    f.track(ranger, RENDER_RANGE);
    assert.ok(f.isAwake(ranger));
    f.track(ranger, RENDER_RANGE + 1);
    assert.ok(!f.isAwake(ranger));
    f.alarm();
    assert.ok(f.guardians.every((g) => f.isAwake(g)));
});

test("the barrier needs the keystone, and dispelling it kills every guardian", () => {
    const { fx, fight: f } = fight();
    f.alarm();
    assert.equal(f.dispel(), false);
    assert.equal(f.cleared, false);
    assert.equal(f.takeKeystone(), true);
    assert.equal(f.takeKeystone(), false);
    assert.equal(f.dispel(), true);
    assert.equal(f.keystone, "used");
    assert.equal(f.cleared, true);
    assert.ok(f.guardians.every((g) => !g.alive && !f.isAwake(g)));
    assert.equal(f.dispel(), false);
    f.provoke(f.rangers[0]);
    assert.ok(!f.isAwake(f.rangers[0]));
    assert.ok(fx.drain().some((e) => e.kind === "message" && e.text.includes("shatters")));
});

test("shots fired at a raider on the rope all land the tick after they step off", () => {
    assert.equal(landingDelay(2, 0), 2);
    assert.equal(landingDelay(2, 6), 7);
    assert.equal(landingDelay(4, 1), 4);
});

test("prayer makes about half the shots miss, and none without it", () => {
    const { fight: f } = fight(7);
    const misses = Array.from({ length: 4000 }, () => f.prayedMiss(true)).filter(Boolean).length;
    assert.ok(misses > 1850 && misses < 2150, `${misses}`);
    assert.ok(Array.from({ length: 200 }, () => f.prayedMiss(false)).every((m) => !m));
});

test("a solo raider always meets the agility roll (80-100% of their own level)", () => {
    const fx = new Fx(new Rng(3));
    const rolls = Array.from({ length: 500 }, () => crossRequirement(fx, 99));
    assert.ok(rolls.every((r) => r >= 79 && r <= 99));
    assert.ok(rolls.includes(99) && rolls.includes(79));
});
