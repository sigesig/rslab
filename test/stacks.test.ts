import assert from "node:assert/strict";
import { test } from "node:test";
import { addToStacks, countStacks, takeFromStacks } from "../src/core/stacks.js";

class Wood {
    constructor(public quantity: number) {}
}
class Other {}
type Slot = Wood | Other | null;
const isWood = (item: Slot): item is Wood => item instanceof Wood;
const make = (n: number) => new Wood(n);

test("adding tops up stacks to the cap before using free slots", () => {
    const slots: Slot[] = [new Wood(20), new Other(), null, null];
    assert.equal(addToStacks(slots, isWood, make, 40, 28), 40);
    assert.deepEqual(slots.map((s) => (s instanceof Wood ? s.quantity : s ? "x" : null)), [28, "x", 28, 4]);
    assert.equal(countStacks(slots, isWood), 60);
});

test("a full inventory keeps the rest: nothing is created beyond what fits", () => {
    const slots: Slot[] = [new Wood(27), new Other()];
    assert.equal(addToStacks(slots, isWood, make, 10, 28), 1);
    assert.equal(countStacks(slots, isWood), 28);
    const none: Slot[] = [new Other()];
    assert.equal(addToStacks(none, isWood, make, 5, 28), 0);
    assert.equal(countStacks(none, isWood), 0);
});

test("taking never takes more than there is and clears emptied slots", () => {
    const slots: Slot[] = [new Wood(3), new Other(), new Wood(5)];
    assert.equal(takeFromStacks(slots, isWood, 4), 4);
    assert.equal(slots[0], null);
    assert.equal(countStacks(slots, isWood), 4);
    assert.equal(takeFromStacks(slots, isWood, 99), 4);
    assert.equal(countStacks(slots, isWood), 0);
    assert.equal(takeFromStacks(slots, isWood, 1), 0);
});

test("bad amounts move nothing", () => {
    const slots: Slot[] = [new Wood(3), null];
    assert.equal(addToStacks(slots, isWood, make, -5, 28), 0);
    assert.equal(takeFromStacks(slots, isWood, -5), 0);
    assert.equal(addToStacks(slots, isWood, make, 2.7, 28), 2);
    assert.equal(countStacks(slots, isWood), 5);
});

test("repeated adds and takes keep the total exact", () => {
    const slots: Slot[] = Array.from({ length: 6 }, () => null);
    let held = 0;
    for (let i = 0; i < 200; i++) {
        const n = (i * 7) % 11;
        if (i % 3 === 0) held -= takeFromStacks(slots, isWood, n);
        else held += addToStacks(slots, isWood, make, n, 28);
        assert.equal(countStacks(slots, isWood), held);
        assert.ok(held <= 6 * 28);
    }
});
