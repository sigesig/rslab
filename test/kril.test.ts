import { test } from "node:test";
import assert from "node:assert/strict";
import { Rng } from "../src/core/rng.js";
import { Tile, tile } from "../src/core/tile.js";
import { FLOOR, KRIL_SIZE, MAGIC_SHARE, PLAYER_START, SMASH_SHARE, SPAWNS, pickAttack, smashDrain } from "../src/bosses/kril/kril.js";

const onFloor = (t: Tile) => t.x >= FLOOR.minX && t.x <= FLOOR.maxX && t.z >= FLOOR.minZ && t.z <= FLOOR.maxZ;

test("out of melee range he only walks", () => {
    const rng = new Rng(1);
    for (let i = 0; i < 100; i++) assert.equal(pickAttack(rng, { inMelee: false, prayingMelee: true }), null);
});

test("attack shares: 1/3 magic, smash 1/9 of melee only while praying melee (2/27 overall)", () => {
    const count = (prayingMelee: boolean) => {
        const rng = new Rng(prayingMelee ? 5 : 6);
        const n = 60000;
        const seen = { melee: 0, magic: 0, smash: 0 };
        for (let i = 0; i < n; i++) seen[pickAttack(rng, { inMelee: true, prayingMelee })!]++;
        return { melee: seen.melee / n, magic: seen.magic / n, smash: seen.smash / n };
    };
    const praying = count(true);
    assert.ok(Math.abs(praying.magic - MAGIC_SHARE) < 0.01);
    assert.ok(Math.abs(praying.smash - (2 / 3) * SMASH_SHARE) < 0.006, `smash ${praying.smash}`);
    const off = count(false);
    assert.equal(off.smash, 0);
    assert.ok(Math.abs(off.melee - 2 / 3) < 0.01);
});

test("smash drains half the prayer left (a quarter with a spectral shield), rounded down", () => {
    assert.equal(smashDrain(99, false), 49);
    assert.equal(smashDrain(1, false), 0);
    assert.equal(smashDrain(99, true), 24);
    assert.equal(smashDrain(0, false), 0);
});

test("spawns and the start tile are on the chamber floor", () => {
    for (const t of [...Object.values(SPAWNS), PLAYER_START]) assert.ok(onFloor(t), `${t.x},${t.z}`);
    assert.ok(onFloor(tile(SPAWNS.kril.x + KRIL_SIZE - 1, SPAWNS.kril.z + KRIL_SIZE - 1)));
});
