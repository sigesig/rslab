import assert from "node:assert/strict";
import { test } from "node:test";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { IceDemonFight, kindlingYield, lightChance, saplingDepleteOdds } from "../src/cox/rooms/icedemon.js";
import { CoxScaling } from "../src/cox/scaling.js";

const SPOTS = {
    demon: { x: 7, z: 21 },
    braziers: [{ x: 8, z: 18 }, { x: 8, z: 25 }, { x: 11, z: 20 }, { x: 11, z: 23 }],
    fiends: [{ x: 11, z: 21 }, { x: 11, z: 22 }, { x: 9, z: 25 }, { x: 9, z: 18 }],
};

function setup() {
    const fx = new Fx(new Rng(4));
    return { fx, fight: new IceDemonFight(fx, CoxScaling.SOLO_MAXED, SPOTS) };
}

test("solo needs 54 kindling over four braziers and gets one icefiend", () => {
    const { fight } = setup();
    assert.equal(fight.perBrazier, 14);
    assert.equal(fight.fiends.length, 1);
    assert.equal(fight.fiends[0].brazier, fight.braziers[2]);
});

test("a brazier takes only its share and lights only when full", () => {
    const { fight } = setup();
    const b = fight.braziers[0];
    assert.equal(fight.feed(b, 10), 10);
    for (let i = 0; i < 50; i++) assert.equal(fight.light(b, 99), false);
    assert.equal(fight.feed(b, 28), 4);
    let tries = 0;
    while (!fight.light(b, 99)) tries++;
    assert.ok(b.lit && tries < 20);
    assert.equal(fight.feed(b, 5), 0);
});

test("the demon thaws once all four burn, and only then takes damage", () => {
    const { fight } = setup();
    assert.equal(fight.hit(90, "other"), 0);
    for (const b of fight.braziers) {
        fight.feed(b, 28);
        while (!fight.light(b, 99));
    }
    fight.tick();
    assert.ok(fight.thawed);
    assert.equal(fight.hit(90, "other"), 29);
    assert.equal(fight.hit(20, "demonbane"), 23);
    assert.equal(fight.hit(20, "fire"), 50);
});

test("the icefiend empties its lit brazier over time", () => {
    const { fx, fight } = setup();
    const b = fight.fiends[0].brazier;
    fight.feed(b, 28);
    while (!fight.light(b, 99));
    let ticks = 0;
    while (b.lit && ticks < 2000) {
        fight.tick();
        ticks++;
    }
    assert.equal(b.lit, false);
    assert.ok(ticks > 100, `${ticks}`);
    assert.ok(fx.drain().some((e) => e.kind === "message"));
});

test("the demon throws whatever the overhead is set against", () => {
    const { fight } = setup();
    const p = new SimPlayer("Raider", { x: 10, z: 10 });
    p.overhead = "missiles";
    for (let i = 0; i < 50; i++) assert.equal(fight.chooseAttack(p), "snowball");
    p.overhead = "magic";
    for (let i = 0; i < 50; i++) assert.equal(fight.chooseAttack(p), "burst");
});

test("woodcutting, firemaking and sapling maths", () => {
    const fx = new Fx(new Rng(1));
    const yields = Array.from({ length: 500 }, () => kindlingYield(fx, 99));
    assert.equal(Math.min(...yields), 1);
    assert.equal(Math.max(...yields), 8);
    assert.equal(lightChance(1), 8);
    assert.equal(lightChance(99), 78);
    assert.equal(saplingDepleteOdds(1), 15);
    assert.equal(saplingDepleteOdds(5), 50);
});
