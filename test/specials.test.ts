import { test } from "node:test";
import assert from "node:assert/strict";
import {
    SPEC_ENERGY,
    armourPiercing,
    bloodForfeit,
    burningBarrage,
    disruptDamage,
    drainInOrder,
    eviscerateDamage,
    godswordMax,
    immolateBase,
    penanceMultiplier,
    regenStep,
    smashed,
    swarmMax,
    weakened,
} from "../src/core/specials.js";

const fixed = (...rolls: number[]) => {
    let i = 0;
    return () => rolls[i++ % rolls.length];
};

test("energy costs match the wiki for the common spec weapons", () => {
    assert.equal(SPEC_ENERGY["zaryte crossbow"], 75);
    assert.equal(SPEC_ENERGY["dragon warhammer"], 50);
    assert.equal(SPEC_ENERGY["elder maul"], 50);
    assert.equal(SPEC_ENERGY["dragon dagger(p++)"], 25);
    assert.equal(SPEC_ENERGY["burning claws"], 35);
    assert.equal(SPEC_ENERGY["volatile nightmare staff"], 55);
    assert.equal(SPEC_ENERGY["magic shortbow (i)"], 50);
});

test("energy comes back 10% every 50 ticks, every 25 with a lightbearer", () => {
    let left = 50;
    let regens = 0;
    for (let tick = 0; tick < 500; tick++) {
        const step = regenStep(left, false);
        left = step.left;
        if (step.regen) regens++;
    }
    assert.equal(regens, 10);
    left = 50;
    regens = 0;
    for (let tick = 0; tick < 500; tick++) {
        const step = regenStep(left, true);
        left = step.left;
        if (step.regen) regens++;
    }
    assert.equal(regens, 20);
});

test("putting on a lightbearer part way through a wait shortens it at once", () => {
    assert.deepEqual(regenStep(40, true), { left: 24, regen: false });
    assert.deepEqual(regenStep(1, true), { left: 25, regen: true });
});

test("warhammer and maul take a share of the current Defence, rounded down (wiki examples)", () => {
    assert.equal(smashed(75, 0.3), 53);
    assert.equal(smashed(53, 0.3), 38);
    assert.equal(smashed(75, 0.35), 49);
    assert.equal(smashed(49, 0.35), 32);
});

test("Bandos godsword max hit: 1.1 rounded down, then 1.1 again", () => {
    assert.equal(godswordMax(50, 1.1), 60);
    assert.equal(godswordMax(48, 1.1), 57);
});

test("Warstrike drains Defence first and spills over in order", () => {
    assert.deepEqual(drainInOrder({ defence: 20, strength: 100, attack: 50 }, 30), { defence: 0, strength: 90, attack: 50 });
    assert.deepEqual(drainInOrder({ defence: 20, prayer: 20, attack: 50 }, 80, ["defence", "strength", "prayer", "attack"]), {
        defence: 0,
        prayer: 0,
        attack: 10,
    });
});

test("a drain floor stops Defence and the rest goes to the next stat", () => {
    assert.deepEqual(drainInOrder({ defence: 70, strength: 140 }, 30, ["defence", "strength"], { defence: 50 }), { defence: 50, strength: 130 });
});

test("Weaken drains 5% plus one, more on demons", () => {
    assert.equal(weakened(100, 1), 6);
    assert.equal(weakened(100, 2), 11);
    assert.equal(weakened(100, 3), 16);
});

test("Penance adds 0.5% per prayer point missing", () => {
    assert.equal(penanceMultiplier(99, 99), 1);
    assert.equal(penanceMultiplier(99, 0), 1.495);
});

test("Disrupt rolls 50% to 150% of the melee max", () => {
    assert.equal(disruptDamage(40, 0), 20);
    assert.equal(disruptDamage(40, 0.9999), 60);
});

test("Eviscerate reaches the fang's true max hit", () => {
    assert.equal(eviscerateDamage(50, 0), 7);
    assert.equal(eviscerateDamage(50, 0.9999), 50);
});

test("Immolate's base max hit follows the wiki table", () => {
    assert.equal(immolateBase(82), 49);
    assert.equal(immolateBase(88), 52);
    assert.equal(immolateBase(99), 58);
    assert.equal(immolateBase(112), 58);
    assert.equal(Math.floor(immolateBase(99) * 1.15), 66);
});

test("Swarm hits deal up to 40% of the max hit, rounded up", () => {
    assert.equal(swarmMax(40), 16);
    assert.equal(swarmMax(41), 17);
});

test("Burning barrage splits a first-roll hit 25/25/50", () => {
    const { hits, burnChance } = burningBarrage(39, 0, fixed(0));
    assert.deepEqual(hits, [7, 7, 14]);
    assert.equal(burnChance, 0.15);
});

test("Burning barrage on the second roll moves one from each of the first two hits (wiki: 16 -> 7-7-2)", () => {
    const max = 32;
    const roll = (16 - Math.floor(max * 0.5)) / (Math.floor(max * 1.5) - Math.floor(max * 0.5) + 1);
    assert.deepEqual(burningBarrage(max, 1, fixed(roll)).hits, [7, 7, 2]);
});

test("Burning barrage on the third roll (wiki: 9 -> 1-1-7)", () => {
    const max = 36;
    assert.deepEqual(burningBarrage(max, 2, fixed(0)).hits, [1, 1, 7]);
});

test("Burning barrage when every roll misses deals 0 to 2 and never burns", () => {
    assert.deepEqual(burningBarrage(40, -1, fixed(0.1)).hits, [0, 0, 0]);
    assert.deepEqual(burningBarrage(40, -1, fixed(0.5)).hits, [1, 0, 0]);
    assert.deepEqual(burningBarrage(40, -1, fixed(0.9)).hits, [2, 0, 0]);
    assert.equal(burningBarrage(40, -1, fixed(0.9)).burnChance, 0);
});

test("ruby bolts: 20% capped at 100, 22% capped at 110 from a Zaryte crossbow", () => {
    assert.equal(bloodForfeit(300, false), 60);
    assert.equal(bloodForfeit(900, false), 100);
    assert.equal(bloodForfeit(300, true), 66);
    assert.equal(bloodForfeit(900, true), 110);
    assert.equal(armourPiercing(true), 1.26);
});
