import assert from "node:assert/strict";
import { test } from "node:test";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { MeleeStyle, TEKTON_SIZE, TektonFight, side } from "../src/cox/rooms/tekton.js";
import { CoxScaling } from "../src/cox/scaling.js";

const ORIGIN = { x: 100, z: 100 };

test("swing strips match the server's Tekton.side", () => {
    assert.deepEqual(side(ORIGIN, 4, { x: 101, z: 104 }, 0), { minX: 100, maxX: 103, minZ: 104, maxZ: 104 });
    assert.deepEqual(side(ORIGIN, 4, { x: 101, z: 104 }, 1), { minX: 104, maxX: 104, minZ: 100, maxZ: 103 });
    assert.deepEqual(side(ORIGIN, 4, { x: 99, z: 101 }, 0), { minX: 99, maxX: 99, minZ: 100, maxZ: 103 });
    assert.deepEqual(side(ORIGIN, 4, { x: 99, z: 101 }, 1), { minX: 100, maxX: 103, minZ: 104, maxZ: 104 });
    assert.deepEqual(side(ORIGIN, 4, { x: 102, z: 99 }, 1), { minX: 99, maxX: 99, minZ: 100, maxZ: 103 });
});

function setup(playerAt = { x: 101, z: 110 }) {
    const fx = new Fx(new Rng(3));
    const strikes: { style: MeleeStyle; enraged: boolean }[] = [];
    const tekton = new TektonFight(fx, CoxScaling.SOLO_MAXED, ORIGIN, (_, style, enraged) =>
        strikes.push({ style, enraged }),
    );
    const player = new SimPlayer("Raider", playerAt, 10_000);
    return { fx, tekton, player, strikes };
}

/** Moves Tekton one tile toward his goal, the way the engine walks him. */
function walk(tekton: TektonFight) {
    const goal = tekton.moveGoal;
    if (!goal) return;
    const t = tekton.npc.tile;
    tekton.npc.tile = { x: t.x + Math.sign(goal.x - t.x), z: t.z + Math.sign(goal.z - t.z) };
}

test("wakes at eight tiles, plants himself in melee range and swings every three ticks", () => {
    const { fx, tekton, player, strikes } = setup({ x: 101, z: 112 });
    tekton.tick([player]);
    assert.equal(tekton.mode, "asleep");
    player.tile = { x: 101, z: 111 };
    tekton.tick([player]);
    assert.equal(tekton.mode, "approach");
    for (let i = 0; i < 20 && tekton.mode === "approach"; i++) {
        fx.tick();
        tekton.tick([player]);
        if (tekton.mode === "approach") walk(tekton);
        player.tile = { x: tekton.npc.tile.x + 1, z: Math.min(player.tile.z, tekton.npc.tile.z + TEKTON_SIZE) };
    }
    assert.equal(tekton.mode, "stance");
    const landTicks: number[] = [];
    for (let tick = 1; tick <= 10; tick++) {
        const before = strikes.length;
        fx.tick();
        tekton.tick([player]);
        if (strikes.length > before) landTicks.push(tick);
    }
    assert.deepEqual(landTicks, [4, 7, 10]);
});

test("two empty swings send him back; the anvil repairs him and he leaves enraged for five swings", () => {
    const { fx, tekton, player, strikes } = setup({ x: 101, z: 104 });
    tekton.tick([player]);
    tekton.tick([player]);
    assert.equal(tekton.mode, "stance");
    player.tile = { x: 101, z: 107 };
    for (let i = 0; i < 6; i++) tekton.tick([player]);
    assert.equal(tekton.mode, "return");
    tekton.npc.hp = 200;
    tekton.tick([player]);
    assert.equal(tekton.mode, "anvil");
    player.tile = { x: 120, z: 130 };
    for (let i = 0; i < 16; i++) {
        fx.tick();
        tekton.tick([player]);
    }
    assert.equal(tekton.npc.hp, 200 + 5 * 4);
    player.tile = { x: 101, z: 104 };
    fx.tick();
    tekton.tick([player]);
    assert.equal(tekton.enraged, true);
    for (let i = 0; i < 30 && strikes.length < 6; i++) {
        fx.tick();
        tekton.tick([player]);
        player.tile = { x: tekton.npc.tile.x + 1, z: tekton.npc.tile.z + TEKTON_SIZE };
        walk(tekton);
    }
    assert.deepEqual(strikes.map((s) => s.enraged), [true, true, true, true, true, false]);
});

/** Plants Tekton at ORIGIN with the player south of him and runs ticks until his first swing starts. */
function untilSwing(playerAt = { x: 101, z: 99 }) {
    const ctx = setup(playerAt);
    ctx.tekton.tick([ctx.player]);
    ctx.tekton.tick([ctx.player]);
    assert.equal(ctx.tekton.mode, "stance");
    for (let i = 0; i < 3; i++) {
        ctx.fx.tick();
        ctx.tekton.tick([ctx.player]);
    }
    assert.deepEqual(ctx.tekton.facing, playerAt);
    assert.equal(ctx.strikes.length, 0);
    return ctx;
}

test("his blow lands a tick after the swing on whoever still stands in front or to his right", () => {
    const { fx, tekton, player, strikes } = untilSwing();
    fx.tick();
    tekton.tick([player]);
    assert.equal(strikes.length, 1);
});

test("stepping round to his left side before the blow lands dodges it", () => {
    const { fx, tekton, player, strikes } = untilSwing();
    player.tile = { x: 104, z: 101 };
    fx.tick();
    tekton.tick([player]);
    assert.equal(strikes.length, 0);
});

test("stepping round to his right side does not", () => {
    const { fx, tekton, player, strikes } = untilSwing();
    player.tile = { x: 99, z: 101 };
    fx.tick();
    tekton.tick([player]);
    assert.equal(strikes.length, 1);
});

test("ranged does nothing and magic a fifth", () => {
    const { tekton } = setup();
    assert.equal(tekton.hit(40, "ranged"), 0);
    assert.equal(tekton.hit(44, "magic"), 8);
    assert.equal(tekton.hit(30, "melee"), 30);
    assert.equal(tekton.npc.hp, 300 - 38);
});

test("sparks land three ticks after they fly and hit everyone within one tile", () => {
    const { fx, tekton, player } = setup({ x: 101, z: 104 });
    tekton.tick([player]);
    tekton.tick([player]);
    player.tile = { x: 101, z: 107 };
    for (let i = 0; i < 7; i++) tekton.tick([player]);
    assert.equal(tekton.mode, "anvil");
    player.tile = { x: 100, z: 109 };
    const start = player.hp;
    for (let i = 0; i < 3; i++) {
        fx.tick();
        tekton.tick([player]);
    }
    assert.equal(player.hp, start);
    const thrown = fx.drain().filter((e) => e.kind === "projectile").length;
    assert.equal(thrown, 2);
    for (let i = 0; i < 3; i++) {
        fx.tick();
        tekton.tick([player]);
    }
    assert.ok(player.hp < start);
});
