import assert from "node:assert/strict";
import { test } from "node:test";
import { SimNpc } from "../src/core/actors.js";
import { Rng } from "../src/core/rng.js";
import {
    CaveRun,
    FIRST_WAVE_DELAY,
    HEALERS,
    JadHealers,
    Kind,
    WAVE_GAP,
    jadFireTicks,
    jadStyle,
    mejkotHealTarget,
    tokkul,
    waveMonsters,
    waveSpawns,
} from "../src/bosses/fightcaves/caves.js";

test("wave makeup sums to the wiki's running totals", () => {
    const totals: Partial<Record<Kind, number>> = {};
    for (let wave = 1; wave <= 63; wave++) for (const kind of waveMonsters(wave)) totals[kind] = (totals[kind] ?? 0) + 1;
    assert.deepEqual(totals, { kih: 48, kek: 40, xil: 36, mejkot: 34, ketzek: 33, jad: 1 });
});

test("waves from the wiki's wave table", () => {
    assert.deepEqual(waveMonsters(1), ["kih"]);
    assert.deepEqual(waveMonsters(6), ["kek", "kek"]);
    assert.deepEqual(waveMonsters(13), ["xil", "kek", "kek"]);
    assert.deepEqual(waveMonsters(30), ["mejkot", "mejkot"]);
    assert.deepEqual(waveMonsters(31), ["ketzek"]);
    assert.deepEqual(waveMonsters(58), ["ketzek", "mejkot", "xil", "kek", "kih", "kih"]);
    assert.deepEqual(waveMonsters(61), ["ketzek", "mejkot", "mejkot"]);
    assert.deepEqual(waveMonsters(62), ["ketzek", "ketzek"]);
    assert.deepEqual(waveMonsters(63), ["jad"]);
});

/** TzHaar Fight Cave/Rotations/7 on the wiki, waves 1-14 and 27, as point -> levels. */
const ROTATION_7: Record<number, Record<string, number[]>> = {
    1: { S: [22] },
    2: { NW: [22], C: [22] },
    3: { C: [45] },
    4: { S: [45], SE: [22] },
    5: { SE: [45], SW: [22], C: [22] },
    6: { SW: [45], C: [45] },
    7: { C: [90] },
    8: { NW: [90], SW: [22] },
    9: { SW: [90], SE: [22], S: [22] },
    10: { SE: [90], S: [45] },
    11: { S: [90], NW: [45], C: [22] },
    12: { NW: [90], C: [45], SE: [22], SW: [22] },
    13: { C: [90], SE: [45], SW: [45] },
    14: { SE: [90], SW: [90] },
    27: { NW: [180], C: [90], SE: [45], SW: [22], S: [22] },
};

const LEVEL: Record<Kind, number> = { kih: 22, kek: 45, kekSmall: 22, xil: 90, mejkot: 180, ketzek: 360, jad: 702, hurkot: 108 };

test("rotation 7 spawns where the wiki's rotation page says", () => {
    for (const [wave, expected] of Object.entries(ROTATION_7)) {
        const got: Record<string, number[]> = {};
        for (const s of waveSpawns(7, Number(wave))) (got[s.point] ??= []).push(LEVEL[s.kind]);
        assert.deepEqual(got, expected, `wave ${wave}`);
    }
});

test("Jad comes out where wave 3's Tz-Kek did and where the marked Ket-Zek stood on wave 62", () => {
    for (let rotation = 1; rotation <= 15; rotation++) {
        const jad = waveSpawns(rotation, 63)[0].point;
        assert.equal(waveSpawns(rotation, 3)[0].point, jad);
        const marked = waveSpawns(rotation, 62).find((s) => s.marked);
        assert.equal(marked?.point, jad, `rotation ${rotation}`);
    }
});

