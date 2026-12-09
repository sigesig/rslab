import { test } from "node:test";
import assert from "node:assert/strict";
import { TARGETS } from "../src/bosses/barrows/targets.js";
import { TARGETS as VORKATH } from "../src/bosses/vorkath/targets.js";
import { GEAR_ITEMS } from "../src/generated/gear-items.js";
import { DpsItem, DpsOptions, DpsTarget, averageHit, dps, fangHitChance, hitChance, stancesOf, styleOf, twistedBow } from "../src/core/dps.js";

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

test("whip on controlled with Piety and a super combat: max hit 35 (wiki formula by hand)", () => {
    // Strength 118, * 1.23 = 145, + 1 + 8 = 154; (154 * 146 + 320) / 640 = 35.
    const result = dps({ weapon: WHIP }, DUMMY, { ...BEST, stance: "controlled" });
    assert.equal(result.style, "melee");
    assert.equal(result.label, "Slash");
    assert.deepEqual(result.maxHits, [35]);
    // Attack 118 * 1.2 = 141, + 1 + 8 = 150; * (82 + 64).
    assert.equal(result.attackRoll, 150 * 146);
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
    // Magic 103: floor(103 / 3) = 34; Augury adds 4% damage: 35.
    assert.equal(styleOf(SANG), "magic");
    assert.deepEqual(result.maxHits, [35]);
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

test("whips have no aggressive stance and spears only controlled, so the default falls back", () => {
    assert.deepEqual(stancesOf(WHIP), ["accurate", "controlled", "defensive"]);
    assert.equal(dps({ weapon: WHIP }, DUMMY, BEST).stance, "accurate");
    assert.equal(dps({ weapon: LANCE }, DUMMY, BEST).stance, "controlled");
});

// The numbers below come from the wiki DPS calculator's own code (weirdgloop/osrs-dps-calc) on the same setups.
test("fang rolls its attack twice outside ToA and lands 15-85% of its max (wiki calculator: 22.6%, max 51)", () => {
    assert.ok(Math.abs(fangHitChance(35164, 103675) - 0.22611629816537843) < 1e-12);
    const fang = item("Osmumten's fang", [105, 75, 0, 0, 0], { meleeStrength: 103, speed: 5 });
    const plain = dps({ weapon: { ...fang, name: "Stab sword" } }, DUMMY, BEST);
    const result = dps({ weapon: fang }, DUMMY, BEST);
    const low = Math.floor(plain.maxHits[0] * 0.15);
    assert.deepEqual(result.maxHits, [plain.maxHits[0] - low]);
    assert.equal(result.accuracy, fangHitChance(result.attackRoll, result.defenceRoll));
    const toa = dps({ weapon: fang }, { ...DUMMY, raid: "toa" }, BEST);
    assert.equal(toa.accuracy, 1 - (1 - hitChance(toa.attackRoll, toa.defenceRoll)) ** 2);
});

test("shadow triples every magic attack bonus, its own included", () => {
    const shadow = item("Tumeken's shadow", [0, 0, 0, 35, 0], { speed: 5 });
    const hat = item("Ancestral hat", [0, 0, 0, 8, 0], { magicDamage: 0.03 });
    const result = dps({ weapon: shadow, head: hat }, DUMMY, BEST);
    assert.equal(result.attackRoll, (Math.floor(103 * 1.25) + 2 + 9) * (43 * 3 + 64));
});

test("a quiver adds 10 ranged attack and 1 strength to bows firing arrows", () => {
    const quiver = item("Dizana's quiver", [0, 0, 0, 0, 18], { rangedStrength: 3 });
    const without = dps({ weapon: TBOW, ammo: DRAGON_ARROW }, DUMMY, BEST);
    const withQuiver = dps({ weapon: TBOW, ammo: DRAGON_ARROW, cape: quiver }, DUMMY, BEST);
    const effective = Math.floor(112 * 1.2) + 8;
    assert.equal(without.attackRoll, Math.floor(effective * (70 + 64) * twistedBow(DUMMY)[0]));
    assert.equal(withQuiver.attackRoll, Math.floor(effective * (70 + 18 + 10 + 64) * twistedBow(DUMMY)[0]));
});

test("fire surge gains the target's fire weakness", () => {
    const staff = item("Ahrim's staff", [12, -1, 65, 15, 0], { speed: 5 });
    const weak = { ...DUMMY, weakness: { element: "fire" as const, severity: 40 } };
    const plain = dps({ weapon: staff }, DUMMY, { ...BEST, prayer: "none" });
    const result = dps({ weapon: staff }, weak, { ...BEST, prayer: "none" });
    assert.deepEqual(plain.maxHits, [24]);
    assert.deepEqual(result.maxHits, [24 + 9]);
    assert.equal(result.attackRoll, plain.attackRoll + Math.floor((plain.attackRoll * 40) / 100));
    assert.equal(dps({ weapon: SANG }, weak, BEST).maxHits[0], dps({ weapon: SANG }, DUMMY, BEST).maxHits[0]);
});

test("staves autocast the Surge of the target's weakness (wiki calculator: air battlestaff kit on Dharok hits 36, 98.7%)", () => {
    const worn = {
        head: GEAR_ITEMS["helm of neitiznot"], cape: GEAR_ITEMS["guthix cloak"], neck: GEAR_ITEMS["amulet of glory"],
        weapon: GEAR_ITEMS["air battlestaff"], body: GEAR_ITEMS["mystic robe top"], legs: GEAR_ITEMS["mystic robe bottom"], feet: GEAR_ITEMS["climbing boots"],
    };
    const dharok = TARGETS.find((target) => target.name === "Dharok the Wretched")!;
    const result = dps(worn, dharok, { ...BEST, prayer: "none", boost: "none" });
    assert.equal(result.label, "Wind Surge");
    assert.deepEqual(result.maxHits, [36]);
    assert.equal(result.attackRoll, 19764);
    assert.ok(Math.abs(result.accuracy - 0.9865418669365039) < 1e-12);
});

test("twisted bow on Vorkath matches the wiki calculator now that Pegasian boots give 1 ranged strength", () => {
    const names = ["masori mask (f)", "masori body (f)", "masori chaps (f)", "necklace of anguish", "zaryte vambraces", "pegasian boots", "ava's assembler", "venator ring", "twisted bow", "dragon arrow"];
    const [head, body, legs, neck, hands, feet, cape, ring, weapon, ammo] = names.map((name) => GEAR_ITEMS[name]);
    const vorkath = VORKATH.find((target) => target.name === "Vorkath")!;
    assert.equal(GEAR_ITEMS["pegasian boots"].rangedStrength, 1);
    const plain = dps({ head, body, legs, neck, hands, feet, cape, ring, weapon, ammo }, vorkath, { ...BEST, prayer: "none", boost: "none" });
    assert.deepEqual(plain.maxHits, [44]);
    assert.equal(plain.attackRoll, 34032);
    const rigour = dps({ head, body, legs, neck, hands, feet, cape, ring, weapon, ammo }, vorkath, { ...BEST, boost: "none" });
    assert.deepEqual(rigour.maxHits, [54]);
    assert.equal(rigour.attackRoll, 40075);
});

test("a damage cap turns hits above the limit into the capped range (Zulrah)", () => {
    const cap = { limit: 50, low: 45, high: 50 };
    assert.equal(averageHit(1, 40, cap), averageHit(1, 40));
    let sum = 1;
    for (let hit = 1; hit <= 60; hit++) sum += hit > 50 ? 47.5 : hit;
    assert.ok(Math.abs(averageHit(1, 60, cap) - sum / 61) < 1e-12);
});
