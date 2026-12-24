import assert from "node:assert/strict";
import { test } from "node:test";
import { SimNpc, SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { HeadAim, OlmHazards } from "../src/cox/olm/hazards.js";
import { isOlmFloor } from "../src/cox/olm/view.js";
import { DOUSE_SPELLS, douser, freeRunes } from "../src/cox/olm/douse.js";

const HEAD: HeadAim = { side: "east", zone: "front", enraged: false };

function setup(z = 44) {
    const fx = new Fx(new Rng(5));
    const player = new SimPlayer("Raider", { x: 32, z }, 99);
    const hazards = new OlmHazards(fx, {
        columns: [28, 29, 30, 31, 32, 33, 34, 35, 36, 37],
        contains: isOlmFloor,
        players: () => [player],
        spawn: (type, t) => new SimNpc(type, t, 1),
        despawn: () => undefined,
    });
    const run = (ticks: number) => {
        for (let i = 0; i < ticks; i++) {
            fx.tick();
            hazards.tick([player]);
        }
    };
    return { fx, player, hazards, run };
}

test("fire walls close two ticks after the cast, burn from the fourth and hit whoever is between them on the eleventh", () => {
    const { player, hazards, run } = setup();
    hazards.fireWall(HEAD, player);
    run(1);
    assert.equal(hazards.closedTiles().length, 0);
    run(1);
    assert.equal(hazards.closedTiles().length, 20);
    assert.equal(hazards.fireWallNpcs().length, 0);
    run(2);
    assert.equal(hazards.fireWallNpcs().length, 20);
    run(6);
    assert.equal(player.hp, 99);
    run(1);
    assert.ok(player.hp >= 99 - 65 && player.hp <= 99 - 41, `${player.hp}`);
    assert.equal(hazards.fireWallNpcs().length + hazards.closedTiles().length, 0);
});

test("standing on a wall as it closes hurts and throws the player outwards", () => {
    const { player, hazards, run } = setup();
    hazards.fireWall(HEAD, player);
    player.tile = { x: 32, z: 45 };
    run(3);
    assert.ok(player.hp >= 89 && player.hp <= 94);
    assert.deepEqual(player.tile, { x: 32, z: 46 });
});

test("dousing one segment opens a gap a tick later; walking out through it takes no damage", () => {
    const { player, hazards, run } = setup();
    hazards.fireWall(HEAD, player);
    run(4);
    const segment = hazards.fireWallNpcs().find((n) => n.tile.x === 32 && n.tile.z === 45)!;
    assert.ok(hazards.douse(segment));
    assert.ok(!hazards.douse(segment), "a doused segment can't be doused again");
    run(1);
    assert.equal(hazards.closedTiles().length, 19);
    run(1);
    assert.equal(hazards.fireWallNpcs().length, 19);
    player.tile = { x: 32, z: 45 };
    run(5);
    assert.equal(player.hp, 99);
});

test("a doused segment doesn't save a player who stays between the walls", () => {
    const { player, hazards, run } = setup();
    hazards.fireWall(HEAD, player);
    run(4);
    hazards.douse(hazards.fireWallNpcs()[0]);
    run(7);
    assert.ok(player.hp <= 99 - 41);
});

test("a crystal bomb goes off 11 ticks after the cast: 15 more for each tile closer, nothing four tiles away", () => {
    for (const [distance, damage] of [[0, 60], [1, 45], [3, 15], [4, 0]]) {
        const { fx, player, hazards, run } = setup();
        hazards.crystalBombs(HEAD);
        const bomb = fx.drain().flatMap((e) => (e.kind === "projectile" ? [e.to as { x: number; z: number }] : []));
        assert.equal(bomb.length, 1);
        player.tile = { x: bomb[0].x + (bomb[0].x > 33 ? -distance : distance), z: bomb[0].z };
        run(10);
        assert.equal(player.hp, 99);
        run(1);
        assert.equal(player.hp, 99 - damage);
    }
});

test("deep burn pulses six times, eight ticks apart, 5 damage and 2 off each stat", () => {
    const { player, hazards, run, fx } = setup();
    hazards.deepBurn(HEAD, player);
    const pulses: number[] = [];
    for (let t = 1; t <= 60; t++) {
        run(1);
        if (fx.drain().some((e) => e.kind === "say")) pulses.push(t);
    }
    assert.equal(pulses.length, 6);
    for (let i = 1; i < 6; i++) assert.equal(pulses[i] - pulses[i - 1], 8);
    assert.equal(player.hp, 99 - 30);
    assert.equal(player.stats.attack, 87);
});

test("acid drips on every tile for 20 ticks, on the one a run passes over too", () => {
    const { player, hazards, run } = setup(40);
    hazards.acidDrip(HEAD, player);
    run(1);
    assert.deepEqual(hazards.poolTiles, [{ x: 32, z: 40 }]);
    player.tile = { x: 32, z: 42 };
    run(1);
    assert.equal(hazards.poolTiles.length, 3);
    run(18);
    assert.ok(!hazards.dripping(player));
});

test("a siphon takes a fifth of the hitpoints plus one after 8 ticks and gives Olm five times that", () => {
    const { fx, player, hazards, run } = setup();
    hazards.siphon(HEAD);
    const pools = fx.drain().flatMap((e) => (e.kind === "projectile" ? [e.to as { x: number; z: number }] : []));
    player.tile = pools.some((p) => p.x === 30 && p.z === 44) ? { x: 31, z: 44 } : { x: 30, z: 44 };
    run(7);
    assert.equal(player.hp, 99);
    run(1);
    assert.equal(player.hp, 99 - 20);
    assert.equal(hazards.takeSiphonHeal(), 100);
});

test("a lone portal warps after 8 ticks and hurts a tick later, 5 for each tile", () => {
    const { player, hazards, run } = setup();
    const from = player.tile;
    hazards.portals([[player, null]], false);
    run(8);
    const moved = Math.max(Math.abs(player.tile.x - from.x), Math.abs(player.tile.z - from.z));
    assert.ok(moved > 0);
    assert.equal(player.hp, 99);
    run(1);
    assert.equal(player.hp, 99 - 5 * moved);
});

const pays = (have: Record<string, number>) => (cost: Readonly<Record<string, number>>) => Object.entries(cost).every(([rune, n]) => (have[rune] ?? 0) >= n);

test("water in the inventory is poured first: a gourd vial empties, a watering can loses a level", () => {
    assert.deepEqual(douser([null, "obj.saradomin_brew_4", "obj.raids_vial_water"], 99, [], () => true), { item: 2, emptied: "obj.raids_vial_empty" });
    assert.deepEqual(douser(["obj.watering_can_1"], 99, [], () => true), { item: 0, emptied: "obj.watering_can_0" });
    assert.equal(douser(["obj.watering_can_0", "obj.raids_vial_empty"], 1, [], () => false), null);
});

test("without water it casts the lowest-level water or ice spell it has the level and runes for", () => {
    const strike = pays({ "Water rune": 10, "Air rune": 10, "Mind rune": 10 });
    assert.equal((douser([], 99, [], strike) as { spell: { name: string } }).spell.name, "Water Strike");
    assert.equal(douser([], 4, [], strike), null);
    const barrage = pays({ "Water rune": 100, "Blood rune": 100, "Death rune": 100 });
    assert.equal((douser([], 99, [], barrage) as { spell: { name: string } }).spell.name, "Ice Blitz");
    assert.equal((douser([], 90, [], barrage) as { spell: { name: string } }).spell.name, "Ice Blitz");
    assert.equal(douser([], 81, [], barrage), null);
});

test("a Kodai wand or water staff pays the water runes, so blood and death in a pouch cast Ice Blitz", () => {
    const pouch = pays({ "Blood rune": 100, "Death rune": 100, "Soul rune": 100 });
    assert.equal(douser([], 99, [], pouch), null);
    const found = douser([], 99, ["Kodai wand"], pouch) as { spell: { name: string }; cost: Record<string, number> };
    assert.equal(found.spell.name, "Ice Blitz");
    assert.deepEqual(found.cost, { "Death rune": 2, "Blood rune": 2 });
    assert.ok(freeRunes(["Mist battlestaff"]).has("Air rune"));
    assert.ok(freeRunes(["Tome of water"]).has("Water rune"));
    assert.equal(freeRunes(["Tumeken's shadow"]).size, 0);
});

test("douse spells follow the wiki's levels and rune costs", () => {
    const barrage = DOUSE_SPELLS.find((s) => s.name === "Ice Barrage")!;
    assert.equal(barrage.level, 94);
    assert.deepEqual(barrage.runes, { "Death rune": 4, "Blood rune": 2, "Water rune": 6 });
    assert.deepEqual(DOUSE_SPELLS.map((s) => s.level), [...DOUSE_SPELLS.map((s) => s.level)].sort((a, b) => a - b));
});
