import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { tile } from "../src/core/tile.js";
import { GATES, PLAYER_START, PuzzleType, ScabarasPuzzle, plate, slotOf } from "../src/toa/rooms/scabaras.js";
import { ToaScaling } from "../src/toa/scaling.js";

const LAYOUT: PuzzleType[] = ["memory", "sum", "light", "pillar"];

function setup(layout = LAYOUT, seed = 4, teamSize = 1) {
    const fx = new Fx(new Rng(seed));
    const player = new SimPlayer("p", PLAYER_START);
    const puzzle = new ScabarasPuzzle(fx, new ToaScaling(0), player, () => false, teamSize, layout);
    puzzle.start();
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            puzzle.tick();
        }
    };
    const step = (t = player.tile) => {
        player.tile = t;
        puzzle.stepped(t);
    };
    return { fx, player, puzzle, run, step };
}

test("puzzle rooms: a first room's puzzle unlocks the other branch's second room and door", () => {
    const { puzzle } = setup();
    assert.equal(slotOf(plate(0, [1, 1])), 0);
    assert.equal(slotOf(plate(3, [5, 6])), 3);
    assert.equal(slotOf(PLAYER_START), -1);
    assert.ok(puzzle.canUse(0) && puzzle.canUse(2));
    assert.ok(!puzzle.canUse(1) && !puzzle.canUse(3));
    assert.ok(puzzle.closed(GATES[0]));
    puzzle.flip(plate(2, [1, 1]));
    assert.ok(!puzzle.canUse(1));
});

test("sequence: the button flashes five plates; stepping them in order solves it, a wrong one drops rocks", () => {
    const s = setup();
    assert.ok(s.puzzle.pressButton());
    assert.ok(!s.puzzle.pressButton(), "not while it is still showing");
    const order = [...s.puzzle.sequenceShown!];
    assert.equal(new Set(order).size, 5);
    s.run(7);
    const wrong = s.puzzle.memoryPlates.findIndex((_, i) => i !== order[0]);
    const hp = s.player.hp;
    s.step(s.puzzle.memoryPlates[wrong]);
    assert.ok(s.player.hp < hp);
    assert.equal(s.puzzle.sequenceShown, null);
    s.puzzle.pressButton();
    const again = [...s.puzzle.sequenceShown!];
    s.run(7);
    for (const i of again) s.step(s.puzzle.memoryPlates[i]);
    assert.ok(s.puzzle.completed[0]);
    assert.ok(!s.puzzle.closed(GATES[0]));
    assert.ok(s.puzzle.canUse(3));
});

test("additions: plate values add up to the tablet's number; going over resets it", () => {
    const s = setup(["light", "sum", "memory", "pillar"]);
    s.puzzle.completed[2] = true;
    assert.equal(s.puzzle.readTablet(), s.puzzle.goal);
    assert.ok(s.puzzle.goal >= 20 && s.puzzle.goal <= 45);
    const plates = [...s.puzzle.sumPlates.values()].sort((a, b) => b.value - a.value);
    const hp = s.player.hp;
    let left = s.puzzle.goal;
    for (const p of plates) {
        if (p.value > left) continue;
        s.step(p.at);
        left -= p.value;
        if (left === 0) break;
    }
    assert.equal(left, 0);
    assert.ok(s.puzzle.completed[1]);
    assert.equal(s.player.hp, hp);
    const over = setup(["light", "sum", "memory", "pillar"]);
    over.puzzle.completed[2] = true;
    over.puzzle.readTablet();
    const nine = [...over.puzzle.sumPlates.values()].filter((p) => p.value === 9);
    for (let i = 0; i < 6 && !over.puzzle.completed[1]; i++) over.step(nine[i % 3].at);
    assert.ok(over.player.hp < 99 || over.puzzle.completed[1]);
});

test("lights out: a step toggles the plate and both neighbours round the ring; flipping one costs 20", () => {
    const s = setup();
    const before = [...s.puzzle.lit];
    s.step(s.puzzle.ring[0]);
    assert.equal(s.puzzle.lit[7], !before[7]);
    assert.equal(s.puzzle.lit[0], !before[0]);
    assert.equal(s.puzzle.lit[1], !before[1]);
    assert.equal(s.puzzle.lit[2], before[2]);
    const lit = [...s.puzzle.lit];
    s.puzzle.flip(s.puzzle.ring[4]);
    s.run(3);
    assert.equal(s.puzzle.lit[4], lit[4]);
    s.run(1);
    assert.equal(s.puzzle.lit[4], !lit[4]);
    assert.equal(s.player.hp, 99 - 20);
});

test("lights out can always be solved by flipping the dark plates", () => {
    const s = setup();
    s.player.hp = 1000;
    s.puzzle.ring.forEach((t, i) => !s.puzzle.lit[i] && s.puzzle.flip(t));
    s.run(4);
    assert.ok(s.puzzle.completed[2]);
});

test("obelisks: hit in the hidden order; a wrong one resets them and drops rocks (5-tick cooldown)", () => {
    const s = setup(["pillar", "sum", "light", "memory"]);
    const order = s.puzzle.obeliskOrder;
    s.puzzle.hitObelisk(order[0]);
    s.puzzle.hitObelisk(order[1]);
    assert.equal(s.puzzle.obelisks.filter((o) => o.lit).length, 2);
    s.player.tile = plate(0, [3, 3]);
    s.fx.drain();
    s.puzzle.hitObelisk(order[3]);
    assert.equal(s.puzzle.obelisks.filter((o) => o.lit).length, 0);
    const rocks = s.fx.drain().filter((e) => e.kind === "spot");
    assert.ok(rocks.length >= 7 && rocks.length <= 8);
    s.run(5);
    assert.ok(s.player.hp < 99, "standing still under the rocks");
    for (const i of order) s.puzzle.hitObelisk(i);
    assert.ok(s.puzzle.completed[0]);
});

test("matching: solo starts with four pairs solved; matching the rest opens the exit", () => {
    const s = setup();
    assert.equal(s.puzzle.matched.filter(Boolean).length, 4);
    assert.ok(s.puzzle.closed(tile(55, 30)));
    for (let symbol = 1; symbol <= 9; symbol++) {
        if (s.puzzle.matched[symbol]) continue;
        s.puzzle.touch(0, s.puzzle.symbols[0].indexOf(symbol));
        s.puzzle.touch(1, s.puzzle.symbols[1].indexOf(symbol === 9 ? 2 : symbol + 1));
        s.run(1);
        assert.ok(!s.puzzle.matched[symbol], "a mismatch closes both");
        s.puzzle.touch(0, s.puzzle.symbols[0].indexOf(symbol));
        s.puzzle.touch(1, s.puzzle.symbols[1].indexOf(symbol));
        s.run(1);
        assert.ok(s.puzzle.matched[symbol]);
    }
    assert.ok(s.puzzle.complete);
    assert.ok(!s.puzzle.closed(tile(55, 30)));
    assert.equal(setup(LAYOUT, 4, 2).puzzle.matched.filter(Boolean).length, 0);
});

test("one scarab a side comes out 33 ticks in and is replaced every 10 ticks", () => {
    const s = setup();
    s.run(32);
    assert.equal(s.puzzle.scarabs.flat().length, 0);
    s.run(1);
    assert.equal(s.puzzle.scarabs.flat().length, 2);
    s.puzzle.scarabs[0][0].hp = 0;
    s.run(10);
    assert.equal(s.puzzle.scarabs[0].length, 1);
    assert.ok(s.puzzle.scarabs[0][0].alive);
});
