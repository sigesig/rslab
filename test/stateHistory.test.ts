import { test } from "node:test";
import assert from "node:assert/strict";
import { StateHistory, lastAtOrBefore } from "../src/core/stateHistory.js";

class Mob {
    hp = 50;
    location = { x: 1, y: 2 };
    constructor(readonly name: string) {}
}

function world() {
    const boss = new Mob("boss");
    const region = {
        mobs: [boss] as Mob[],
        projectiles: [] as { damage: number }[],
        flags: new Uint8Array(4),
        seen: new Set<string>(),
        timers: new Map<string, number>(),
        render: Object.freeze({ mesh: "kept" }),
    };
    return { region, boss };
}

test("a restore puts each object back the way it was, in the same object", () => {
    const { region, boss } = world();
    const history = new StateHistory(() => [region]);
    history.capture(0);
    boss.hp = 30;
    boss.location.x = 5;
    region.flags[2] = 7;
    region.seen.add("acid");
    region.timers.set("special", 4);
    const add = new Mob("add");
    region.mobs.push(add);
    history.capture(1);
    boss.hp = 0;
    region.mobs.length = 0;
    region.projectiles.push({ damage: 9 });
    history.capture(2);

    assert.ok(history.restore(1));
    assert.equal(region.mobs[0], boss, "the same boss object, not a copy");
    assert.equal(region.mobs[1], add);
    assert.equal(boss.hp, 30);
    assert.equal(boss.location.x, 5);
    assert.deepEqual([...region.flags], [0, 0, 7, 0]);
    assert.deepEqual([...region.seen], ["acid"]);
    assert.equal(region.timers.get("special"), 4);
    assert.equal(region.projectiles.length, 0);

    assert.ok(history.restore(0));
    assert.equal(boss.hp, 50);
    assert.equal(boss.location.x, 1);
    assert.deepEqual(region.mobs, [boss]);
    assert.deepEqual([...region.flags], [0, 0, 0, 0]);
    assert.equal(region.seen.size, 0);
    assert.equal(region.timers.size, 0);
});

test("properties added after the tick are removed, removed ones come back", () => {
    const boss = new Mob("boss") as Mob & { enraged?: boolean; target?: unknown };
    boss.target = "player";
    const history = new StateHistory(() => [boss]);
    history.capture(0);
    boss.enraged = true;
    delete boss.target;
    history.capture(1);
    history.restore(0);
    assert.equal("enraged" in boss, false);
    assert.equal(boss.target, "player");
});

test("only changes are stored, and frozen or opaque values are never walked", () => {
    const { region, boss } = world();
    const skip = { big: new Array(10_000).fill(0) };
    const history = new StateHistory(() => [region, skip], [], (value) => value === skip);
    history.capture(0);
    const after = history.size;
    for (let tick = 1; tick <= 20; tick++) history.capture(tick);
    assert.equal(history.size, after, "nothing changed, nothing stored");
    boss.hp = 1;
    history.capture(21);
    assert.ok(history.size > after && history.size < after + 20);
    assert.equal(history.objects, 8, "region, mobs, boss, location, projectiles, flags, seen, timers + nothing frozen");
});

test("slots put values outside the graph back, and ticks outside the history are refused", () => {
    const statics = { pending: [] as string[], countdown: 5 };
    const history = new StateHistory(
        () => [],
        [
            { get: () => statics.pending, set: (v) => (statics.pending = v as string[]) },
            { get: () => statics.countdown, set: (v) => (statics.countdown = v as number) },
        ],
    );
    const first = statics.pending;
    first.push("hit");
    history.capture(3);
    statics.pending = ["other"];
    statics.countdown = 0;
    history.capture(4);
    assert.equal(history.restore(2), false);
    assert.equal(history.restore(5), false);
    assert.ok(history.restore(3));
    assert.equal(statics.pending, first);
    assert.deepEqual(first, ["hit"]);
    assert.equal(statics.countdown, 5);
});

test("captures stop once the history is over its budget", () => {
    const list = [1, 2, 3];
    const history = new StateHistory(() => [list], [], undefined, 10);
    history.capture(0);
    list.push(4, 5, 6, 7, 8, 9, 10);
    history.capture(1);
    assert.ok(history.full);
    history.capture(2);
    assert.equal(history.lastTick, 1);
});

test("lastAtOrBefore finds the record in force at a tick", () => {
    assert.equal(lastAtOrBefore([], 3), -1);
    assert.equal(lastAtOrBefore([2, 5, 9], 1), -1);
    assert.equal(lastAtOrBefore([2, 5, 9], 2), 0);
    assert.equal(lastAtOrBefore([2, 5, 9], 8), 1);
    assert.equal(lastAtOrBefore([2, 5, 9], 100), 2);
});

test("live keys are never recorded or put back", () => {
    const model = { faces: [[1, 2, 3]] };
    const unit = { hp: 5, cachedModel: model };
    const history = new StateHistory(() => [unit], [], undefined, undefined, new Set(["cachedModel"]));
    history.capture(0);
    assert.equal(history.objects, 1);
    model.faces.push([4, 5, 6]);
    unit.cachedModel = { faces: [] };
    history.capture(1);
    const now = unit.cachedModel;
    unit.hp = 1;
    history.restore(0);
    assert.equal(unit.hp, 5);
    assert.equal(unit.cachedModel, now, "render data stays as it is");
    assert.equal(model.faces.length, 2);
});

test("a generator that went on past the tick ends there; one that didn't carries on", () => {
    function* volley() {
        yield 1;
        yield 2;
        yield 3;
    }
    const boss = { script: volley() as Generator<number> | null, other: volley() as Generator<number> };
    boss.script!.next();
    boss.other.next();
    const history = new StateHistory(() => [boss]);
    history.capture(0);
    boss.script!.next();
    history.capture(1);
    history.restore(0);
    assert.deepEqual(boss.script!.next(), { done: true, value: undefined }, "stepped on after tick 0: ended");
    assert.deepEqual(boss.other.next(), { done: false, value: 2 }, "untouched since: exact");
});
