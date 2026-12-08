import assert from "node:assert/strict";
import { test } from "node:test";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { GuardianFight, guardianDamage, guardianHitpoints } from "../src/cox/rooms/guardians.js";

function setup() {
    const fx = new Fx(new Rng(3));
    const fight = new GuardianFight(fx, [{ x: 12, z: 21 }, { x: 12, z: 17 }], 1, [99]);
    const player = new SimPlayer("Raider", { x: 14, z: 19 }, 99);
    return { fx, fight, player };
}

test("hitpoints follow team size and average mining (wiki)", () => {
    assert.equal(guardianHitpoints(1, [99]), 250);
    assert.equal(guardianHitpoints(2, [99, 61]), 151 * 2 + 80 * 2);
    assert.equal(guardianHitpoints(5, [99, 99, 99, 99, 99]), 151 * 3 + 99 * 5);
});

test("pickaxe damage scales with mining and pickaxe level, capped at dragon", () => {
    assert.equal(guardianDamage(30, 99, 61), Math.floor((30 * 210) / 150));
    assert.equal(guardianDamage(30, 99, 71), guardianDamage(30, 99, 61));
    assert.equal(guardianDamage(30, 1, 1), Math.floor((30 * 52) / 150));
});

test("only pickaxes hurt them", () => {
    const { fight } = setup();
    const [left] = fight.guardians;
    assert.equal(fight.hit(left, 50, 99, null), 0);
    assert.equal(left.hp, 250);
    assert.equal(fight.hit(left, 50, 99, 61), 70);
    assert.equal(fight.hit(left, 999, 99, 61), 180);
    assert.equal(left.alive, false);
    assert.equal(fight.cleared, false);
});

test("a stomp lands two ticks later on the 3x3 round the target's old tile", () => {
    const { fx, fight, player } = setup();
    fight.stomp({ ...player.tile }, player);
    fx.tick();
    player.tile = { x: player.tile.x + 2, z: player.tile.z };
    fx.tick();
    fx.tick();
    assert.equal(fx.drain().filter((e) => e.kind === "hit").length, 0);
    fight.stomp({ ...player.tile }, player);
    fx.tick();
    player.tile = { x: player.tile.x + 1, z: player.tile.z };
    fx.tick();
    fx.tick();
    const hits = fx.drain().filter((e) => e.kind === "hit");
    assert.equal(hits.length, 1);
});

test("cleaves three times as often as it stomps", () => {
    const { fight } = setup();
    let stomps = 0;
    for (let i = 0; i < 4000; i++) if (fight.chooseAttack() === "stomp") stomps++;
    assert.ok(stomps > 850 && stomps < 1150, `${stomps}`);
});
