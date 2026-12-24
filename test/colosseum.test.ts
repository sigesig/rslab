import assert from "node:assert/strict";
import { test } from "node:test";
import {
    MODIFIERS,
    blasphemyDrain,
    decodeLevels,
    doomLimit,
    encodeLevels,
    frailtyHitpoints,
    modifierGlory,
    myopiaRange,
    offerFor,
    offerable,
    nextReentryTile,
    relentless,
    volatilitySide,
} from "../src/bosses/colosseum/modifiers.js";
import { JAVELIN_SHOT, shamanShot, shockwaveShot } from "../src/bosses/colosseum/shots.js";
import { ColosseumRun, WAVES, reinforcementsOf } from "../src/bosses/colosseum/run.js";

const seq = (...values: number[]) => {
    let i = 0;
    return () => values[i++ % values.length];
};

test("waves match the wiki's wave breakdown", () => {
    const named = (wave: number) => {
        const w = WAVES[wave];
        return [w.shaman && `${w.shaman} shaman`, w.javelin && `${w.javelin} javelin`, w.manticore && `${w.manticore} manticore`, w.shockwave && `${w.shockwave} shockwave`].filter(Boolean).join(", ");
    };
    assert.equal(named(1), "1 shaman");
    assert.equal(named(3), "1 shaman, 2 javelin");
    assert.equal(named(6), "1 shaman, 2 javelin, 1 manticore");
    assert.equal(named(7), "1 javelin, 1 manticore, 1 shockwave");
    assert.equal(named(11), "1 javelin, 2 manticore, 1 shockwave");
    assert.deepEqual(reinforcementsOf(2), ["jaguar"]);
    assert.deepEqual(reinforcementsOf(5), ["shaman", "jaguar"]);
    assert.deepEqual(reinforcementsOf(8), ["minotaur"]);
    assert.deepEqual(reinforcementsOf(11), ["minotaur", "shaman"]);
    assert.deepEqual(reinforcementsOf(12), []);
});

test("the first wave always offers Relentless, Blasphemy and Frailty", () => {
    assert.deepEqual(
        offerFor(1, {}, Math.random).map((o) => o.key),
        ["relentless", "blasphemy", "frailty"],
    );
});

test("Red Flag and Dynamic Duo only from wave 7; manticore/javelin/minotaur modifiers not for Sol", () => {
    const early = offerable(6, {}).map((o) => o.key);
    assert.ok(!early.includes("redFlag") && !early.includes("dynamicDuo"));
    const seven = offerable(7, {}).map((o) => o.key);
    assert.ok(seven.includes("redFlag") && seven.includes("dynamicDuo"));
    const sol = offerable(12, {}).map((o) => o.key);
    for (const key of ["redFlag", "dynamicDuo", "mantimayhem", "reentry", "myopia"] as const) assert.ok(!sol.includes(key), key);
    assert.ok(sol.includes("solarflare") && sol.includes("totemic"));
});

test("offers are three distinct modifiers, maxed ones left out, next level offered", () => {
    const levels = { bees: 3, doom: 1, quartet: 1 };
    for (let i = 0; i < 50; i++) {
        const offer = offerFor(5, levels, Math.random);
        assert.equal(offer.length, 3);
        assert.equal(new Set(offer.map((o) => o.key)).size, 3);
        assert.ok(!offer.some((o) => o.key === "bees" || o.key === "quartet"));
        const doom = offer.find((o) => o.key === "doom");
        if (doom) assert.equal(doom.level, 2);
    }
});

