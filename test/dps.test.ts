import { test } from "node:test";
import assert from "node:assert/strict";
import { DpsItem, DpsOptions, DpsTarget, dps, hitChance, styleOf, twistedBow } from "../src/core/dps.js";

const item = (name: string, attack: number[], extra: Partial<DpsItem> = {}): DpsItem => ({
    name,
    attack,
    defence: [0, 0, 0, 0, 0],
    meleeStrength: 0,
    rangedStrength: 0,
    magicDamage: 0,
    prayer: 0,
    ...extra,
});

const WHIP = item("Abyssal whip", [0, 82, 0, 0, 0], { meleeStrength: 82, speed: 4 });
const LANCE = item("Dragon hunter lance", [85, 65, 65, 0, 0], { meleeStrength: 70, speed: 4 });
const TBOW = item("Twisted bow", [0, 0, 0, 0, 70], { rangedStrength: 20, speed: 5 });
const DRAGON_ARROW = item("Dragon arrow", [0, 0, 0, 0, 0], { rangedStrength: 60 });
const SANG = item("Sanguinesti staff", [0, 0, 0, 25, 0], { speed: 4 });
const SCYTHE = item("Scythe of vitur", [70, 110, 30, -6, 0], { meleeStrength: 75, speed: 5 });

const DUMMY: DpsTarget = {
    name: "Dummy",
    source: "",
    hitpoints: 500,
    defence: 100,
    magic: 100,
    magicAttack: 0,
    size: 1,
    bonuses: { stab: 0, slash: 0, crush: 0, magic: 0, light: 0, standard: 0, heavy: 0 },
};
const BEST: DpsOptions = { prayer: "best", boost: "potion", onTask: false, defenceDrain: 0 };

test("whip on aggressive with Piety and a super combat: max hit 36 (wiki formula by hand)", () => {
    // Strength 118, * 1.23 = 145, + 3 + 8 = 156; (156 * 146 + 320) / 640 = 36.
    const result = dps({ weapon: WHIP }, DUMMY, BEST);
    assert.equal(result.style, "melee");
    assert.equal(result.label, "Slash");
    assert.deepEqual(result.maxHits, [36]);
    // Attack 118 * 1.2 = 141, + 8 = 149; * (82 + 64).
    assert.equal(result.attackRoll, 149 * 146);
    assert.equal(result.defenceRoll, 109 * 64);
});

test("hit chance follows the wiki's two cases", () => {
    assert.equal(hitChance(100, 50), 1 - 52 / 202);
    assert.equal(hitChance(50, 100), 50 / 202);
});

test("dragonbane only against dragons; defence drain lowers the defence roll", () => {
    const plain = dps({ weapon: LANCE }, DUMMY, BEST);
    const dragon = dps({ weapon: LANCE }, { ...DUMMY, attributes: ["dragon"] }, BEST);
    assert.equal(dragon.maxHits[0], Math.floor(plain.maxHits[0] * 1.2));
    assert.equal(dragon.attackRoll, Math.floor(plain.attackRoll * 1.2));
    const drained = dps({ weapon: LANCE }, DUMMY, { ...BEST, defenceDrain: 30 });
    assert.equal(drained.defenceRoll, (70 + 9) * 64);
    assert.ok(drained.dps > plain.dps);
});

test("twisted bow scales with the target's magic, capped at 250 outside CoX and 350 in it", () => {
    assert.deepEqual(twistedBow({ ...DUMMY, magic: 1 }), [0.4, 0.54]);
    const [acc250, dmg250] = twistedBow({ ...DUMMY, magic: 250 });
    assert.equal(acc250, 1.4);
    assert.equal(dmg250, 2.15);
    assert.deepEqual(twistedBow({ ...DUMMY, magic: 400 }), [acc250, dmg250]);
    assert.equal(twistedBow({ ...DUMMY, magic: 400, raid: "cox" })[1], 2.48);
});

test("a bow without arrows does no damage; arrows add their strength", () => {
    const empty = dps({ weapon: TBOW }, DUMMY, BEST);
    assert.equal(empty.maxHits[0], 0);
    const loaded = dps({ weapon: TBOW, ammo: DRAGON_ARROW }, DUMMY, BEST);
    assert.equal(loaded.style, "ranged");
    assert.equal(loaded.speedTicks, 4);
    assert.ok(loaded.maxHits[0] > 0);
});

test("powered staves use their own max hit, accurate adds 2 to the effective level", () => {
    const result = dps({ weapon: SANG }, DUMMY, BEST);
    // Magic 103: floor(103 / 3) - 1 = 33; Augury adds 4% damage: 34.
    assert.equal(styleOf(SANG), "magic");
    assert.deepEqual(result.maxHits, [34]);
    assert.equal(result.attackRoll, (Math.floor(103 * 1.25) + 2 + 9) * (25 + 64));
    assert.equal(result.defenceRoll, 109 * 64);
});

test("scythe hits large targets two or three times", () => {
    assert.equal(dps({ weapon: SCYTHE }, DUMMY, BEST).maxHits.length, 1);
    assert.equal(dps({ weapon: SCYTHE }, { ...DUMMY, size: 2 }, BEST).maxHits.length, 2);
    const big = dps({ weapon: SCYTHE }, { ...DUMMY, size: 5 }, BEST).maxHits;
    assert.deepEqual(big, [big[0], Math.floor(big[0] / 2), Math.floor(big[0] / 4)]);
});

test("staves cast even when their melee bonus is higher; crystal bows need no arrows", () => {
    assert.equal(styleOf(item("Ahrim's staff", [12, -1, 65, 15, 0])), "magic");
    assert.equal(styleOf(item("Abyssal whip", [0, 82, 0, 0, 0])), "melee");
    const bowfa = item("Bow of faerdhinen", [0, 0, 0, 0, 128], { rangedStrength: 106, speed: 4 });
    const result = dps({ weapon: bowfa }, DUMMY, BEST);
    assert.ok(result.maxHits[0] > 30);
    assert.deepEqual(result.notes, []);
});
