import assert from "node:assert/strict";
import { test } from "node:test";
import { Rng } from "../src/core/rng.js";
import { COMBAT_CYCLE, LARGE_FLOOR_ROOMS, PUZZLES, REGULAR_FLOOR_ROOMS, planRaid, playable } from "../src/cox/raid.js";

const REGULAR = Array.from({ length: 2000 }, (_, seed) => planRaid(new Rng(seed)));
const LARGE = Array.from({ length: 500 }, (_, seed) => planRaid(new Rng(seed), true));
const PLANS = [...REGULAR, ...LARGE];
const isPuzzle = (room: string) => (PUZZLES as readonly string[]).includes(room);
const isCombat = (room: string) => (COMBAT_CYCLE as readonly string[]).includes(room);

test("regular raids have five rooms a floor and large raids six, then Olm", () => {
    for (const [plans, size] of [[REGULAR, REGULAR_FLOOR_ROOMS], [LARGE, LARGE_FLOOR_ROOMS]] as const) {
        for (const plan of plans) {
            assert.equal(plan.length, 3);
            assert.deepEqual(plan[2], ["olm"]);
            assert.equal(plan[0].length, size);
            assert.equal(plan[1].length, size);
        }
    }
});

test("every floor has one resource room and a scavenger room", () => {
    for (const plan of PLANS) {
        for (const floor of plan.slice(0, 2)) {
            assert.equal(floor.filter((r) => r === "resources").length, 1);
            assert.ok(floor.includes("scavengers"), `${floor}`);
        }
    }
});

test("every raid has a distinct puzzle or more, after a scavenger room", () => {
    for (const plan of PLANS) {
        const rooms = plan.flat();
        const puzzles = rooms.filter(isPuzzle);
        assert.ok(puzzles.length >= 1 && puzzles.length <= 3, `${rooms}`);
        assert.equal(new Set(puzzles).size, puzzles.length);
        assert.ok(rooms.indexOf("scavengers") < rooms.findIndex(isPuzzle), `${rooms}`);
    }
});

test("large raids hold five combat rooms, three puzzles and one scavenger room a floor", () => {
    for (const plan of LARGE) {
        const rooms = plan.flat();
        assert.equal(rooms.filter(isCombat).length, 5, `${rooms}`);
        assert.equal(rooms.filter(isPuzzle).length, 3, `${rooms}`);
        for (const floor of plan.slice(0, 2)) assert.equal(floor.filter((r) => r === "scavengers").length, 1, `${floor}`);
    }
});

test("regular raids are medium or small about as often", () => {
    const mixes = REGULAR.map((plan) => `${plan.flat().filter(isCombat).length}c${plan.flat().filter(isPuzzle).length}p`);
    assert.deepEqual([...new Set(mixes)].sort(), ["3c2p", "4c1p", "4c2p"]);
    const medium = mixes.filter((mix) => mix === "4c2p").length;
    assert.ok(medium >= 900 && medium <= 1100, `medium raids: ${medium} of ${mixes.length}`);
});

test("regular floors hold two or three combat or puzzle rooms and large floors four", () => {
    for (const [plans, min, max] of [[REGULAR, 2, 3], [LARGE, 4, 4]] as const) {
        for (const plan of plans) {
            for (const floor of plan.slice(0, 2)) {
                const count = floor.filter((r) => isPuzzle(r) || isCombat(r)).length;
                assert.ok(count >= min && count <= max, `${floor}`);
            }
        }
    }
});

test("combat rooms follow the cycle order", () => {
    for (const plan of PLANS) {
        const combat = playable(plan).filter(isCombat);
        assert.ok(combat.length >= 3 && combat.length <= 5, `${combat}`);
        const at = combat.map((r) => COMBAT_CYCLE.indexOf(r as never));
        const step = (at[1] - at[0] + 8) % 8;
        assert.ok(step === 1 || step === 7, `${combat}`);
        for (let i = 1; i < at.length; i++) assert.equal((at[i] - at[i - 1] + 8) % 8, step);
    }
});

test("the same seed plans the same raid", () => {
    assert.deepEqual(planRaid(new Rng(42)), planRaid(new Rng(42)));
});
