import { test } from "node:test";
import assert from "node:assert/strict";
import { findCustomMenuSwapIndex, menuEntryParts, parseCustomMenuSwaps } from "../src/core/menuSwaps.js";
import { PLUGIN_DEFAULTS, VANILLA_DRAG_DELAY, attackTimerLabel, dragDelay, npcNameMatcher, parsePlugins, serializePlugins, toggleNpcTag } from "../src/core/plugins.js";

const menu = (...lines: [string, string][]) => lines.map(([option, target]) => ({ option, target }));

test("menu lines split into option and target without the level", () => {
    assert.deepEqual(menuEntryParts([{ text: "Attack " }, { text: "Vorkath" }, { text: " (level-732)" }]), { option: "Attack", target: "Vorkath" });
    assert.deepEqual(menuEntryParts([{ text: "Walk Here" }]), { option: "Walk Here", target: "" });
    assert.deepEqual(menuEntryParts([{ text: "Take " }, { text: "Dragon bones" }]), { option: "Take", target: "Dragon bones" });
});

test("a swap rule promotes the matching entry; wildcards, top-entry conditions and later rules win", () => {
    const entries = menu(["Attack", "Zombified Spawn"], ["Attack", "Vorkath"], ["Walk Here", ""]);
    assert.equal(findCustomMenuSwapIndex(entries, parseCustomMenuSwaps("attack,vorkath")), 1);
    assert.equal(findCustomMenuSwapIndex(entries, parseCustomMenuSwaps("walk here,,attack,*spawn*")), 2);
    assert.equal(findCustomMenuSwapIndex(entries, parseCustomMenuSwaps("walk here,,attack,vorkath")), -1);
    assert.equal(findCustomMenuSwapIndex(entries, parseCustomMenuSwaps("attack,vork*\nwalk here,")), 2);
    assert.equal(findCustomMenuSwapIndex(entries, parseCustomMenuSwaps("ATTACK,*SPAWN")), 0);
    assert.equal(findCustomMenuSwapIndex(entries, parseCustomMenuSwaps("\n\n")), -1);
    assert.equal(findCustomMenuSwapIndex([], parseCustomMenuSwaps("attack,*")), -1);
});

test("a swap target with regex characters matches literally", () => {
    const entries = menu(["Attack", "Tekton"], ["Take", "Overload (+)(4)"]);
    assert.equal(findCustomMenuSwapIndex(entries, parseCustomMenuSwaps("take,overload (+)*")), 1);
    assert.equal(findCustomMenuSwapIndex(entries, parseCustomMenuSwaps("take,overload .+")), -1);
});

test("saved plugin options read leniently and clamp numbers", () => {
    assert.deepEqual(parsePlugins(null), PLUGIN_DEFAULTS);
    assert.deepEqual(parsePlugins("not json"), PLUGIN_DEFAULTS);
    const parsed = parsePlugins(
        JSON.stringify({
            npcIndicators: { on: true, names: "Vorkath", colour: "red", tile: "yes" },
            attackTimer: { fontSize: 500, maxLostTicks: -3 },
            antiDrag: { delay: 12.6 },
            junk: { on: true },
        }),
    );
    assert.equal(parsed.npcIndicators.on, true);
    assert.equal(parsed.npcIndicators.names, "Vorkath");
    assert.equal(parsed.npcIndicators.colour, PLUGIN_DEFAULTS.npcIndicators.colour);
    assert.equal(parsed.npcIndicators.tile, PLUGIN_DEFAULTS.npcIndicators.tile);
    assert.equal(parsed.attackTimer.fontSize, 40);
    assert.equal(parsed.attackTimer.maxLostTicks, 0);
    assert.equal(parsed.antiDrag.delay, 13);
    assert.equal("junk" in parsed, false);
    assert.deepEqual(parsePlugins(serializePlugins(parsed)), parsed);
});

test("every plugin starts off", () => {
    for (const settings of Object.values(PLUGIN_DEFAULTS)) assert.equal(settings.on, false);
});

test("NPC names match like RuneLite's list: any case, * wildcard, blanks ignored", () => {
    const matches = npcNameMatcher(" vorkath , *spawn, ,Great Olm*");
    assert.equal(matches("Vorkath"), true);
    assert.equal(matches("Zombified Spawn"), true);
    assert.equal(matches("Great Olm (Left claw)"), true);
    assert.equal(matches("Vorkath's pet"), false);
    assert.equal(npcNameMatcher("")("Vorkath"), false);
});

test("Tag adds the exact name, Un-tag removes it whatever its case", () => {
    assert.equal(toggleNpcTag("", "Vorkath"), "Vorkath");
    assert.equal(toggleNpcTag("Vorkath", "Zulrah"), "Vorkath,Zulrah");
    assert.equal(toggleNpcTag("vorkath, Zulrah", "Vorkath"), "Zulrah");
});

test("attack timer counts the cooldown down to the attack, then the ticks lost", () => {
    const settings = { ...PLUGIN_DEFAULTS.attackTimer };
    assert.deepEqual([4, 3, 2, 1].map((delay) => attackTimerLabel(delay, 0, settings)?.text), ["4", "3", "2", "1"]);
    assert.equal(attackTimerLabel(1, 0, settings)?.kind, "last");
    assert.equal(attackTimerLabel(3, 0, settings)?.kind, "tick");
    assert.deepEqual(attackTimerLabel(0, 1, settings), { text: "-1", kind: "lost" });
    assert.equal(attackTimerLabel(0, 3, settings), null);
    assert.equal(attackTimerLabel(0, 0, settings), null);
    assert.equal(attackTimerLabel(0, 1, { ...settings, showLostTicks: false }), null);
    assert.deepEqual([4, 1].map((delay) => attackTimerLabel(delay, 0, { ...settings, zeroBased: true })?.text), ["3", "0"]);
});

test("Anti Drag holds items only when the plugin says so", () => {
    const on = { ...PLUGIN_DEFAULTS.antiDrag, on: true };
    const none = { shift: false, ctrl: false };
    assert.equal(dragDelay(PLUGIN_DEFAULTS.antiDrag, { shift: true, ctrl: false }), VANILLA_DRAG_DELAY);
    assert.equal(dragDelay(on, none), VANILLA_DRAG_DELAY);
    assert.equal(dragDelay(on, { shift: true, ctrl: false }), 30);
    assert.equal(dragDelay({ ...on, onShiftOnly: false }, none), 30);
    assert.equal(dragDelay({ ...on, onShiftOnly: false, disableOnCtrl: true }, { shift: false, ctrl: true }), VANILLA_DRAG_DELAY);
});
