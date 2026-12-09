import { test } from "node:test";
import assert from "node:assert/strict";
import { CRUMBLE_UNDEAD_RUNES, payRunes } from "../src/core/runes.js";

const total = (stacks: { count: number }[]) => stacks.reduce((sum, stack) => sum + stack.count, 0);

test("dust runes pay air and earth together: Crumble Undead takes 2 dust and 1 chaos", () => {
    const pouch = [
        { name: "Law rune", count: 1000 },
        { name: "Dust rune", count: 1000 },
        { name: "Chaos rune", count: 1000 },
    ];
    const left = payRunes(pouch, CRUMBLE_UNDEAD_RUNES);
    assert.deepEqual(left?.map((stack) => stack.count), [1000, 998, 999]);
    assert.equal(total(pouch) - total(left ?? []), 3);
});

test("falling short pays nothing and leaves the stacks as they were", () => {
    const pouch = [
        { name: "Dust rune", count: 1 },
        { name: "Chaos rune", count: 5 },
    ];
    assert.equal(payRunes(pouch, CRUMBLE_UNDEAD_RUNES), null);
    assert.deepEqual(pouch.map((stack) => stack.count), [1, 5]);
    assert.equal(payRunes([{ name: "Dust rune", count: 10 }], CRUMBLE_UNDEAD_RUNES), null);
});

test("plain runes pay before combination runes", () => {
    const pouch = [
        { name: "Dust rune", count: 10 },
        { name: "Air rune", count: 2 },
        { name: "Earth rune", count: 2 },
        { name: "Chaos rune", count: 1 },
    ];
    assert.deepEqual(payRunes(pouch, CRUMBLE_UNDEAD_RUNES)?.map((stack) => stack.count), [10, 0, 0, 0]);
});

test("a combination rune covers what the plain runes leave", () => {
    const pouch = [
        { name: "Air rune", count: 2 },
        { name: "Dust rune", count: 10 },
        { name: "Chaos rune", count: 1 },
    ];
    assert.deepEqual(payRunes(pouch, CRUMBLE_UNDEAD_RUNES)?.map((stack) => stack.count), [0, 8, 0]);
});

test("the last runes of a stack can be spent, leaving it at 0", () => {
    const pouch = [
        { name: "Dust rune", count: 2 },
        { name: "Chaos rune", count: 1 },
    ];
    assert.deepEqual(payRunes(pouch, CRUMBLE_UNDEAD_RUNES)?.map((stack) => stack.count), [0, 0]);
});

test("aether runes count as soul and cosmic, names match in any case", () => {
    const left = payRunes([{ name: "Aether rune", count: 3 }], { "soul rune": 1, "Cosmic rune": 1 });
    assert.deepEqual(left?.map((stack) => stack.count), [2]);
});
