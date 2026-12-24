import assert from "node:assert/strict";
import { test } from "node:test";
import { SHOTS, shotTiming } from "../src/bosses/inferno/shots.js";
import { sparkTiles } from "../src/bosses/inferno/sparks.js";

const at = (x: number, y: number) => ({ x, y });

test("Inferno shots land on the tick their flight ends in", () => {
    // A size-1-anchored shot at 1 and 4 tiles: 40 and 64 cycles.
    assert.equal(shotTiming(SHOTS.babyRanged, at(10, 10), at(11, 10)).hitTicks, 1);
    assert.equal(shotTiming(SHOTS.babyRanged, at(10, 10), at(14, 10)).hitTicks, 2);
    // The mager counts from the tile two in from its south-west one.
    assert.equal(shotTiming(SHOTS.mager, at(10, 10), at(12, 4)).hitTicks, 2);
    assert.equal(shotTiming(SHOTS.mager, at(10, 10), at(12, 0)).hitTicks, 3);
    for (const shape of Object.values(SHOTS)) {
        const near = shotTiming(shape, at(10, 10), at(11, 9));
        assert.ok(near.start < near.end);
    }
});

test("a Zuk healer's sparks fall 5 to 8 tiles in front of it, one on a player standing there", () => {
    for (let i = 0; i < 20; i++) {
        for (const tile of sparkTiles(at(20, 20), at(25, 30), Math.random)) {
            assert.ok(tile.y >= 25 && tile.y <= 28);
            assert.ok(Math.abs(tile.x - 22) <= 3);
        }
        const under = sparkTiles(at(20, 20), at(20, 26), Math.random);
        assert.ok(under.some((tile) => tile.x === 20 && tile.y === 26));
    }
});
