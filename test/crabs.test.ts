import assert from "node:assert/strict";
import { test } from "node:test";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { CRAB_AGGRO_RANGE, COLOUR_TICKS, CrabsFight, crabCount, followStep, stunTicks } from "../src/cox/rooms/crabs.js";
import { CoxScaling } from "../src/cox/scaling.js";

/** An open 20x20 floor; the orb starts at (2,2) heading east. */
const setup = (crabs: { x: number; z: number }[], crystals: { tile: { x: number; z: number }; kind: "black" | "cyan" | "magenta" | "yellow" }[]) => {
    const fx = new Fx(new Rng(1));
    const fight = new CrabsFight(fx, CoxScaling.SOLO_MAXED, { orb: { x: 2, z: 2 }, heading: "east", crabs, crystals }, (t) => t.x >= 0 && t.z >= 0 && t.x < 20 && t.z < 20);
    const player = new SimPlayer("me", { x: 19, z: 19 });
    return { fx, fight, player };
};

test("crab counts and stun lengths", () => {
    assert.deepEqual([1, 2, 5, 9].map((n) => crabCount(n, 8)), [4, 5, 8, 8]);
    const fx = new Fx(new Rng(2));
    for (let i = 0; i < 200; i++) {
        const solo = stunTicks(fx, 1);
        assert.ok(solo >= 50 && solo <= 60);
        const big = stunTicks(fx, 7);
        assert.ok(big >= 10 && big <= 20);
    }
});

test("a white orb bounces right off a crab, takes its colour and lights the matching crystal", () => {
    const { fight, player } = setup([{ x: 6, z: 2 }], [{ tile: { x: 5, z: -1 + 0 }, kind: "cyan" }]);
    fight.paint(fight.crabs[0], "melee");
    for (let i = 0; i < 3; i++) fight.tick(player);
    assert.deepEqual(fight.orb.tile, { x: 5, z: 2 });
    fight.tick(player);
    assert.equal(fight.heading, "south");
    assert.equal(fight.colour, "red");
    fight.tick(player);
    fight.tick(player);
    assert.deepEqual(fight.orb.tile, { x: 5, z: 0 });
    fight.tick(player);
    assert.ok(fight.crystals[0].lit);
    assert.deepEqual(fight.orb.tile, { x: 2, z: 2 });
    assert.equal(fight.colour, "white");
});

test("the wrong colour fizzles: crystal stays dark and the orb restarts", () => {
    const { fight, player } = setup([{ x: 6, z: 2 }], [{ tile: { x: 5, z: -1 }, kind: "yellow" }]);
    fight.paint(fight.crabs[0], "melee");
    for (let i = 0; i < 7; i++) fight.tick(player);
    assert.ok(!fight.crystals[0].lit);
    assert.deepEqual(fight.orb.tile, { x: 2, z: 2 });
});

test("a coloured orb meeting a crab of another colour vanishes", () => {
    const { fight, player } = setup([{ x: 6, z: 2 }, { x: 5, z: -2 }], []);
    fight.paint(fight.crabs[0], "melee");
    fight.paint(fight.crabs[1], "magic");
    const seen: string[] = [];
    for (let i = 0; i < 7; i++) {
        fight.tick(player);
        seen.push(`${fight.orb.tile.x},${fight.orb.tile.z}`);
    }
    assert.ok(seen.includes("2,2"));
    assert.equal(fight.colour, "white");
});

test("crab colours fade, smashing stuns, and crabs chase only within three tiles", () => {
    const { fight, player } = setup([{ x: 10, z: 10 }], []);
    const crab = fight.crabs[0];
    fight.paint(crab, "ranged");
    assert.equal(crab.colour, "green");
    for (let i = 0; i < COLOUR_TICKS; i++) fight.tick(player);
    assert.equal(crab.colour, "white");
    assert.deepEqual(crab.npc.tile, { x: 10, z: 10 });
    player.tile = { x: 10 + CRAB_AGGRO_RANGE, z: 10 };
    fight.tick(player);
    assert.deepEqual(crab.npc.tile, { x: 11, z: 10 });
    fight.smash(crab);
    assert.equal(crab.colour, "red");
    player.tile = { x: 13, z: 11 };
    for (let i = 0; i < 10; i++) fight.tick(player);
    assert.deepEqual(crab.npc.tile, { x: 11, z: 10 });
});

