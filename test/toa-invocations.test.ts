import { test } from "node:test";
import { toaSettings } from "../src/toa/sdk/ToaSettings.js";
import assert from "node:assert/strict";
import {
    CATEGORY_NAMES,
    INVOCATIONS,
    INVOCATION_EFFECTS,
    Invocations,
    PRESETS,
    deadlyPrayersDrain,
    invocationParam,
    overlyDrainingCost,
    raidMode,
} from "../src/toa/invocations.js";
import { ToaScaling } from "../src/toa/scaling.js";

test("every invocation has a wiki effect line and a category title", () => {
    for (const i of INVOCATIONS) {
        assert.ok(INVOCATION_EFFECTS[i.key], i.key);
        assert.ok(CATEGORY_NAMES[i.category], i.category);
    }
});

test("all invocations together make raid level 600, the wiki's cap", () => {
    const all = new Invocations();
    for (const i of INVOCATIONS) if (!["attempts", "timeLimit", "helpfulSpirit", "pathLevel"].includes(i.category)) all.toggle(i.key);
    for (const top of ["hardcore_run", "sprint_for_it", "no_help_needed", "pathmaster"]) all.toggle(top);
    assert.equal(all.raidLevel, 600);
});

test("presets add up to their names and survive the lobby rules", () => {
    const levels = PRESETS.map((p) => new Invocations(p.keys).raidLevel);
    assert.deepEqual(levels, [0, 150, 300, 500]);
    for (const p of PRESETS) assert.equal(new Invocations(p.keys).keys.length, p.keys.length, p.name);
    assert.deepEqual(PRESETS.map((p) => raidMode(new Invocations(p.keys).raidLevel)), ["Entry", "Normal", "Expert", "Expert"]);
});

test("links: unknown keys are skipped and prerequisites apply in any order", () => {
    const inv = new Invocations(["insanity", "bogus", "overclocked_2", "overclocked"]);
    assert.deepEqual(inv.keys, ["overclocked", "overclocked_2", "insanity"]);
    assert.equal(invocationParam(["insanity", "overclocked", "overclocked_2", "nope"]), "overclocked,overclocked_2,insanity");
});

test("links: a hand-made inv=/path= can't break the lobby rules or the path cap", () => {
    const { invocations, scaling } = toaSettings("?inv=__proto__,<img>,try_again,hardcore_run,arterial_spray,pathseeker,pathmaster&path=99");
    assert.deepEqual(invocations.keys, ["hardcore_run", "pathmaster"]);
    assert.equal(scaling.pathLevel, 6);
    assert.equal(toaSettings("?path=-3&inv=").scaling.pathLevel, 0);
    assert.equal(toaSettings("?path=abc").scaling.pathLevel, 0);
});

test("attempts and time limits follow ToaRaid and the wiki", () => {
    assert.equal(new Invocations().attempts, null);
    assert.deepEqual(["try_again", "persistence", "softcore_run", "hardcore_run"].map((k) => new Invocations([k]).attempts), [10, 5, 3, 1]);
    assert.equal(new Invocations().timeLimitMinutes, null);
    assert.deepEqual(["walk_for_it", "jog_for_it", "run_for_it", "sprint_for_it"].map((k) => new Invocations([k]).timeLimitMinutes), [40, 35, 30, 25]);
    assert.deepEqual(["walk_for_it", "jog_for_it", "run_for_it", "sprint_for_it"].map((k) => new Invocations([k]).timeLimitPenalty), [20, 30, 40, 50]);
});

test("Quiet Prayers lets 10% of a prayed hit through, on top of any penetration", () => {
    const quiet = new ToaScaling(0, 0, 1, 0.1);
    assert.equal(quiet.prayed(40), 4);
    assert.equal(quiet.prayed(9), 0);
    assert.equal(quiet.prayed(30, 1 / 3), 13);
    assert.equal(new ToaScaling(0).prayed(30, 1 / 3), 10);
    assert.equal(quiet.prayed(50, 0.95), 50);
    assert.equal(quiet.withPath(3).prayerLeak, 0.1);
});

test("Deadly Prayers drains a fifth of each hit; Overly Draining makes specials cost the bar", () => {
    assert.deepEqual([4, 5, 23, 0].map(deadlyPrayersDrain), [0, 1, 4, 0]);
    assert.equal(overlyDrainingCost(1), 100);
    assert.equal(overlyDrainingCost(2), 50);
});
