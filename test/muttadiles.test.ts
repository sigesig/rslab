import assert from "node:assert/strict";
import { test } from "node:test";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { MuttadileFight, footprintGap } from "../src/cox/rooms/muttadiles.js";
import { CoxScaling } from "../src/cox/scaling.js";

const SPOTS = { tree: { x: 4, z: 8 }, small: { x: 12, z: 19 }, large: { x: 18, z: 19 } };

function setup(seeing = true) {
    const fx = new Fx(new Rng(9));
    const fight = new MuttadileFight(fx, CoxScaling.SOLO_MAXED, SPOTS, [99], { canSee: () => seeing });
    const player = new SimPlayer("Raider", { x: 10, z: 10 }, 99);
    return { fx, fight, player };
}

test("footprint gap", () => {
    assert.equal(footprintGap({ x: 0, z: 0 }, 3, { x: 3, z: 0 }, 2), 1);
    assert.equal(footprintGap({ x: 0, z: 0 }, 3, { x: 2, z: 2 }, 2), 0);
    assert.equal(footprintGap({ x: 0, z: 0 }, 3, { x: 6, z: 1 }, 2), 4);
});

test("the large one stays under until the small one dies, magicking raiders it can see", () => {
    const { fx, fight, player } = setup();
    assert.equal(fight.attackable(fight.large), false);
    assert.equal(fight.hit(fight.large, 50), 0);
    let hurt = 0;
    for (let i = 0; i < 80; i++) {
        fight.tick([player]);
        fx.tick();
        hurt += fx.drain().filter((e) => e.kind === "projectile").length;
    }
    assert.ok(hurt > 0 && hurt <= 10, `${hurt} bolts in 10 chances`);
    fight.hit(fight.small, 999);
    fight.tick([player]);
    assert.ok(fight.largeUp && fight.attackable(fight.large));
});

test("the submerged one can't hit what it can't see", () => {
    const { fx, fight, player } = setup(false);
    for (let i = 0; i < 80; i++) fight.tick([player]);
    assert.equal(fx.drain().filter((e) => e.kind === "projectile").length, 0);
});

test("below half health it goes to eat, heals half at the tree, at most three times", () => {
    const { fight, player } = setup();
    const small = fight.small;
    for (let meal = 1; meal <= 3; meal++) {
        small.hp = 100;
        fight.tick([player]);
        assert.ok(fight.eating(small));
        assert.deepEqual(fight.moveGoal(small), SPOTS.tree);
        assert.equal(fight.attackable(small), false);
        small.tile = { x: 6, z: 8 };
        fight.tick([player]);
        assert.equal(small.hp, 100 + 125);
        assert.equal(fight.meals(small), meal);
        small.tile = SPOTS.small;
    }
    small.hp = 50;
    fight.tick([player]);
    assert.equal(fight.eating(small), false);
});

test("one that can't reach the tree in 25 ticks gives up for good", () => {
    const { fight, player } = setup();
    fight.small.hp = 100;
    for (let i = 0; i < 27; i++) fight.tick([player]);
    assert.equal(fight.eating(fight.small), false);
    fight.tick([player]);
    assert.equal(fight.eating(fight.small), false);
});

test("chopping fells the tree, after which nobody eats", () => {
    const { fight, player } = setup();
    assert.equal(fight.tree.maxHp, 495);
    let swings = 0;
    while (fight.chop(99)) swings++;
    assert.ok(swings > 5 && swings < 60, `${swings} swings`);
    fight.small.hp = 10;
    fight.tick([player]);
    assert.equal(fight.eating(fight.small), false);
});

test("the large one keeps a ranged style for three attacks before it may switch", () => {
    const { fight } = setup();
    const seq = Array.from({ length: 40 }, () => fight.largeAttack(false));
    let run = 1;
    for (let i = 1; i < seq.length; i++) {
        if (seq[i] === seq[i - 1]) run++;
        else {
            assert.ok(run >= 3, `switched after ${run}`);
            run = 1;
        }
    }
    assert.ok(seq.includes("bolt") && seq.includes("spit"));
    const melee = Array.from({ length: 300 }, () => fight.largeAttack(true));
    const stomps = melee.filter((a) => a === "stomp").length;
    assert.ok(stomps > 70 && stomps < 130);
});
