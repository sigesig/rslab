import { test } from "node:test";
import assert from "node:assert/strict";
import { CRUMBLE_UNDEAD_RUNES, PouchRune, borrowPouchRunes, payRunes } from "../src/core/runes.js";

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

const DIVINE = "Divine rune pouch";
const POUCH = "Rune pouch";
const LOOT = { pouch: DIVINE, runes: [] };
const BARRAGE = { pouch: POUCH, runes: ["Soul rune", "Blood rune", "Death rune"] };
const THRALLS = { pouch: DIVINE, runes: ["Fire rune", "Blood rune", "Aether rune", ["Death rune", 16000]] as PouchRune[] };

test("a kit's pouch borrows the runes of a setup carrying the same kind of pouch", () => {
    assert.deepEqual(borrowPouchRunes([BARRAGE, THRALLS], DIVINE), THRALLS.runes);
    assert.deepEqual(borrowPouchRunes([THRALLS, BARRAGE], POUCH), BARRAGE.runes);
});

test("with no setup carrying its kind, a pouch takes another's runes, cut to what it holds", () => {
    assert.deepEqual(borrowPouchRunes([THRALLS], POUCH), THRALLS.runes.slice(0, 3));
    assert.deepEqual(borrowPouchRunes([BARRAGE], DIVINE), BARRAGE.runes);
});

test("a pouch kept empty on purpose lends nothing, and no setups leave the pouch empty", () => {
    assert.deepEqual(borrowPouchRunes([LOOT, BARRAGE], DIVINE), BARRAGE.runes);
    assert.deepEqual(borrowPouchRunes([LOOT], DIVINE), []);
    assert.deepEqual(borrowPouchRunes([], POUCH), []);
});

test("a borrowed pouch is a copy: spending from it leaves the setup's runes alone", () => {
    const runes = borrowPouchRunes([BARRAGE], POUCH);
    runes.pop();
    assert.equal(BARRAGE.runes.length, 3);
});
