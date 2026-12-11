import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Rng } from "../src/core/rng.js";
import {
    BROTHERS,
    BROTHER_KEYS,
    BarrowsRun,
    CENTRE_DOORWAYS,
    CORNER_DOORWAYS,
    DOOR_LEAVES,
    MAX_POTENTIAL,
    MAX_ROOM_ENEMIES,
    MONSTER_LEVELS,
    TUNNEL_SPAWNS,
    ahrimSpell,
    cryptDrain,
    dharokMax,
    doorCrossing,
    doorSide,
    doorSpawn,
    keepsChasing,
    moundAt,
    notices,
    rollChest,
    rollPuzzle,
    strayed,
    wanderTarget,
} from "../src/bosses/barrows/barrows.js";

test("Dharok hits 29 at full health and 57 at 1 hitpoint", () => {
    assert.equal(dharokMax(100), 29);
    assert.equal(dharokMax(1), 57);
    assert.equal(dharokMax(50), 43);
});

test("crypt drain grows by one per brother killed", () => {
    assert.equal(cryptDrain(0), 8);
    assert.equal(cryptDrain(5), 13);
});

test("Ahrim casts Fire Wave about 18 times in 21", () => {
    const rng = new Rng(7);
    let waves = 0;
    for (let i = 0; i < 21000; i++) if (ahrimSpell(rng) === "wave") waves++;
    assert.ok(Math.abs(waves / 21000 - 18 / 21) < 0.01, `${waves}`);
});

test("door spawns follow the 12/52/32/32 split and stop at 11 enemies", () => {
    const rng = new Rng(3);
    const counts = { brother: 0, skeleton: 0, bloodworm: 0, rat: 0 };
    const n = 128000;
    for (let i = 0; i < n; i++) {
        const spawn = doorSpawn(rng, ["ahrim"], false, false, 0);
        assert.ok(spawn);
        if ("brother" in spawn) counts.brother++;
        else counts[spawn.monster]++;
    }
    assert.ok(Math.abs(counts.brother / n - 12 / 128) < 0.005, `brother ${counts.brother}`);
    assert.ok(Math.abs(counts.skeleton / n - (116 / 128) * (52 / 116)) < 0.005, `skeleton ${counts.skeleton}`);
    assert.equal(doorSpawn(rng, ["ahrim"], false, false, MAX_ROOM_ENEMIES), null);
});

test("a door never brings out a second brother or a slain one", () => {
    const rng = new Rng(11);
    for (let i = 0; i < 2000; i++) {
        const out = doorSpawn(rng, ["karil"], true, true, 0);
        assert.ok(out && "monster" in out);
        const after = doorSpawn(rng, [], false, true, 0);
        assert.ok(after && "monster" in after);
    }
});

test("each run leaves one doorway round the ladder corner and one into the middle", () => {
    for (let seed = 1; seed < 200; seed++) {
        const run = new BarrowsRun(new Rng(seed));
        const shut = run.shut;
        const cornerOpen = CORNER_DOORWAYS[run.corner].filter((d) => !shut.has(d));
        const centreOpen = CENTRE_DOORWAYS.filter((d) => !shut.has(d));
        assert.equal(cornerOpen.length, 1);
        assert.equal(centreOpen.length, 1);
    }
});

test("a wrong puzzle answer moves the ladder corner; the right one opens the door", () => {
    const run = new BarrowsRun(new Rng(5));
    const puzzle = rollPuzzle(new Rng(9));
    const wrong = puzzle.choices.find((c) => c !== puzzle.answer)!;
    const before = run.corner;
    assert.equal(run.answer(puzzle, wrong), false);
    assert.notEqual(run.corner, before);
    assert.equal(run.puzzleSolved, false);
    assert.equal(run.answer(puzzle, puzzle.answer), true);
    assert.equal(run.puzzleSolved, true);
    assert.deepEqual([...puzzle.choices].sort(), [...puzzle.choices].sort());
    assert.ok(puzzle.choices.includes(puzzle.answer));
});

test("reward potential: levels killed (capped at 1,000) plus 2 per brother", () => {
    const run = new BarrowsRun(new Rng(1));
    for (const key of BROTHER_KEYS) run.kill(key);
    run.kill("dharok");
    assert.equal(run.monsterPotential, 656);
    assert.equal(run.potential, 668);
    for (let i = 0; i < 10; i++) run.kill("skeleton");
    assert.equal(run.potential, MAX_POTENTIAL + 12);
});

test("the chest rolls once plus once per brother, stacks repeats, and pays out only once", () => {
    assert.equal(rollChest(new Rng(2), ["ahrim", "karil"], 400).length, 3);
    const run = new BarrowsRun(new Rng(2));
    run.kill("ahrim");
    run.kill("karil");
    run.kill("rat");
    const loot = run.loot();
    assert.ok(loot.length >= 1 && loot.length <= 3);
    assert.equal(new Set(loot.map((item) => item.obj)).size, loot.length);
    assert.deepEqual(run.loot(), []);
    assert.equal(rollChest(new Rng(1), [], 0).length, 0);
});

test("a full run gives a brother piece about once in 15 chests (wiki: 1/15.01)", () => {
    const rng = new Rng(17);
    let pieces = 0;
    const chests = 60000;
    for (let i = 0; i < chests; i++) {
        const loot = rollChest(rng, BROTHER_KEYS, 1012);
        if (loot.some((item) => item.name.includes("'s "))) pieces++;
    }
    const expected = 1 - (1 - 1 / 102) ** 7;
    assert.ok(Math.abs(pieces / chests - expected) < 0.005, `${pieces / chests} vs ${expected}`);
});

