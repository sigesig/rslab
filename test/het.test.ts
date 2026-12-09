import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, tile } from "../src/core/tile.js";
import { COLLISION } from "../src/generated/collision.js";
import {
    BEAM_START,
    HetPuzzle,
    LAYOUTS,
    MIRROR_SPAWNS,
    MirrorHands,
    PLAYER_START,
    SEAL_HP,
    SEAL,
    reflect,
    sealDamageMin,
    traceBeam,
} from "../src/toa/rooms/het.js";
import { ToaScaling } from "../src/toa/scaling.js";

const room = COLLISION.het;
const blocked = (t: Tile) => {
    const row = room.move[t.z - room.y];
    const digit = row?.[t.x - room.x];
    return digit === undefined || (parseInt(digit, 32) & 1) !== 0;
};

class Hands implements MirrorHands {
    held = 0;
    constructor(private readonly space = 28) {}
    count = () => this.held;
    add = () => (this.held < this.space ? (this.held++, true) : false);
    take = () => (this.held > 0 ? (this.held--, true) : false);
    clear = () => {
        this.held = 0;
    };
}

function setup(seed = 5, space = 28) {
    const fx = new Fx(new Rng(seed));
    const player = new SimPlayer("p", PLAYER_START);
    const hands = new Hands(space);
    const puzzle = new HetPuzzle(fx, new ToaScaling(0), blocked, player, hands);
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            puzzle.tick();
        }
    };
    return { fx, player, hands, puzzle, run };
}

/** Every loose mirror on the board, as the room drafts them. */
const total = (s: ReturnType<typeof setup>) => s.hands.held + [...s.puzzle.mirrors.values()].filter((m) => m.mirror.loose).length;

test("a mirror turns the beam a quarter, and the angle's parity picks which way", () => {
    assert.equal(reflect("W", 0), "N");
    assert.equal(reflect("W", 1), "S");
    assert.equal(reflect("N", 0), "W");
    assert.equal(reflect("E", 1), "N");
    assert.equal(reflect("E", 2), reflect("E", 0));
    const open = traceBeam(() => ({ kind: "open" }), tile(0, 0), "W");
    assert.equal(open.reachedTarget, false);
    const bent = traceBeam(
        (t) => (t.x === -3 && t.z === 0 ? { kind: "mirror", rotation: 0 } : t.x === -3 && t.z === 4 ? { kind: "target" } : t.x < -3 ? { kind: "wall" } : { kind: "open" }),
        tile(0, 0),
        "W",
    );
    assert.equal(bent.reachedTarget, true);
    assert.deepEqual(bent.tiles.map((t) => t.gfx), ["horizontal", "horizontal", "horizontal", "ne", "vertical", "vertical", "vertical"]);
});

/** Places up to three carried mirrors on the beam's path, depth first, until the beam strikes the statue. */
function solve(puzzle: HetPuzzle, depth: number): boolean {
    if (puzzle.beam().reachedTarget) return true;
    if (depth === 0) return false;
    const path = puzzle.beam().tiles.map((t) => t.at);
    for (const at of path) {
        if (!puzzle.canHold(at)) continue;
        for (const rotation of [0, 1]) {
            puzzle.mirrors.set(`${at.x},${at.z}`, { at, mirror: { rotation, loose: true, dirty: false } });
            if (solve(puzzle, depth - 1)) return true;
            puzzle.mirrors.delete(`${at.x},${at.z}`);
        }
    }
    return false;
}

test("every draft can be solved with the three loose mirrors once its weak walls are broken", () => {
    for (let index = 0; index < LAYOUTS.length; index++) {
        const s = setup();
        s.puzzle.start();
        s.puzzle.draft(index);
        for (const spawn of MIRROR_SPAWNS) s.puzzle.mirrors.delete(`${spawn.at.x},${spawn.at.z}`);
        for (const { at } of [...s.puzzle.barriers.values()]) s.puzzle.breakBarrier(at);
        assert.ok(!s.puzzle.beam().reachedTarget, `layout ${index} is solved before any mirror`);
        assert.ok(solve(s.puzzle, 3), `layout ${index} has no solution`);
    }
});

