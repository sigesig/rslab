import { test } from "node:test";
import assert from "node:assert/strict";
import { autocastSurge, elementalAttackRoll, elementalMaxHit, surgeMaxHit, weaknessOf } from "../src/core/weakness.js";

test("weaknesses come from the wiki by in-game name", () => {
    assert.deepEqual(weaknessOf("Dharok the Wretched"), { element: "air", severity: 50 });
    assert.deepEqual(weaknessOf("vorkath"), { element: "fire", severity: 40 });
    assert.deepEqual(weaknessOf("Great Olm"), { element: "earth", severity: 50 });
    assert.deepEqual(weaknessOf("Skeleton"), { element: "earth", severity: 35 });
    assert.equal(weaknessOf("Corrupted Hunllef"), undefined);
});

test("every Surge hits as hard as the strongest one the Magic level allows (wiki)", () => {
    assert.equal(surgeMaxHit(99), 24);
    assert.equal(surgeMaxHit(94), 23);
    assert.equal(surgeMaxHit(85), 22);
    assert.equal(surgeMaxHit(81), 21);
});

test("autocast picks the Surge of the target's weakness, else Fire Surge", () => {
    assert.equal(autocastSurge({ element: "air", severity: 50 }).name, "Wind Surge");
    assert.equal(autocastSurge({ element: "earth", severity: 10 }).name, "Earth Surge");
    assert.equal(autocastSurge(undefined).name, "Fire Surge");
});

test("the weakness adds a share of the base roll and of the spell's base max (wiki calculator: Wind Surge on Dharok)", () => {
    const dharok = weaknessOf("Dharok the Wretched");
    assert.equal(elementalAttackRoll(13176, 13176, dharok, "air"), 19764);
    assert.equal(elementalMaxHit(24, 24, dharok, "air"), 36);
    assert.equal(elementalAttackRoll(13176, 13176, dharok, "fire"), 13176);
    assert.equal(elementalMaxHit(24, 24, dharok, "fire"), 24);
});
