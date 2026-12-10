import { test } from "node:test";
import assert from "node:assert/strict";
import { Rng } from "../src/core/rng.js";
import { Invocations } from "../src/toa/invocations.js";
import { PATHS, PATH_ROOMS, planToa } from "../src/toa/raid.js";

test("every path runs puzzle then boss, once each, then both Wardens rooms", () => {
    for (let seed = 1; seed <= 50; seed++) {
        const steps = planToa(new Rng(seed), new Invocations([]));
        assert.equal(steps.length, 10);
        for (let i = 0; i < 8; i += 2) {
            const path = steps[i].path!;
            assert.deepEqual([steps[i].room, steps[i + 1].room], [...PATH_ROOMS[path]]);
            assert.equal(steps[i + 1].path, path);
        }
        assert.deepEqual(new Set(steps.slice(0, 8).map((s) => s.path)), new Set(PATHS));
        assert.deepEqual(steps.slice(8).map((s) => s.room), ["wardens", "wardensFinal"]);
    }
});

test("path levels stay 0 without path invocations", () => {
    const steps = planToa(new Rng(3), new Invocations([]));
    assert.ok(steps.every((s) => s.level === 0));
});

test("pathmaster raises every path three times once, on entering the raid (wiki)", () => {
    const steps = planToa(new Rng(3), new Invocations(["pathmaster"]));
    assert.deepEqual(steps.slice(0, 8).map((s) => s.level), [3, 3, 3, 3, 3, 3, 3, 3]);
    assert.equal(steps[8].level, 0);
});

test("walk the path gives four level ups a raid to unfinished paths (wiki)", () => {
    for (let seed = 1; seed <= 30; seed++) {
        const plain = planToa(new Rng(seed), new Invocations(["pathseeker"]));
        const walked = planToa(new Rng(seed), new Invocations(["pathseeker", "walk_the_path"]));
        assert.ok(plain.slice(0, 8).every((s) => s.level === 1));
        const extra = walked.slice(0, 8).filter((_, i) => i % 2 === 0).map((s) => s.level - 1);
        assert.equal(extra[0], 0);
        assert.equal(extra.reduce((a, b) => a + b, 0), 4, `seed ${seed}: ${extra}`);
        assert.ok(extra[1] <= 1 && extra[2] <= 2 && extra[3] <= 3, `seed ${seed}: ${extra}`);
        assert.ok(extra[3] >= 1, `the last path always gains: ${extra}`);
    }
});

test("the spirit offers supplies before the third path and before the Wardens", () => {
    const steps = planToa(new Rng(9), new Invocations([]));
    assert.deepEqual(steps.map((s, i) => (s.supplies ? i : -1)).filter((i) => i >= 0), [4, 8]);
});
