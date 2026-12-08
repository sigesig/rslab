import assert from "node:assert/strict";
import { test } from "node:test";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile } from "../src/core/tile.js";
import { VASA_SIZE, VasaFight } from "../src/cox/rooms/vasa.js";
import { edgeDistance } from "../src/cox/rooms/tekton.js";
import { CoxScaling } from "../src/cox/scaling.js";

const CENTRE = { x: 14, z: 13 };
const CRYSTALS = [
    { x: 6, z: 23 },
    { x: 23, z: 23 },
    { x: 6, z: 5 },
    { x: 23, z: 5 },
];

function setup() {
    const fx = new Fx(new Rng(11));
    let defence = 0;
    const boulders: SimPlayer[] = [];
    const vasa = new VasaFight(fx, CoxScaling.SOLO_MAXED, CENTRE, CRYSTALS, { x: 15, z: 0 }, 175, {
        boulderHit: (p) => boulders.push(p),
        walkable: (t: Tile) => t.x >= 2 && t.x <= 28 && t.z >= 2 && t.z <= 28,
        restoreDefence: (n) => (defence += n),
    });
    const player = new SimPlayer("Raider", { x: 15, z: 1 }, 99);
    return { fx, vasa, player, boulders, defence: () => defence };
}

function walk(fight: VasaFight) {
    const goal = fight.moveGoal;
    if (!goal) return;
    const t = fight.vasa.tile;
    fight.vasa.tile = { x: t.x + Math.sign(goal.x - t.x), z: t.z + Math.sign(goal.z - t.z) };
}

function run(fx: Fx, fight: VasaFight, players: SimPlayer[], ticks: number) {
    for (let i = 0; i < ticks; i++) {
        fx.tick();
        fight.tick(players);
        walk(fight);
    }
}

test("the opening teleport puts a solo raider beside him and blasts for their hitpoints less five", () => {
    const { fx, vasa, player } = setup();
    vasa.tick([player]);
    assert.equal(vasa.mode, "dormant");
    player.tile = { x: 15, z: 4 };
    player.hp = 80;
    vasa.tick([player]);
    assert.equal(vasa.mode, "charge");
    assert.equal(edgeDistance(vasa.vasa.tile, VASA_SIZE, player.tile), 1);
    assert.equal(player.frozenTicks, 8);
    assert.ok(player.prayerLockTicks > 8);
    assert.equal(vasa.hit(vasa.vasa, 50, "melee"), 0);
    run(fx, vasa, [player], 8);
    assert.equal(player.hp, 5);
    assert.equal(vasa.mode, "to-crystal");
});

test("only the glowing crystal takes damage: no ranged, a third of magic; breaking it picks another", () => {
    const { fx, vasa, player } = setup();
    player.tile = { x: 15, z: 4 };
    vasa.tick([player]);
    run(fx, vasa, [player], 8);
    const target = vasa.target!;
    const other = vasa.crystals.find((c) => c !== target)!;
    assert.equal(vasa.hit(other.npc, 50, "melee"), 0);
    assert.equal(vasa.hit(target.npc, 50, "ranged"), 0);
    assert.equal(vasa.hit(target.npc, 30, "magic"), 10);
    assert.equal(vasa.hit(target.npc, 500, "melee"), 110);
    run(fx, vasa, [player], 1);
    assert.notEqual(vasa.target, target);
    assert.equal(vasa.mode, "to-crystal");
});

test("siphoning heals and restores Defence only when the timer runs out, then he teleports again", () => {
    const { fx, vasa, player, defence } = setup();
    player.tile = { x: 15, z: 4 };
    vasa.tick([player]);
    player.hp = 99;
    run(fx, vasa, [player], 8);
    player.tile = { x: 2, z: 2 };
    for (let i = 0; i < 40 && vasa.mode !== "siphon"; i++) run(fx, vasa, [player], 1);
    assert.equal(vasa.mode, "siphon");
    vasa.vasa.hp = 100;
    assert.equal(vasa.hit(vasa.vasa, 50, "melee"), 0);
    let ticks = 0;
    while (vasa.mode === "siphon" && ticks < 100) {
        run(fx, vasa, [player], 1);
        ticks++;
    }
    assert.equal(vasa.mode, "to-centre");
    assert.ok(vasa.vasa.hp > 100);
    assert.ok(defence() > 0);
    for (let i = 0; i < 30 && vasa.mode === "to-centre"; i++) run(fx, vasa, [player], 1);
    assert.equal(vasa.mode, "charge");
});

test("boulders fly every three ticks while he walks and land on the 3x3 after three ticks", () => {
    const { fx, vasa, player, boulders } = setup();
    player.tile = { x: 15, z: 4 };
    vasa.tick([player]);
    run(fx, vasa, [player], 8);
    player.hp = 99;
    player.tile = { x: vasa.vasa.tile.x - 3, z: vasa.vasa.tile.z };
    const before = boulders.length;
    for (let i = 0; i < 6; i++) {
        fx.tick();
        vasa.tick([player]);
    }
    assert.ok(boulders.length > before);
});
