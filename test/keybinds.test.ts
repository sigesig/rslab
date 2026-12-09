import { test } from "node:test";
import assert from "node:assert/strict";
import { bind, NUMBER_KEYS, OSRS_KEYS, parseKeys, tabFor, TABS } from "../src/core/keybinds.js";

const keysInUse = (map: Record<string, string | null>) => Object.values(map).filter((key): key is string => key !== null);

test("a key taken from another tab leaves that tab without one", () => {
    const map = bind(OSRS_KEYS, "prayer", "F1");
    assert.equal(map.prayer, "F1");
    assert.equal(map.combat, null);
    assert.equal(tabFor(map, "F1"), "prayer");
    assert.equal(tabFor(map, "F5"), null);
});

test("clearing a tab frees its key and touches nothing else", () => {
    const map = bind(OSRS_KEYS, "inventory", null);
    assert.equal(map.inventory, null);
    assert.equal(tabFor(map, "Escape"), null);
    for (const tab of TABS) if (tab !== "inventory") assert.equal(map[tab], OSRS_KEYS[tab]);
});

test("both presets give every tab its own key", () => {
    for (const preset of [OSRS_KEYS, NUMBER_KEYS]) {
        const keys = keysInUse(preset);
        assert.equal(keys.length, TABS.length);
        assert.equal(new Set(keys).size, keys.length);
    }
});

test("saved keys are read leniently and never put one key on two tabs", () => {
    assert.deepEqual(parseKeys(null), OSRS_KEYS);
    assert.deepEqual(parseKeys("not json"), OSRS_KEYS);
    assert.deepEqual(parseKeys(JSON.stringify(NUMBER_KEYS)), NUMBER_KEYS);
    const map = parseKeys(JSON.stringify({ combat: "3", inventory: "3", music: "F12", prayer: 5 }));
    assert.equal(map.inventory, "3");
    assert.equal(map.combat, null);
    assert.equal(map.prayer, null);
    assert.equal(map.skills, OSRS_KEYS.skills);
    const keys = keysInUse(map);
    assert.equal(new Set(keys).size, keys.length);
});