test("rotation table: first two waves (wiki rotation guide)", () => {
    const guide: [string, string][] = [
        ["C", "NW SW"], ["C", "S SE"], ["C", "SE SW"], ["NW", "C S"], ["NW", "C SE"], ["NW", "SW SE"], ["S", "NW C"], ["S", "NW C"],
        ["S", "SE SW"], ["SE", "S NW"], ["SE", "SW C"], ["SE", "SW S"], ["SW", "C NW"], ["SW", "S NW"], ["SW", "SE S"],
    ];
    guide.forEach(([w1, w2], i) => {
        assert.equal(waveSpawns(i + 1, 1)[0].point, w1, `rotation ${i + 1}`);
        assert.equal(waveSpawns(i + 1, 2).map((s) => s.point).join(" "), w2, `rotation ${i + 1}`);
    });
});

test("the run spawns a wave, waits for it to die, then the next after the gap", () => {
    const run = new CaveRun(1);
    let spawned = null;
    for (let i = 0; i < FIRST_WAVE_DELAY && !spawned; i++) spawned = run.tick(0);
    assert.equal(spawned?.length, 1);
    assert.equal(run.wave, 1);
    assert.equal(run.tick(1), null);
    assert.equal(run.tick(0), null);
    assert.equal(run.wave, 2);
    let next = null;
    let ticks = 0;
    while (!next && ticks < 50) {
        next = run.tick(0);
        ticks++;
    }
    assert.equal(ticks, WAVE_GAP);
    assert.equal(next?.length, 2);
});

test("killing Jad wins the run; Tokkul follows the wiki formula", () => {
    const run = new CaveRun(5, 63);
    while (run.tick(0) === null && run.ticks < 20);
    assert.equal(run.wave, 63);
    run.tick(1);
    run.tick(0);
    assert.ok(run.won);
    assert.equal(tokkul(62, true), 62 * 63 + 4000);
    assert.equal(tokkul(63, true), 8032);
});

test("healers: four below 150, none again unless they healed Jad to full", () => {
    const jad = new SimNpc("jad", { x: 0, z: 0 }, 250);
    const healers = new JadHealers();
    jad.hp = 160;
    assert.equal(healers.update(jad, 0), 0);
    jad.hp = 149;
    assert.equal(healers.update(jad, 0), HEALERS);
    jad.hp = 100;
    assert.equal(healers.update(jad, 4), 0, "no second set while the first is out");
    jad.hp = 10;
    assert.equal(healers.update(jad, 0), 0, "killed or distracted healers don't come back");
    jad.hp = 250;
    assert.equal(healers.update(jad, 3), 0);
    jad.hp = 140;
    assert.equal(healers.update(jad, 3), 1, "after a full heal the dead one comes back");
});

test("Yt-MejKot heals itself first, then a monster beside it below half", () => {
    const self = new SimNpc("mejkot", { x: 0, z: 0 }, 80);
    const kek = new SimNpc("kek", { x: 0, z: 0 }, 20);
    assert.equal(mejkotHealTarget(self, [kek]), null);
    kek.hp = 9;
    assert.equal(mejkotHealTarget(self, [kek]), kek);
    self.hp = 39;
    assert.equal(mejkotHealTarget(self, [kek]), self);
});

test("Jad only bites when you stand next to him", () => {
    const rng = new Rng(3);
    for (let i = 0; i < 200; i++) assert.notEqual(jadStyle(rng, false), "melee");
    const close = new Set(Array.from({ length: 200 }, () => jadStyle(rng, true)));
    assert.deepEqual([...close].sort(), ["magic", "melee", "ranged"]);
});

test("Jad's ranged/magic pick is a fair coin, from the first attack on, across seeds", () => {
    const fights = 20000;
    const magicAt = Array.from({ length: 6 }, () => 0);
    for (let seed = 0; seed < fights; seed++) {
        const rng = new Rng(Date.UTC(2026, 11, 9) + seed * 7919);
        for (let attack = 0; attack < magicAt.length; attack++) if (jadStyle(rng, false) === "magic") magicAt[attack]++;
    }
    for (const [attack, n] of magicAt.entries()) {
        const share = n / fights;
        assert.ok(share > 0.48 && share < 0.52, `attack ${attack + 1}: magic ${share}`);
    }
});

test("Jad's fire takes longer from further away", () => {
    assert.deepEqual([1, 4, 8, 12, 15].map(jadFireTicks), [0, 1, 2, 3, 4]);
});
