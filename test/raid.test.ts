import assert from "node:assert/strict";
import { test } from "node:test";
import { Rng } from "../src/core/rng.js";
import { COMBAT_CYCLE, LARGE_FLOOR_ROOMS, PUZZLES, SMALL_FLOOR_ROOMS, planRaid, playable } from "../src/cox/raid.js";

const PLANS = Array.from({ length: 2000 }, (_, seed) => planRaid(new Rng(seed)));
const isPuzzle = (room: string) => (PUZZLES as readonly string[]).includes(room);
const isCombat = (room: string) => (COMBAT_CYCLE as readonly string[]).includes(room);

test("small raids have five rooms a floor and large raids six, then Olm", () => {
    for (const plan of PLANS) {
        assert.equal(plan.length, 3);
        assert.deepEqual(plan[2], ["olm"]);
        assert.equal(plan[0].length, plan[1].length);
        assert.ok(plan[0].length === SMALL_FLOOR_ROOMS || plan[0].length === LARGE_FLOOR_ROOMS);
    }
    assert.ok(PLANS.some((plan) => plan[0].length === LARGE_FLOOR_ROOMS));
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
    const two = PLANS.filter((plan) => plan.flat().filter(isPuzzle).length === 2).length;
    assert.ok(two > PLANS.length / 2, `most raids have two puzzles: ${two}`);
});

test("small floors hold up to three combat or puzzle rooms and large floors at least three", () => {
    for (const plan of PLANS) {
        for (const floor of plan.slice(0, 2)) {
            const count = floor.filter((r) => isPuzzle(r) || isCombat(r)).length;
            if (floor.length === SMALL_FLOOR_ROOMS) assert.ok(count >= 2 && count <= 3, `${floor}`);
            else assert.ok(count >= 3 && count <= 4, `${floor}`);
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
