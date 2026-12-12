import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesWords, searchWords } from "../src/core/settingsSearch.js";

test("every word has to be somewhere in the text, in any order and case", () => {
    assert.ok(matchesWords("Tick counter", searchWords("tick")));
    assert.ok(matchesWords("Tick counter", searchWords("COUNT tick")));
    assert.ok(!matchesWords("Tick counter", searchWords("tick prayer")));
});

test("punctuation never decides a match", () => {
    assert.ok(matchesWords("Game F-keys", searchWords("f keys")));
    assert.ok(matchesWords("Game F keys", searchWords("f-keys")));
    assert.ok(matchesWords("Kree'arra", searchWords("kree arra")));
});

test("an empty or blank query matches nothing", () => {
    assert.deepEqual(searchWords("  - "), []);
    assert.ok(!matchesWords("Tick counter", searchWords("")));
});
