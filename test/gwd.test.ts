import { test } from "node:test";
import assert from "node:assert/strict";
import { PROJANIMS, projanimEnd } from "../src/core/projanims.js";
import { CYCLES_PER_TICK, shotTiming } from "../src/boss-kit/gwd/timing.js";

const SLAM = { start: 0, end: 0, delay: 31, angle: 16, length: 39, progress: 200, step: 0 };
const SONIC = { start: 90, end: 124, delay: 30, angle: 16, length: 16, progress: 64, step: 10 };
const AXE = { start: 120, end: 146, delay: 30, angle: 15, length: 16, progress: 11, step: 5 };

test("a projectile hit lands floor(end / 30) ticks after launch, and the projectile is drawn arriving with it", () => {
    for (const type of [PROJANIMS.magic_spell, PROJANIMS.arrow, PROJANIMS.thrown, SLAM, SONIC, AXE])
        for (let distance = 1; distance <= 15; distance++) {
            const { arrive, ticks } = shotTiming(type, distance);
            const end = projanimEnd(type, distance);
            assert.equal(ticks, Math.max(1, Math.floor(end / CYCLES_PER_TICK)));
            assert.ok(arrive <= ticks * CYCLES_PER_TICK && arrive <= end, `drawn arriving after its hit at ${distance}`);
        }
});

test("captured landings: Steelwill's spell, Grimspike's axe and Graardor's slam (Scim.GG packet captures)", () => {
    assert.equal(shotTiming(SONIC, 5).ticks, 3);
    assert.equal(shotTiming(SONIC, 10).ticks, 4);
    assert.equal(shotTiming(AXE, 2).ticks, 1);
    assert.equal(shotTiming(AXE, 3).ticks, 2);
    assert.equal(shotTiming(AXE, 7).ticks, 2);
    for (const distance of [1, 5, 10]) assert.equal(shotTiming(SLAM, distance).ticks, 2);
});
