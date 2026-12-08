import assert from "node:assert/strict";
import { test } from "node:test";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { EAT_TICKS, HUNGER_DELAY, HUNGER_TICKS, RELOCK_TICKS, ThievingFight, batsFor, grubsFromChest, grubsNeeded, pickChance } from "../src/cox/rooms/thieving.js";
import { CoxScaling } from "../src/cox/scaling.js";

const tiles = Array.from({ length: 20 }, (_, i) => ({ x: i, z: 0 }));

test("grubs needed, bats and lock odds follow the wiki", () => {
    assert.deepEqual([1, 2, 5].map(grubsNeeded), [30, 32, 80]);
    assert.deepEqual([1, 5, 12, 40].map(batsFor), [5, 5, 12, 25]);
    assert.equal(pickChance(1, false), 100);
    assert.equal(pickChance(99, false), 156);
    assert.equal(pickChance(99, true), 210);
    assert.ok(Math.abs(pickChance(99, false) / 256 - 0.61) < 0.01);
});

test("grubs a chest gives match Mod Ash's table at 99 Thieving: 2 (3/4) or 3 (1/4)", () => {
    const fx = new Fx(new Rng(4));
    const rolls = Array.from({ length: 8000 }, () => grubsFromChest(fx, 99));
    const twos = rolls.filter((n) => n === 2).length;
    assert.ok(rolls.every((n) => n === 2 || n === 3));
    assert.ok(twos > 5700 && twos < 6300, `${twos}`);
    assert.ok(Array.from({ length: 300 }, () => grubsFromChest(fx, 40)).every((n) => n === 1));
});

test("one bat chest, three poison chests, the rest grubs", () => {
    const fight = new ThievingFight(new Fx(new Rng(1)), CoxScaling.SOLO_MAXED, tiles);
    const count = (c: string) => fight.chests.filter((x) => x.contents === c).length;
    assert.deepEqual([count("bats"), count("poison"), count("grubs")], [1, 3, 16]);
});

test("a chest relocks and can be opened again; bats come once; poison hurts beside it", () => {
    const fx = new Fx(new Rng(2));
    const fight = new ThievingFight(fx, CoxScaling.SOLO_MAXED, tiles);
    const me = new SimPlayer("me", { x: 0, z: 1 });
    const bats = fight.chests.find((c) => c.contents === "bats")!;
    assert.deepEqual(fight.open(bats, me, 99), { grubs: 0, bats: 5 });
    assert.deepEqual(fight.open(bats, me, 99), { grubs: 0, bats: 0 });
    for (let i = 0; i < RELOCK_TICKS; i++) fight.tick();
    const again = fight.open(bats, me, 99)!;
    assert.equal(again.bats, 0);
    assert.ok(again.grubs >= 2);
    const poison = fight.chests.find((c) => c.contents === "poison")!;
    me.tile = { x: poison.tile.x, z: 1 };
    fx.drain();
    assert.equal(fight.open(poison, me, 99), null);
    fx.tick();
    const hit = fx.drain().find((e) => e.kind === "hit");
    assert.ok(hit && hit.kind === "hit" && hit.damage >= 1 && hit.damage <= 3);
});

test("the scavenger eats a grub every other tick from the trough and sleeps when full", () => {
    const fight = new ThievingFight(new Fx(new Rng(3)), CoxScaling.SOLO_MAXED, tiles);
    assert.equal(fight.deposit(28), 28);
    let ticks = 0;
    while (fight.trough > 0) {
        fight.tick();
        ticks++;
    }
    assert.equal(fight.fed, 28);
    assert.equal(ticks, 27 * EAT_TICKS + 1);
    fight.deposit(5);
    for (let i = 0; i < 10; i++) fight.tick();
    assert.ok(fight.asleep && fight.cleared);
    assert.equal(fight.trough, 3);
    assert.equal(fight.deposit(3), 0);
});

test("hunger comes back after a minute without grubs", () => {
    const fight = new ThievingFight(new Fx(new Rng(3)), CoxScaling.SOLO_MAXED, tiles);
    fight.deposit(10);
    for (let i = 0; i < 30; i++) fight.tick();
    assert.equal(fight.fed, 10);
    for (let i = 0; i < HUNGER_DELAY - 12; i++) fight.tick();
    assert.equal(fight.fed, 10);
    for (let i = 0; i < HUNGER_TICKS * 3 + 15; i++) fight.tick();
    assert.ok(fight.fed < 10 && fight.fed >= 5, `${fight.fed}`);
});
