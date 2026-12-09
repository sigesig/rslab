import assert from "node:assert/strict";
import { test } from "node:test";
import { SimNpc, SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile } from "../src/core/tile.js";
import { OlmArena, OlmHazards } from "../src/cox/olm/hazards.js";
import { DOUSE_SPELLS, douser, freeRunes } from "../src/cox/olm/douse.js";

function wallAround(player: SimPlayer) {
    const fx = new Fx(new Rng(5));
    const despawned: SimNpc[] = [];
    const columns = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const arena: OlmArena = {
        columns,
        rows: columns,
        contains: (t: Tile) => t.x >= 0 && t.x < 10 && t.z >= 0 && t.z < 10,
        players: () => [player],
        randomTile: () => ({ x: 0, z: 0 }),
        freeNear: (t: Tile) => t,
        spawn: (type: string, t: Tile) => new SimNpc(type, t, 1),
        despawn: (npc: SimNpc) => despawned.push(npc),
    };
    const hazards = new OlmHazards(fx, arena);
    hazards.fireWall(new SimNpc("head", { x: 5, z: 12 }, 1), player);
    return { fx, hazards, despawned };
}

function burnOut(fx: Fx, hazards: OlmHazards, player: SimPlayer) {
    for (let i = 0; i < 9; i++) {
        fx.tick();
        hazards.tick([player]);
    }
}

test("a player left between the fire walls takes 50-65 when they burn out", () => {
    const player = new SimPlayer("Raider", { x: 4, z: 5 }, 99);
    const { fx, hazards } = wallAround(player);
    assert.equal(hazards.fireWallNpcs().length, 20);
    burnOut(fx, hazards, player);
    assert.ok(player.hp >= 99 - 65 && player.hp <= 99 - 50, `${player.hp}`);
    assert.equal(hazards.fireWallNpcs().length, 0);
});

test("dousing one segment opens a gap; walking out through it takes no damage", () => {
    const player = new SimPlayer("Raider", { x: 4, z: 5 }, 99);
    const { fx, hazards, despawned } = wallAround(player);
    const segment = hazards.fireWallNpcs().find((n) => n.tile.x === 4 && n.tile.z === 6)!;
    assert.ok(hazards.douse(segment));
    assert.deepEqual(despawned, [segment]);
    assert.equal(hazards.fireWallNpcs().length, 19);
    assert.ok(!hazards.douse(segment), "a doused segment can't be doused again");
    player.tile = { x: 4, z: 6 };
    burnOut(fx, hazards, player);
    assert.equal(player.hp, 99);
});

test("a doused segment doesn't save a player who stays between the walls", () => {
    const player = new SimPlayer("Raider", { x: 4, z: 5 }, 99);
    const { fx, hazards } = wallAround(player);
    hazards.douse(hazards.fireWallNpcs()[0]);
    burnOut(fx, hazards, player);
    assert.ok(player.hp <= 99 - 50);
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
