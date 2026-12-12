import { test } from "node:test";
import assert from "node:assert/strict";
import { CLICK_MARK_MS, clicksShowing, pointerAt } from "../src/core/replayPointer.js";

const samples = { times: [100, 116, 132, 400, 500], xs: [0.1, 0.2, 0.3, 0.5, NaN], ys: [0.5, 0.5, 0.5, 0.9, NaN] };

test("the pointer glides between close samples and holds still across a gap", () => {
    assert.equal(pointerAt(samples, 50), null, "nothing before the first sample");
    assert.deepEqual(pointerAt(samples, 100), { x: 0.1, y: 0.5 });
    const mid = pointerAt(samples, 108)!;
    assert.ok(Math.abs(mid.x - 0.15) < 1e-9);
    assert.deepEqual(pointerAt(samples, 300), { x: 0.3, y: 0.5 }, "a 268 ms gap: it stood still");
    assert.deepEqual(pointerAt(samples, 450), { x: 0.5, y: 0.9 });
    assert.equal(pointerAt(samples, 600), null, "left the canvas");
});

test("a click shows for a moment after it happened, newest first", () => {
    const clicks = [
        { time: 1000, x: 0.1, y: 0.1, button: "left" as const },
        { time: 1200, x: 0.2, y: 0.2, button: "right" as const },
    ];
    assert.deepEqual(clicksShowing(clicks, 900), []);
    const both = clicksShowing(clicks, 1300);
    assert.deepEqual(both.map((c) => c.click.button), ["right", "left"]);
    assert.ok(Math.abs(both[1].age - 300 / CLICK_MARK_MS) < 1e-9);
    assert.deepEqual(clicksShowing(clicks, 1000 + CLICK_MARK_MS).map((c) => c.click.button), ["right"]);
    assert.deepEqual(clicksShowing(clicks, 1200 + CLICK_MARK_MS), []);
});
