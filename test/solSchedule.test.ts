import { test } from "node:test";
import assert from "node:assert/strict";
import {
    LASER_READY_ENRAGED,
    LASER_READY_MAX,
    LASER_READY_MIN,
    REGULAR_MAX_HIT,
    laserReadyTicks,
    pickSpecial,
    regularDamage,
    specialChance,
} from "../src/bosses/colosseum/solSchedule.js";
import { Rng } from "../src/core/rng.js";

test("Sol's specials wait for 4, 3 or 2 regular attacks by hitpoints, then come 18% rising 5% a regular to 32%", () => {
    for (let r = 0; r < 10; r++) assert.equal(specialChance(0, r), 0, "none above 90%");
    for (const phase of [1, 2]) {
        assert.equal(specialChance(phase, 3), 0);
        assert.equal(specialChance(phase, 4), 0.18);
        assert.ok(Math.abs(specialChance(phase, 5) - 0.23) < 1e-9);
        assert.equal(specialChance(phase, 7), 0.32);
        assert.equal(specialChance(phase, 20), 0.32);
    }
    assert.equal(specialChance(3, 2), 0);
    assert.equal(specialChance(3, 3), 0.18);
    assert.equal(specialChance(4, 1), 0);
    assert.equal(specialChance(4, 2), 0.18);
    assert.equal(specialChance(5, 2), 0.18);
});

test("only the triple from 90% to 75%, then grapple and triple evenly", () => {
    const rng = new Rng(5);
    const random = () => rng.next();
    for (let i = 0; i < 200; i++) assert.equal(pickSpecial(1, random), "triple");
    let grapples = 0;
    for (let i = 0; i < 2000; i++) if (pickSpecial(3, random) === "grapple") grapples++;
    assert.ok(grapples > 900 && grapples < 1100, `${grapples}`);
});

test("regular hits are the higher of two 0-44 rolls; crystals ready 22-29 ticks after firing, 5 enraged", () => {
    const rng = new Rng(9);
    const random = () => rng.next();
    let sum = 0;
    const seen = new Set<number>();
    for (let i = 0; i < 5000; i++) {
        const d = regularDamage(random);
        assert.ok(d >= 0 && d <= REGULAR_MAX_HIT);
        sum += d;
        seen.add(laserReadyTicks(false, random));
    }
    assert.ok(Math.abs(sum / 5000 - 29.5) < 1.5, `${sum / 5000}`);
    assert.deepEqual([...seen].sort((a, b) => a - b), Array.from({ length: LASER_READY_MAX - LASER_READY_MIN + 1 }, (_, i) => LASER_READY_MIN + i));
    assert.equal(laserReadyTicks(true, random), LASER_READY_ENRAGED);
});
