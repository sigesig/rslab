import assert from "node:assert/strict";
import { test } from "node:test";
import { Rng } from "../src/core/rng.js";
import { COMBAT_CYCLE, PUZZLES, floorLength, planRaid, playable } from "../src/cox/raid.js";

test("floors are 5 to 7 rooms long", () => {
    const rng = new Rng(1);
    const lengths = new Set(Array.from({ length: 500 }, () => floorLength(rng)));
    assert.deepEqual([...lengths].sort(), [5, 6, 7]);
});

test("raids hold one resource room a floor, combat rooms in cycle order and distinct puzzles, then Olm", () => {
    for (let seed = 1; seed <= 400; seed++) {
        const plan = planRaid(new Rng(seed));
        assert.equal(plan.length, 3);
        assert.deepEqual(plan[2], ["olm"]);
        for (const floor of plan.slice(0, 2)) assert.equal(floor.filter((r) => r === "resources").length, 1);
        const rooms = playable(plan);
        assert.equal(rooms[rooms.length - 1], "olm");
        const combat = rooms.filter((r) => (COMBAT_CYCLE as readonly string[]).includes(r));
        const puzzles = rooms.filter((r) => (PUZZLES as readonly string[]).includes(r));
        assert.ok(combat.length >= 2 && combat.length <= 5, `${seed}: ${rooms}`);
        assert.ok(puzzles.length <= 3 && combat.length + puzzles.length >= 4, `${seed}: ${rooms}`);
        assert.equal(new Set(puzzles).size, puzzles.length);
        const at = combat.map((r) => COMBAT_CYCLE.indexOf(r as never));
        const step = (at[1] - at[0] + 8) % 8;
        assert.ok(step === 1 || step === 7, `${seed}: ${combat}`);
        for (let i = 1; i < at.length; i++) assert.equal((at[i] - at[i - 1] + 8) % 8, step);
    }
});

test("the same seed plans the same raid", () => {
    assert.deepEqual(planRaid(new Rng(42)), planRaid(new Rng(42)));
});
