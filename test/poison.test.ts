import assert from "node:assert/strict";
import { test } from "node:test";
import { Poison } from "../src/core/poison.js";

function run(poison: Poison, ticks: number): number[] {
    const hits: number[] = [];
    for (let i = 0; i < ticks; i++) {
        const d = poison.tick();
        if (d > 0) hits.push(d);
    }
    return hits;
}

test("poison hits every 30 ticks and weakens by one every five hits", () => {
    const poison = new Poison();
    poison.apply(3);
    assert.deepEqual(run(poison, 30 * 15 + 29), [3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1]);
    assert.equal(poison.strength, 0);
    assert.deepEqual(run(poison, 100), []);
});

test("a stronger poison replaces a weaker one, a weaker one does nothing", () => {
    const poison = new Poison();
    poison.apply(6);
    poison.apply(4);
    assert.equal(poison.strength, 6);
    poison.apply(20);
    assert.deepEqual(run(poison, 30), [20]);
});