test("a crab bites a raider standing beside it every four ticks", () => {
    const { fight, player } = setup([{ x: 10, z: 10 }], []);
    player.tile = { x: 11, z: 10 };
    const bites = Array.from({ length: 12 }, () => fight.tick(player).length).reduce((a, b) => a + b);
    assert.equal(bites, 3);
});

test("every crab beside a raider bites, not just the first", () => {
    const { fight, player } = setup([{ x: 10, z: 10 }, { x: 12, z: 11 }], []);
    player.tile = { x: 11, z: 11 };
    fight.tick(player);
    const bites = Array.from({ length: 8 }, () => fight.tick(player).length).reduce((a, b) => a + b);
    assert.equal(bites, 4);
});

test("a crab diagonal to its raider steps round to a side and bites", () => {
    const { fight, player } = setup([{ x: 10, z: 10 }], []);
    player.tile = { x: 11, z: 11 };
    const bites = fight.tick(player).length + fight.tick(player).length;
    assert.equal(Math.abs(fight.crabs[0].npc.tile.x - 11) + Math.abs(fight.crabs[0].npc.tile.z - 11), 1);
    assert.equal(bites, 1);
});

test("a crab faces its raider while it chases or stands in reach", () => {
    const { fight, player } = setup([{ x: 10, z: 10 }], []);
    const crab = fight.crabs[0];
    assert.ok(!fight.facesRaider(crab, player.tile));
    player.tile = { x: 12, z: 12 };
    fight.tick(player);
    assert.ok(fight.facesRaider(crab, player.tile));
});

test("a crab under its raider steps out to a side", () => {
    const { fight, player } = setup([{ x: 10, z: 10 }], []);
    player.tile = { x: 11, z: 10 };
    fight.tick(player);
    player.tile = { x: 10, z: 10 };
    fight.tick(player);
    const t = fight.crabs[0].npc.tile;
    assert.equal(Math.abs(t.x - 10) + Math.abs(t.z - 10), 1);
});

test("the orb hurts a raider in its path and restarts", () => {
    const { fx, fight, player } = setup([], []);
    player.tile = { x: 4, z: 2 };
    fx.drain();
    fight.tick(player);
    fight.tick(player);
    fx.tick();
    const hits = fx.drain().filter((e) => e.kind === "hit");
    assert.equal(hits.length, 1);
    assert.deepEqual(fight.orb.tile, { x: 2, z: 2 });
});

test("followStep goes diagonally first, slides along a wall and stops beside the target", () => {
    assert.deepEqual(followStep({ x: 0, z: 0 }, { x: 3, z: 1 }), { x: 1, z: 1 });
    assert.deepEqual(followStep({ x: 0, z: 0 }, { x: 1, z: 3 }), { x: 1, z: 1 });
    assert.deepEqual(followStep({ x: 0, z: 0 }, { x: 3, z: 0 }), { x: 1, z: 0 });
    assert.deepEqual(followStep({ x: 0, z: 0 }, { x: 1, z: 1 }), { x: 1, z: 0 });
    assert.equal(followStep({ x: 0, z: 0 }, { x: 1, z: 0 }), null);
    const wallAtX1 = (t: { x: number; z: number }) => t.x !== 1;
    assert.deepEqual(followStep({ x: 0, z: 0 }, { x: 3, z: 2 }, wallAtX1), { x: 0, z: 1 });
    assert.equal(followStep({ x: 0, z: 0 }, { x: 3, z: 0 }, wallAtX1), null);
});
