import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_KIT_NAME, decodeKit, emptyKit, encodeKit, swapSlots, wear } from "../src/core/kit.js";

test("a kit survives the address round trip, repeats and gaps included", () => {
    const kit = emptyKit("Vork max");
    kit.worn = { head: 21018, weapon: 22978, ammo: 21932, ring: 13202 };
    kit.inventory = [12695, 12695, 12695, null, 6685, ...Array(23).fill(null)];
    const text = encodeKit(kit);
    assert.equal(text, "Vork max~21018...21932.22978......13202~12695*3..6685");
    assert.deepEqual(decodeKit(text), kit);
});

test("junk is not a kit, and bad cells are left empty", () => {
    assert.equal(decodeKit("nonsense"), undefined);
    assert.equal(decodeKit(null), undefined);
    const kit = decodeKit("x~abc.4151~385*99")!;
    assert.deepEqual(kit.worn, { cape: 4151 });
    assert.equal(kit.inventory.filter((id) => id === 385).length, 28);
});

test("two-handers and shields push each other off", () => {
    const twoHanded = (id: number) => id === 2;
    let kit = wear(emptyKit(), "shield", 9, twoHanded);
    kit = wear(kit, "weapon", 2, twoHanded);
    assert.deepEqual(kit.worn, { weapon: 2 });
    kit = wear(kit, "shield", 9, twoHanded);
    assert.deepEqual(kit.worn, { shield: 9 });
    kit = wear(kit, "weapon", 1, twoHanded);
    assert.deepEqual(kit.worn, { shield: 9, weapon: 1 });
});

test("dragging swaps two inventory slots and nothing else", () => {
    const kit = { ...emptyKit(), inventory: [1, 2, 3, ...Array(25).fill(null)] };
    const moved = swapSlots(kit, 0, 5);
    assert.deepEqual(moved.inventory.slice(0, 6), [null, 2, 3, null, null, 1]);
    assert.equal(moved.inventory.filter((id) => id !== null).length, 3);
});

test("a shared kit's name is capped and loses control and direction characters", () => {
    const kit = decodeKit(`${"a".repeat(60)}‮\u0007~~`)!;
    assert.equal(kit.name, "a".repeat(MAX_KIT_NAME));
    assert.equal(decodeKit("‮​  ~~")!.name, "Custom");
});
