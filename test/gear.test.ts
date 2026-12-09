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
    // Same rolls as the wiki calculator check in dps.test.ts (22.6% outside ToA).
    assert.ok(Math.abs(fangHitChance(35164, 103675, false) - 0.22611629816537843) < 1e-12);
    const inToa = fangHitChance(35164, 103675, true);
    const once = 35164 / (2 * (103675 + 1));
    assert.ok(Math.abs(inToa - (1 - (1 - once) ** 2)) < 1e-12);
    assert.ok(inToa > fangHitChance(35164, 103675, false), "a re-roll on a miss beats keeping the higher of two rolls");
    assert.equal(fangHitChance(0, 1000, false), 0);
    assert.ok(Math.abs(fangHitChance(1000, 0, true) - (1 - (2 / 2002) ** 2)) < 1e-12);
    assert.equal(fangDamage(40, 0), 6);
    assert.equal(fangDamage(40, 0.999999), 34);
    for (let roll = 0; roll < 1; roll += 0.01) {
        const hit = fangDamage(51, roll);
        assert.ok(hit >= 7 && hit <= 44, `${hit}`);
    }
});
