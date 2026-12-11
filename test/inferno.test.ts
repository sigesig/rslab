import { test } from "node:test";
import assert from "node:assert/strict";
import { REGULAR_WAVES, SPAWN_POINTS, WAVES, decodeSpawns, encodeSpawns, waveName } from "../src/bosses/inferno/waves.js";
import { landOnHit } from "../src/bosses/inferno/landOnHit.js";

const total = (wave: number) => WAVES[wave - 1].reduce((a, b) => a + b, 0);

test("66 regular waves, nibbler-only on 3, 8, 17 and 34 (wiki wave breakdown)", () => {
    assert.equal(REGULAR_WAVES, 66);
    for (const wave of [3, 8, 17, 34]) assert.deepEqual(WAVES[wave - 1], [6, 0, 0, 0, 0, 0]);
    for (let wave = 1; wave <= 66; wave++) if (![3, 8, 17, 34].includes(wave)) assert.equal(WAVES[wave - 1][0], 3, `wave ${wave}`);
});

test("each monster first comes on its wiki wave", () => {
    const first = (kind: number) => WAVES.findIndex((w) => w[kind] > 0) + 1;
    assert.equal(first(1), 1); // bat
    assert.equal(first(2), 4); // blob
    assert.equal(first(3), 9); // melee
    assert.equal(first(4), 18); // ranger
    assert.equal(first(5), 35); // mage
});

test("never more monsters than spawn tiles, and the wiki's named waves", () => {
    for (let wave = 1; wave <= 66; wave++) assert.ok(total(wave) - WAVES[wave - 1][0] <= SPAWN_POINTS.length);
    assert.equal(waveName(62), "3x Nibbler, 2x Bat, 1x Blob, 1x Melee, 1x Ranger, 1x Mage");
    assert.equal(waveName(66), "3x Nibbler, 2x Mage");
    assert.equal(waveName(68), "Triple Jad");
    assert.equal(waveName(69), "TzKal-Zuk");
});

test("spawn order link round trip", () => {
    const order = [4, 0, 7, 1, 2, 8, 5, 6, 3].map((i) => SPAWN_POINTS[i]);
    const value = encodeSpawns(order);
    assert.equal(value, "407128563");
    assert.deepEqual(decodeSpawns(value), order);
    assert.equal(decodeSpawns("40712856"), undefined);
    assert.equal(decodeSpawns("400128563"), undefined);
    assert.equal(decodeSpawns(null), undefined);
});

test("inferno shots arrive on their hitsplat tick, launching earlier at the same speed", () => {
    assert.deepEqual(landOnHit({ start: 60, end: 120 }, 4, true), { start: 30, end: 90 }, "Zuk at the player: hit after 3 ticks, same 2-tick flight");
    assert.deepEqual(landOnHit({ start: 60, end: 150 }, 4, false), { start: 30, end: 120 }, "at the wall the hit counts from the next tick");
    assert.deepEqual(landOnHit({ start: 0, end: 60 }, 2, true), { start: 0, end: 30 }, "never before the attack");
    assert.equal(landOnHit({ start: 0, end: 30 }, 1, true), null, "a hit on the launch tick leaves the shot as it is");
});
