import assert from "node:assert/strict";
import { test } from "node:test";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import {
    GUARDIAN_ATTACK_SPEED,
    GUARDIAN_REGEN_TICKS,
    GuardianClock,
    GuardianFight,
    IN_COMBAT_TICKS,
    RETALIATION_DELAY,
    guardianDamage,
    guardianHitpoints,
} from "../src/cox/rooms/guardians.js";

function setup() {
    const fx = new Fx(new Rng(3));
    const fight = new GuardianFight(fx, [{ x: 14, z: 21 }, { x: 14, z: 17 }], 1, [99]);
    const player = new SimPlayer("Raider", { x: 16, z: 19 }, 99);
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

/** Ticks [clock] with [reach] each tick and returns the ticks (1-based) on which it swung. */
function swings(clock: GuardianClock, reach: (tick: number) => boolean, ticks: number): number[] {
    const out: number[] = [];
    for (let t = 1; t <= ticks; t++) if (clock.tick(reach(t))) out.push(t);
    return out;
}

test("swings every 4 ticks at whoever stands beside it", () => {
    assert.equal(GUARDIAN_ATTACK_SPEED, 4);
    assert.deepEqual(swings(new GuardianClock(), () => true, 12), [1, 5, 9]);
});

test("a hit out of combat holds its reply for half its attack speed (wiki flinching)", () => {
    assert.equal(RETALIATION_DELAY, 2);
    const clock = new GuardianClock();
    clock.hit();
    assert.deepEqual(swings(clock, () => true, 6), [3]);
});

test("flinching: hit, step back before the reply, and it never swings", () => {
    const clock = new GuardianClock();
    let hits = 0;
    let swung = 0;
    // The 10-tick cycle the wiki gives (retaliation delay 2 + 8 in combat): beside it only on the hit tick.
    for (let t = 0; t < 100; t++) {
        const beside = t % 10 === 0;
        if (beside) {
            assert.equal(clock.inCombat, false, `tick ${t}`);
            clock.hit();
            hits++;
        }
        if (clock.tick(beside)) swung++;
    }
    assert.equal(hits, 10);
    assert.equal(swung, 0);
});

test("coming back too soon gets hit: it stays in combat for 8 ticks once the target leaves", () => {
    assert.equal(IN_COMBAT_TICKS, 8);
    const clock = new GuardianClock();
    clock.hit();
    clock.tick(true);
    assert.deepEqual(swings(clock, (t) => t >= 6, 8), [6]);
});

test("regenerates 1 hitpoint every 8 ticks", () => {
    const { fight } = setup();
    const [left] = fight.guardians;
    fight.hit(left, 50, 99, 61);
    const hp = left.hp;
    for (let i = 0; i < GUARDIAN_REGEN_TICKS * 3; i++) fight.tick();
    assert.equal(left.hp, hp + 3);
    for (let i = 0; i < 2000; i++) fight.tick();
    assert.equal(left.hp, left.maxHp);
});

test("walking into the passage gets you shoved back out, until both are down", () => {
    const { fx, fight, player } = setup();
    assert.equal(fight.shove(player, { x: 17, z: 19 }), true);
    assert.deepEqual(player.tile, { x: 17, z: 19 });
    const events = fx.drain();
    assert.equal(events.filter((e) => e.kind === "teleport").length, 1);
    assert.equal(events.filter((e) => e.kind === "hit").length, 1);
    for (const g of fight.guardians) fight.hit(g, 999, 99, 61);
    assert.equal(fight.shove(player, { x: 17, z: 19 }), false);
});