test("picking up and placing mirrors never makes or loses one", () => {
    const s = setup();
    s.puzzle.start();
    assert.equal(total(s), 3);
    const [first, second] = MIRROR_SPAWNS;
    assert.ok(s.puzzle.pickUp(first.at));
    assert.ok(!s.puzzle.pickUp(first.at), "the same mirror twice");
    assert.ok(s.puzzle.pickUp(second.at));
    assert.equal(s.hands.held, 2);
    assert.equal(total(s), 3);
    s.player.tile = tile(36, 38);
    assert.ok(s.puzzle.place(s.player.tile));
    assert.ok(!s.puzzle.place(s.player.tile), "a tile already holding one");
    assert.equal(s.hands.held, 1);
    assert.ok(!s.puzzle.place(SEAL), "inside the seal");
    assert.equal(total(s), 3);
    s.hands.clear();
    assert.ok(!s.puzzle.place(tile(36, 40)), "with empty hands");
    assert.equal(total(s) + 1, 3);
    const full = setup(5, 0);
    full.puzzle.start();
    assert.ok(!full.puzzle.pickUp(first.at), "no inventory space");
    assert.equal(total(full), 3);
});

test("a push slides a loose mirror one tile straight away from the pusher; fixed ones stay", () => {
    const s = setup();
    s.puzzle.start();
    const at = MIRROR_SPAWNS[0].at;
    assert.ok(s.puzzle.push(at, tile(at.x + 1, at.z)));
    assert.ok(s.puzzle.mirrors.has(`${at.x - 1},${at.z}`));
    const fixed = [...s.puzzle.mirrors.values()].find((m) => !m.mirror.loose)!;
    assert.ok(!s.puzzle.push(fixed.at, tile(fixed.at.x + 1, fixed.at.z)));
    assert.ok(!s.puzzle.pickUp(fixed.at));
});

test("seal damage follows Mining level and pickaxe", () => {
    assert.equal(sealDamageMin(99, "dragon"), 19);
    assert.equal(sealDamageMin(85, "rune"), 15);
    assert.equal(sealDamageMin(70, "low"), 5);
    assert.equal(SEAL_HP[0], 119);
});

test("the beam fires ten ticks in and every nine after; striking the statue weakens the seal for 15 ticks (wiki)", () => {
    const s = setup();
    s.puzzle.start();
    s.fx.drain();
    s.run(9);
    assert.equal(s.puzzle.lastBeam, null);
    s.run(1);
    assert.ok(s.puzzle.lastBeam);
    assert.equal(s.puzzle.mine(99, "dragon"), 0, "protected");
    for (const spawn of MIRROR_SPAWNS) s.puzzle.mirrors.delete(`${spawn.at.x},${spawn.at.z}`);
    for (const { at } of [...s.puzzle.barriers.values()]) s.puzzle.breakBarrier(at);
    assert.ok(solve(s.puzzle, 3));
    s.run(9);
    assert.ok((s.puzzle.lastBeam as { reachedTarget: boolean } | null)?.reachedTarget);
    assert.ok(!s.puzzle.weakened);
    s.run(1);
    assert.ok(s.puzzle.weakened);
    assert.equal(s.puzzle.mirrors.size, 0);
    assert.equal(s.puzzle.barriers.size, 0);
    const hit = s.puzzle.mine(99, "dragon");
    assert.ok(hit >= 19 && hit <= 21);
    s.run(14);
    assert.ok(s.puzzle.weakened);
    s.run(1);
    assert.ok(!s.puzzle.weakened);
    assert.ok(s.puzzle.barriers.size > 0, "a new draft rises");
});

test("mining the seal to nothing completes the room", () => {
    const s = setup();
    s.puzzle.start();
    s.puzzle.weakened = true;
    (s.puzzle as unknown as { weakenEnd: number }).weakenEnd = 1000;
    let swings = 0;
    while (!s.puzzle.complete && swings < 20) {
        s.puzzle.mine(99, "dragon");
        swings++;
    }
    assert.ok(s.puzzle.complete);
    assert.equal(swings, 6);
    assert.equal(s.puzzle.seal.hp, 0);
});

test("orb waves start at tick 11, cross the room and hurt the player they reach", () => {
    const s = setup(9);
    s.puzzle.start();
    s.run(11);
    assert.equal(s.puzzle.orbs.length, 2);
    assert.ok(s.puzzle.orbs.every((o) => o.dir === "E"));
    const orb = s.puzzle.orbs[0];
    s.player.tile = tile(orb.npc.tile.x + 1, orb.npc.tile.z);
    const before = s.player.hp;
    s.fx.drain();
    s.run(1);
    s.run(1);
    assert.ok(s.player.hp < before || !s.puzzle.orbs.includes(orb));
    assert.ok(BEAM_START.x > 0);
});
