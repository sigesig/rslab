import { test } from "node:test";
import assert from "node:assert/strict";
import { PROJANIMS } from "../src/core/projanims.js";
import { CYCLES_PER_TICK, shotTiming } from "../src/boss-kit/gwd/timing.js";

const SLAM = { start: 75, end: 100, delay: 25, angle: 8, length: 15, progress: 11, step: 5 };

test("a projectile hit lands on the first tick at or after the projectile arrives", () => {
    for (const type of [PROJANIMS.magic_spell, PROJANIMS.arrow, PROJANIMS.thrown, SLAM])
        for (let distance = 1; distance <= 15; distance++) {
            const { arrive, ticks } = shotTiming(type, distance);
            assert.ok(ticks * CYCLES_PER_TICK >= arrive, `lands before arrival at ${distance}`);
            assert.ok((ticks - 1) * CYCLES_PER_TICK < arrive || ticks === 1, `a whole tick late at ${distance}`);
        }
});

test("server projanim flight times: magic 51 + 10/tile - 5, thrown 32 + 5/tile, Graardor's rocks 25 + 15 + 5/tile", () => {
    assert.deepEqual(shotTiming(PROJANIMS.magic_spell, 5), { arrive: 96, ticks: 4 });
    assert.deepEqual(shotTiming(PROJANIMS.thrown, 7), { arrive: 67, ticks: 3 });
    assert.deepEqual(shotTiming(SLAM, 1), { arrive: 45, ticks: 2 });
});
