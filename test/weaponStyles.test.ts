import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultButton, MELEE_STYLES, meleeCategory, styleLevels } from "../src/core/weaponStyles.js";

const names = (category: keyof typeof MELEE_STYLES) => MELEE_STYLES[category].map((button) => button.name);

test("every category has two to four buttons with distinct names", () => {
    for (const [category, buttons] of Object.entries(MELEE_STYLES)) {
        assert.ok(buttons.length >= 2 && buttons.length <= 4, category);
        assert.equal(new Set(buttons.map((button) => button.name)).size, buttons.length, category);
    }
});

test("buttons read like the game client's, never 'Aggressive slash'", () => {
    assert.deepEqual(names("slash sword"), ["Chop", "Slash", "Lunge", "Block"]);
    assert.deepEqual(names("stab sword"), ["Stab", "Lunge", "Slash", "Block"]);
    assert.deepEqual(names("whip"), ["Flick", "Lash", "Deflect"]);
    assert.deepEqual(names("scythe"), ["Reap", "Chop", "Jab", "Block"]);
});

test("gear-setup weapons land in their wiki category", () => {
    const cases: [string, string, keyof typeof MELEE_STYLES][] = [
        ["abyssal whip", "slash", "whip"],
        ["abyssal tentacle", "slash", "whip"],
        ["osmumten's fang", "stab", "stab sword"],
        ["abyssal dagger (p++)", "stab", "stab sword"],
        ["dragon sword", "stab", "stab sword"],
        ["dragon 2h sword", "slash", "2h sword"],
        ["bandos godsword", "slash", "2h sword"],
        ["blade of saeldor (c)", "slash", "slash sword"],
        ["voidwaker", "slash", "slash sword"],
        ["inquisitor's mace", "crush", "spiked"],
        ["dual macuahuitl", "crush", "spiked"],
        ["elder maul", "crush", "blunt"],
        ["torag's hammers", "crush", "blunt"],
        ["abyssal bludgeon", "crush", "bludgeon"],
        ["keris partisan of breaching", "stab", "partisan"],
        ["zamorakian hasta", "stab", "spear"],
        ["dragon hunter lance", "stab", "spear"],
        ["noxious halberd", "slash", "polearm"],
        ["soulreaper axe", "slash", "axe"],
        ["dragon pickaxe", "stab", "pickaxe"],
        ["dragon claws", "slash", "claw"],
        ["scythe of vitur", "slash", "scythe"],
        ["slayer's staff", "crush", "staff"],
        ["mystery blade", "crush", "blunt"],
    ];
    for (const [name, best, category] of cases) assert.equal(meleeCategory(name, best as "stab"), category, name);
});

test("a weapon starts on the style players use", () => {
    const start = (category: keyof typeof MELEE_STYLES, best: "stab" | "slash" | "crush") =>
        MELEE_STYLES[category][defaultButton(MELEE_STYLES[category], best)].name;
    assert.equal(start("stab sword", "stab"), "Lunge");
    assert.equal(start("whip", "slash"), "Lash");
    assert.equal(start("scythe", "slash"), "Chop");
    assert.equal(start("spear", "stab"), "Lunge");
    assert.equal(start("2h sword", "slash"), "Slash");
    assert.equal(start("spiked", "crush"), "Pummel");
});

test("style levels follow accurate, aggressive, controlled and defensive", () => {
    assert.deepEqual(styleLevels("accurate"), { attack: 3, strength: 0 });
    assert.deepEqual(styleLevels("aggressive"), { attack: 0, strength: 3 });
    assert.deepEqual(styleLevels("controlled"), { attack: 1, strength: 1 });
    assert.deepEqual(styleLevels("defensive"), { attack: 0, strength: 0 });
});