test("modifier numbers from the wiki table", () => {
    assert.deepEqual([0, 1, 2, 3].map(doomLimit), [Infinity, 15, 10, 5]);
    assert.equal(blasphemyDrain(1, 50), 10);
    assert.equal(blasphemyDrain(3, 50), 30);
    assert.equal(blasphemyDrain(3, 14), 6);
    assert.deepEqual([0, 1, 2, 3].map((l) => frailtyHitpoints(99, l)), [99, 90, 80, 60]);
    assert.deepEqual([0, 1, 2, 3].map((l) => myopiaRange(10, l)), [10, 8, 6, 4]);
    assert.equal(myopiaRange(5, 3), 1);
    assert.deepEqual(relentless(2), { defenceIgnored: 0.66, maxHitBonus: 3, alwaysHits: false });
    assert.equal(relentless(3).alwaysHits, true);
    assert.equal(volatilitySide(3, 1), 5);
    assert.equal(volatilitySide(3, 2), 7);
    assert.equal(volatilitySide(1, 3), 5);
    assert.equal(modifierGlory({ solarflare: 3, quartet: 1 }), 850);
    assert.equal(MODIFIERS.bees.glory[2], 450);
});

test("Reentry sand spreads south-west, then west of that, falling back beside the last pool", () => {
    const target = { x: 20, y: 20 };
    const open = () => false;
    const second = nextReentryTile(2, target, open, () => 0);
    assert.deepEqual(second, { x: 19, y: 21 });
    assert.deepEqual(nextReentryTile(3, second!, open, () => 0), { x: 18, y: 21 });
    const pillar = (x: number, y: number) => x === 19 && y === 21;
    const other = nextReentryTile(2, target, pillar, () => 0.99)!;
    assert.ok(Math.max(Math.abs(other.x - 20), Math.abs(other.y - 20)) === 1 && !pillar(other.x, other.y));
    assert.equal(nextReentryTile(2, target, () => true, () => 0), null);
});

test("hit delays by distance match the recordings", () => {
    assert.deepEqual([1, 8, 9, 10].map((d) => shamanShot(d).hitTicks), [3, 3, 4, 4]);
    assert.deepEqual([2, 5, 6, 9, 10, 12, 13, 15].map((d) => shockwaveShot(d).hitTicks), [3, 3, 4, 4, 5, 5, 6, 6]);
    assert.equal(JAVELIN_SHOT.hitTicks, 3);
    assert.equal(shamanShot(10).end, 107);
});

test("share-link tags round trip and drop junk", () => {
    const levels = { bees: 2, doom: 1, redFlag: 1 };
    assert.equal(encodeLevels(levels), "bees2.doom1.redFlag1");
    assert.deepEqual(decodeLevels("bees2.doom1.redFlag1"), levels);
    assert.deepEqual(decodeLevels("redFlag3.nope2.doom9"), { redFlag: 1 });
});

test("a run picks, clears and ends after Sol; Doom resets as the next wave starts", () => {
    const run = new ColosseumRun(1, {}, seq(0.1, 0.5, 0.9));
    assert.equal(run.phase, "choosing");
    run.pick(2);
    assert.equal(run.levels.frailty, 1);
    run.start();
    run.tick();
    run.cleared();
    assert.equal(run.wave, 2);
    assert.equal(run.phase, "choosing");
    assert.deepEqual(run.splits, [1]);
    const doomRun = new ColosseumRun(5, { doom: 3 }, Math.random);
    doomRun.pick(0);
    doomRun.start();
    for (let i = 0; i < 4; i++) assert.equal(doomRun.hurt(10, 1).doomed, false);
    assert.equal(doomRun.hurt(0, 1).doomed, false);
    assert.equal(doomRun.hurt(10, 1).doomed, true);
    doomRun.cleared();
    doomRun.pick(0);
    doomRun.start();
    assert.equal(doomRun.doom, 0);
    const sol = new ColosseumRun(12, { doom: 1 }, Math.random);
    assert.equal(sol.phase, "countdown");
    assert.deepEqual(sol.offer, []);
    assert.equal(sol.pick(0), null);
    assert.deepEqual(sol.levels, { doom: 1 });
    sol.start();
    sol.cleared();
    assert.equal(sol.phase, "won");
});
