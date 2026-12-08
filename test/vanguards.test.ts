import assert from "node:assert/strict";
import { test } from "node:test";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { sameTile } from "../src/core/tile.js";
import { VanguardsFight } from "../src/cox/rooms/vanguards.js";
import { CoxScaling } from "../src/cox/scaling.js";

const SPAWNS = [
    { x: 11, z: 13 },
    { x: 19, z: 13 },
    { x: 15, z: 19 },
];

function setup() {
    const fx = new Fx(new Rng(5));
    const restored: string[] = [];
    const fight = new VanguardsFight(fx, CoxScaling.SOLO_MAXED, SPAWNS, 1, (v) => restored.push(v.kind));
    const player = new SimPlayer("Raider", { x: 15, z: 2 }, 99);
    return { fx, fight, player, restored };
}

function wake(fight: VanguardsFight, player: SimPlayer) {
    player.tile = { x: 15, z: 9 };
    fight.tick([player]);
    assert.equal(fight.mode, "fight");
}

test("vanguards sleep until someone comes within eight tiles, and take no damage asleep", () => {
    const { fight, player } = setup();
    fight.tick([player]);
    assert.equal(fight.mode, "dormant");
    assert.equal(fight.hit(fight.vanguards[0], 30), 0);
    wake(fight, player);
});

test("a hit opening a gap over 40% heals all three to full and starts a shuffle", () => {
    const { fight, player, restored } = setup();
    wake(fight, player);
    const [melee, ranged] = fight.vanguards;
    const max = melee.npc.maxHp;
    assert.equal(fight.hit(melee, Math.ceil(max * 0.45)), Math.ceil(max * 0.45));
    fight.tick([player]);
    assert.equal(fight.mode, "shuffle");
    assert.ok(fight.vanguards.every((v) => v.npc.hp === max));
    assert.deepEqual(restored, ["melee", "ranged", "magic"]);
    const goal = fight.shuffleGoal(ranged)!;
    assert.ok(SPAWNS.some((s) => sameTile(s, goal)) && !sameTile(goal, SPAWNS[1]));
});

test("a killing blow while the others are healthy leaves one hitpoint", () => {
    const { fight, player } = setup();
    wake(fight, player);
    const [melee] = fight.vanguards;
    assert.equal(fight.hit(melee, 999), melee.npc.maxHp - 1);
    assert.equal(melee.npc.hp, 1);
});

test("all three low together die one by one", () => {
    const { fight, player } = setup();
    wake(fight, player);
    for (const v of fight.vanguards) v.npc.hp = 5;
    fight.hit(fight.vanguards[0], 10);
    assert.equal(fight.vanguards[0].npc.hp, 0);
    fight.hit(fight.vanguards[1], 10);
    fight.hit(fight.vanguards[2], 10);
    assert.equal(fight.tick([player]), true);
    assert.equal(fight.mode, "dead");
});

test("shells can't be killed: in-flight hits cap at one hitpoint, later hits do nothing", () => {
    const { fight, player } = setup();
    wake(fight, player);
    fight.vanguards[0].npc.hp = 10;
    fight.tick([player]);
    assert.equal(fight.mode, "shuffle");
    const ranged = fight.vanguards[1];
    ranged.npc.hp = 20;
    assert.equal(fight.hit(ranged, 50), 19);
    for (let i = 0; i < 4; i++) fight.tick([player]);
    assert.equal(fight.hit(ranged, 1), 0);
});

test("a shuffle ends at the next spots round the room, teleporting stragglers", () => {
    const { fight, player } = setup();
    wake(fight, player);
    fight.vanguards[0].npc.hp = 1;
    fight.tick([player]);
    const goals = fight.vanguards.map((v) => fight.shuffleGoal(v)!);
    for (let i = 0; i < 16 && fight.mode === "shuffle"; i++) fight.tick([player]);
    assert.equal(fight.mode, "fight");
    fight.vanguards.forEach((v, i) => assert.deepEqual(v.npc.tile, goals[i]));
});

test("standing next to a shell as it passes hurts every two ticks", () => {
    const { fx, fight, player } = setup();
    wake(fight, player);
    fight.vanguards[0].npc.hp = 1;
    fight.tick([player]);
    player.tile = { x: 10, z: 13 };
    fx.drain();
    fight.tick([player]);
    fight.tick([player]);
    fx.tick();
    assert.ok(fx.drain().some((e) => e.kind === "hit" && e.damage >= 3 && e.damage <= 6));
});
