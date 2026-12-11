import { test } from "node:test";
import assert from "node:assert/strict";
import { Rng } from "../src/core/rng.js";
import { Tile, tile } from "../src/core/tile.js";
import { FLOOR, KREE_SIZE, MAGIC_SHARE, PLAYER_START, SPAWNS, knockback, pickAttack } from "../src/bosses/kreearra/kreearra.js";

const onFloor = (t: Tile) => t.x >= FLOOR.minX && t.x <= FLOOR.maxX && t.z >= FLOOR.minZ && t.z <= FLOOR.maxZ;
const open = (_from: Tile, to: Tile) => onFloor(to);

test("claws only when untargeted and beside him; tornadoes otherwise", () => {
    const rng = new Rng(3);
    for (let i = 0; i < 200; i++) {
        assert.equal(pickAttack(rng, { adjacent: true, targeted: false }), "claw");
        assert.notEqual(pickAttack(rng, { adjacent: true, targeted: true }), "claw");
        assert.notEqual(pickAttack(rng, { adjacent: false, targeted: false }), "claw");
    }
});

test("magic tornado share is about MAGIC_SHARE", () => {
    const rng = new Rng(11);
    let magic = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) if (pickAttack(rng, { adjacent: false, targeted: true }) === "magic") magic++;
    assert.ok(Math.abs(magic / n - MAGIC_SHARE) < 0.02, `magic share ${magic / n}`);
});

test("knockback pushes one tile straight away from his closest tile", () => {
    const kree = tile(16, 54);
    assert.deepEqual(knockback(tile(14, 56), kree, KREE_SIZE, open), tile(13, 56)); // west of him
    assert.deepEqual(knockback(tile(18, 52), kree, KREE_SIZE, open), tile(18, 51)); // south
    assert.equal(knockback(tile(22, 60), kree, KREE_SIZE, open), null); // pushed off the floor: the wall stops it
    assert.deepEqual(knockback(tile(22, 59), kree, KREE_SIZE, open), tile(23, 60)); // diagonal off his north-east corner
    assert.deepEqual(knockback(tile(22, 58), kree, KREE_SIZE, open), tile(23, 58)); // level with his top row: straight east
});

test("no knockback under him or into a corner", () => {
    const kree = tile(16, 54);
    assert.equal(knockback(tile(17, 55), kree, KREE_SIZE, open), null);
    assert.equal(knockback(tile(FLOOR.minX, FLOOR.minZ), kree, KREE_SIZE, open), null);
    assert.equal(knockback(tile(FLOOR.maxX, FLOOR.maxZ), kree, KREE_SIZE, open), null);
});

test("spawns and the start tile are on the chamber floor", () => {
    for (const t of [...Object.values(SPAWNS), PLAYER_START]) assert.ok(onFloor(t), `${t.x},${t.z}`);
    assert.ok(onFloor(tile(SPAWNS.kree.x + KREE_SIZE - 1, SPAWNS.kree.z + KREE_SIZE - 1)));
});