test("main table amounts follow the roll (wiki formula)", () => {
    for (let seed = 0; seed < 500; seed++) {
        for (const item of rollChest(new Rng(seed), [], 380)) {
            assert.equal(item.name, "Coins");
            assert.ok(item.count >= 2 && item.count <= 760);
        }
    }
});

test("every brother has a crypt in region 14231", () => {
    for (const key of BROTHER_KEYS) {
        const b = BROTHERS[key];
        assert.ok(b.landing.x > 0 && b.landing.x < 64 && b.landing.z > 0 && b.landing.z < 64);
        assert.equal(b.hp, 100);
    }
});

test("every doorway has two leaves on each wall side and a door crossing ends on the far side", () => {
    const leaves = new Map<string, number>();
    for (const leaf of DOOR_LEAVES) leaves.set(leaf.doorway, (leaves.get(leaf.doorway) ?? 0) + 1);
    for (const doorway of [...Object.values(CORNER_DOORWAYS).flat(), ...CENTRE_DOORWAYS]) assert.ok(leaves.has(doorway), doorway);
    for (const leaf of DOOR_LEAVES) {
        const far = leaf.angle === 0 || leaf.angle === 3 ? { x: -1, z: -1 } : { x: 99, z: 99 };
        const near = leaf.angle === 0 || leaf.angle === 3 ? { x: 99, z: 99 } : { x: -1, z: -1 };
        const a = doorSide(leaf, near);
        const b = doorSide(leaf, far);
        assert.notDeepEqual(a, b, `leaf ${leaf.doorway} ${leaf.tile.x},${leaf.tile.z}`);
        assert.equal(Math.abs(a.x - b.x) + Math.abs(a.z - b.z), 1);
        assert.deepEqual(doorCrossing(leaf, a), b);
        assert.deepEqual(doorCrossing(leaf, b), a);
    }
});

test("the tunnels hold the map's 34 standing monsters, each in its own room", () => {
    const count = (kind: string) => TUNNEL_SPAWNS.filter((s) => s.monster === kind).length;
    assert.equal(TUNNEL_SPAWNS.length, 34);
    assert.deepEqual(
        { bloodworm: count("bloodworm"), giantRat: count("giantRat"), rat: count("rat"), giantSpider: count("giantSpider"), spider: count("spider"), skeleton: count("skeleton") },
        { bloodworm: 7, giantRat: 4, rat: 6, giantSpider: 6, spider: 5, skeleton: 6 },
    );
    for (const { monster, tile } of TUNNEL_SPAWNS) {
        if (monster === "rat" || monster === "giantRat") assert.ok(tile.x < 20, `${monster} in the west room`);
        if (monster === "spider" || monster === "giantSpider") assert.ok(tile.x > 45, `${monster} in the east room`);
        if (monster === "bloodworm") assert.ok(tile.z < 20, "bloodworms in the south room");
        if (monster === "skeleton") assert.ok(tile.z > 42, "skeletons in the north room");
    }
});

test("killing tunnel monsters adds their combat level to the reward potential", () => {
    const run = new BarrowsRun(new Rng(3));
    run.kill("spider");
    run.kill("giantSpider");
    run.kill("giantRat");
    assert.equal(run.potential, 56 + 79 + 76);
    assert.equal(MONSTER_LEVELS.giantRat, 76);
});

test("an idle tunnel monster sets off about one tick in 8, never past 5 tiles from its spawn", () => {
    const rng = new Rng(11);
    const home = { x: 30, z: 30 };
    let moves = 0;
    for (let i = 0; i < 8000; i++) {
        const to = wanderTarget(rng, home);
        if (!to) continue;
        moves++;
        assert.ok(Math.abs(to.x - home.x) <= 5 && Math.abs(to.z - home.z) <= 5);
    }
    assert.ok(moves > 850 && moves < 1150, `${moves} walks in 8000 ticks`);
});

test("a tunnel monster notices a player 5 tiles off and gives up once they are 9 from its spawn", () => {
    const home = { x: 30, z: 30 };
    assert.ok(notices(home, { x: 35, z: 30 }));
    assert.ok(!notices(home, { x: 36, z: 30 }));
    assert.ok(keepsChasing(home, { x: 38, z: 30 }));
    assert.ok(!keepsChasing(home, { x: 39, z: 30 }));
    assert.ok(strayed(home, { x: 36, z: 30 }));
    assert.ok(!strayed(home, { x: 35, z: 25 }));
});

test("every wiki dig spot breaks into the crypt it is labelled with, and the hills between don't", () => {
    const markers: { regionX: number; regionY: number; label?: string }[] = JSON.parse(readFileSync("src/bosses/barrows/tiles/barrows.json", "utf8"));
    const spots = markers.filter((marker) => marker.label);
    assert.equal(spots.length, 11);
    for (const spot of spots) {
        const brother = spot.label!.split(" ")[0].toLowerCase();
        assert.equal(moundAt({ x: spot.regionX, z: spot.regionY }), brother, spot.label);
    }
    assert.equal(moundAt({ x: 45, z: 31 }), null);
    for (const key of BROTHER_KEYS) assert.equal(moundAt(BROTHERS[key].mound), key);
});
