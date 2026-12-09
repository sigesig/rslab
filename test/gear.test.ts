import { test } from "node:test";
import assert from "node:assert/strict";
import { addTools, anglerfishHeal, fangDamage, fangHitChance } from "../src/core/gear.js";

const AXE = 1;
const TINDERBOX = 2;
const PICKAXE = 3;
const count = (slots: (number | null)[], id: number) => slots.filter((slot) => slot === id).length;

test("tools fill free slots and leave every other item where it was", () => {
    const inventory = [10, null, 11, null, 12];
    const out = addTools(inventory, [AXE, TINDERBOX], () => false);
    assert.deepEqual(out, [10, AXE, 11, TINDERBOX, 12]);
});

test("a full inventory gives up its last slots to tools, one each", () => {
    const inventory = [10, 11, 12, 13];
    const out = addTools(inventory, [AXE, TINDERBOX, PICKAXE], () => false);
    assert.deepEqual(out, [10, PICKAXE, TINDERBOX, AXE]);
    assert.equal(out.length, inventory.length);
});

test("a tool already held is not added again", () => {
    const inventory = [PICKAXE, null, null];
    const out = addTools(inventory, [PICKAXE, AXE], (tool) => tool === PICKAXE);
    assert.equal(count(out, PICKAXE), 1);
    assert.equal(count(out, AXE), 1);
});

test("more tools than slots keeps the inventory size", () => {
    const out = addTools([10], [AXE, TINDERBOX, PICKAXE], () => false);
    assert.equal(out.length, 1);
});

test("anglerfish heals by the wiki table", () => {
    assert.equal(anglerfishHeal(99), 22);
    assert.equal(anglerfishHeal(93), 22);
    assert.equal(anglerfishHeal(92), 17);
    assert.equal(anglerfishHeal(75), 15);
    assert.equal(anglerfishHeal(50), 11);
    assert.equal(anglerfishHeal(25), 6);
    assert.equal(anglerfishHeal(10), 3);
});

test("the fang's re-roll and damage window", () => {
    assert.equal(fangHitChance(0.5), 0.75);
    assert.equal(fangHitChance(0), 0);
    assert.equal(fangHitChance(1), 1);
    assert.equal(fangDamage(40, 0), 6);
    assert.equal(fangDamage(40, 0.999999), 34);
    for (let roll = 0; roll < 1; roll += 0.01) {
        const hit = fangDamage(51, roll);
        assert.ok(hit >= 7 && hit <= 44, `${hit}`);
    }
});
