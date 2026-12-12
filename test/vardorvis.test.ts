import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, tile, translate } from "../src/core/tile.js";
import {
    ANCHORS,
    ARENA,
    MESSAGES,
    PLAYER_START,
    SPAWN,
    VardorvisFight,
    VardorvisMode,
    axeCount,
    barrierPieces,
    dartCount,
    heading,
    inInterior,
    planDarts,
} from "../src/bosses/vardorvis/vardorvis.js";

function setup(opts: { mode?: VardorvisMode; seed?: number; at?: Tile } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 3));
    const player = new SimPlayer("p", opts.at ?? PLAYER_START);
    const fight = new VardorvisFight(fx, opts.mode ?? "normal", inInterior, player);
    const messages: string[] = [];
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            fight.tick();
            for (const e of fx.drain()) if (e.kind === "message") messages.push(e.text);
        }
    };
    return { fx, player, fight, run, messages };
}

test("strength rises and defence falls in a straight line with his hitpoints (infobox ranges)", () => {
    const { fight } = setup();
    assert.equal(fight.strength, 270);
    assert.equal(fight.defence, 215);
    fight.boss.hp = 350;
    assert.equal(fight.strength, 315);
    assert.equal(fight.defence, 180);
    fight.boss.hp = 0;
    assert.equal(fight.strength, 360);
    assert.equal(fight.defence, 145);
    const awakened = setup({ mode: "awakened" }).fight;
    assert.equal(awakened.boss.maxHp, 1400);
    assert.equal(awakened.strength, 391);
    awakened.boss.hp = 0;
    assert.equal(awakened.strength, 522);
    assert.equal(awakened.defence, 181);
});

test("axe counts follow his hitpoints (wiki), one more when awakened", () => {
    assert.equal(axeCount(700, "normal", true), 1);
    assert.equal(axeCount(690, "normal", false), 2);
    assert.equal(axeCount(690, "normal", true), 3);
    assert.equal(axeCount(231, "normal", false), 2);
    assert.equal(axeCount(230, "normal", false), 3);
    assert.equal(axeCount(1390, "awakened", true), 2);
    assert.equal(axeCount(1000, "awakened", false), 3);
    assert.equal(axeCount(1000, "awakened", true), 4);
    assert.equal(axeCount(461, "awakened", false), 4);
});

test("nothing happens until he is hit; the first axes come 9 ticks after the first hit", () => {
    const { fight, run } = setup();
    run(30);
    assert.equal(fight.started, false);
    assert.equal(fight.axes.length, 0);
    assert.equal(fight.nextAttack(), null);
    fight.hitBoss(5);
    assert.equal(fight.started, true);
    assert.equal(fight.barrierUp, true);
    run(8);
    assert.equal(fight.axes.length, 0, "first axes come 9 ticks after the first hit");
    run(1);
    assert.equal(fight.axes.length, 1, "above 690 hitpoints a single axe");
});

test("an axe flies 7 tiles across the arena in four ticks and hits once, with a 5-hit bleed", () => {
    const { fight, run, player } = setup({ seed: 11 });
    fight.hitBoss(1);
    player.tile = translate(SPAWN, -4, -4);
    run(9);
    const axe = fight.axes[0];
    const { hx, hz } = heading(axe.anchor);
    const spawn = translate(SPAWN, axe.anchor.dx + hx * 2, axe.anchor.dz + hz * 2);
    player.tile = translate(spawn, hx * 3 + 1, hz * 3 + 1);
    const hits: number[] = [];
    for (let i = 0; i < 11; i++) {
        player.hp = 99;
        run(1);
        if (player.hp < 99) hits.push(99 - player.hp);
    }
    assert.equal(fight.axes.length, 0, "the axe is gone after its last leg");
    assert.ok(hits.length >= 1, "the axe reached the player");
    assert.ok(hits[0] <= 35);
    assert.ok(hits.slice(1).every((h) => h === 3), `then only bleed hits of 3: ${hits}`);
    assert.equal(fight.bleeding, true);
});

test("bleed: 3 every 3 ticks standing still, every tick while running", () => {
    const still = setup({ seed: 5 });
    (still.fight as unknown as { bleed: unknown }).bleed = { amount: 3, ticks: 15, clock: 0 };
    still.player.hp = 99;
    still.run(15);
    assert.equal(99 - still.player.hp, 15, "five hits of 3 while standing");
    const running = setup({ seed: 5 });
    (running.fight as unknown as { bleed: unknown }).bleed = { amount: 3, ticks: 15, clock: 0 };
    running.player.hp = 99;
    for (let i = 0; i < 15; i++) {
        running.player.tile = translate(running.player.tile, i % 2 === 0 ? 2 : -2, 0);
        running.run(1);
    }
    assert.equal(99 - running.player.hp, 45, "a hit every tick spent running");
});

test("a haemostatic dressing stops the bleed and reports it", () => {
    const { fight, run, player } = setup({ seed: 5 });
    (fight as unknown as { bleed: unknown }).bleed = { amount: 3, ticks: 15, clock: 0 };
    player.hp = 99;
    run(3);
    assert.equal(fight.stopBleed(), true);
    const after = player.hp;
    run(12);
    assert.equal(player.hp, after, "no bleed hits after the dressing");
    assert.equal(fight.stopBleed(), false, "nothing to stop the second time");
});

test("his hits heal him half the damage", () => {
    const { fight, run } = setup();
    fight.hitBoss(100);
    fight.meleeLanded(31, 1);
    run(1);
    assert.equal(fight.boss.hp, 600 + 15);
});

test("darting spikes: one dart above 500, two above 130, three below; first dart leaves half an X with one under the player", () => {
    assert.equal(dartCount(700, 700), 1);
    assert.equal(dartCount(500, 700), 2);
    assert.equal(dartCount(130, 700), 3);
    assert.equal(dartCount(1000, 1400), 2);
    const rng = new Rng(9);
    const plan = planDarts(3, (items) => rng.shuffle(items));
    assert.equal(plan.length, 3);
    assert.deepEqual(plan[0][0], { dx: 0, dz: 0, delay: 6 });
    assert.equal(plan[0].length, 5);
    assert.equal(plan[1].length, 4);
    assert.equal(plan[2].length, 2);
    const flanks = [...plan[0].slice(1), ...plan[1]].map((m) => `${m.dx},${m.dz}`);
    assert.equal(new Set(flanks).size, 8, "the two darts share no tile: together they make the X");
});

test("a dash lands beside the player and the spikes hit 3 ticks later, halved by Protect from Melee", () => {
    const { fight, run, player, fx } = setup({ seed: 21, at: translate(SPAWN, 2, -1) });
    fight.hitBoss(5);
    for (let i = 0; i < 40 && fight.nextAttack() !== "dash"; i++) run(1);
    assert.equal(fight.dashing, true);
    for (let i = 0; i < 3 && fight.cracks.length === 0; i++) run(1);
    const cracked = fight.ticks;
    assert.notDeepEqual(fight.boss.tile, SPAWN, "darted next to the player");
    assert.ok(fight.cracks.some((c) => c.tile.x === player.tile.x && c.tile.z === player.tile.z), "a crack under the player");
    player.overhead = "melee";
    player.hp = 99;
    let hitAt = -1;
    for (let i = 0; i < 5; i++) {
        run(1);
        if (hitAt < 0 && player.hp < 99) hitAt = fight.ticks;
    }
    assert.equal(hitAt - cracked, 3, "spikes hit 3 ticks after the dart");
    assert.ok(99 - player.hp <= 12, `prayed spike hit ${99 - player.hp}`);
    assert.ok(fx.liveLocs.length === 0);
});

test("standing beside the tendrils makes him dart in place: one crack, never under the player", () => {
    const edge = tile(ARENA.minX + 1, SPAWN.z);
    const { fight, run, player } = setup({ seed: 2, at: edge });
    fight.boss.tile = translate(edge, 1, 0);
    fight.hitBoss(5);
    for (let i = 0; i < 60 && fight.nextAttack() !== "dash"; i++) run(1);
    assert.equal(fight.dashing, true);
    run(2);
    assert.deepEqual(fight.boss.tile, translate(edge, 1, 0));
    assert.equal(fight.cracks.length, 1);
    assert.ok(!fight.cracks.some((c) => c.tile.x === player.tile.x && c.tile.z === player.tile.z));
});

test("head gaze below 570: blocked with Protect from Missiles, else 10 prayer and 3 ticks without overheads", () => {
    const { fight, run, player, messages } = setup({ seed: 1 });
    fight.hitBoss(200);
    player.stats.prayer = 50;
    fight.meleeLanded(0, 1);
    run(1);
    assert.equal(fight.heads.length, 1);
    assert.ok(messages.includes(MESSAGES.gaze));
    run(3);
    assert.equal(player.stats.prayer, 40);
    assert.equal(player.prayerLockTicks, 3);
    assert.ok(messages.includes(MESSAGES.lockout));
    assert.ok(fight.extraDelay > 0, "he holds his next swing until 2 ticks after it lands");
    const blocked = setup({ seed: 1 });
    blocked.fight.hitBoss(200);
    blocked.player.overhead = "missiles";
    blocked.player.stats.prayer = 50;
    blocked.fight.meleeLanded(0, 1);
    blocked.run(4);
    assert.equal(blocked.player.stats.prayer, 50);
});

test("awakened heads below half come in pairs, one of each style", () => {
    const { fight, run } = setup({ mode: "awakened", seed: 8 });
    fight.hitBoss(800);
    fight.meleeLanded(0, 1);
    run(2);
    assert.equal(fight.heads.length, 2);
    assert.notEqual(fight.heads[0].style, fight.heads[1].style);
});

test("strangle: 4 spores first, one more each time up to 6; all destroyed escapes, else ~25 damage", () => {
    const { fight, run, player, messages } = setup({ seed: 6 });
    fight.hitBoss(200);
    const begin = () => (fight as unknown as { beginStrangle(): void }).beginStrangle();
    begin();
    run(2);
    assert.equal(fight.strangle?.spores.length, 4);
    assert.equal(fight.entangled, true);
    for (let i = 0; i < 4; i++) fight.destroySpore(i);
    assert.equal(fight.strangle, null);
    run(1);
    assert.ok(messages.includes(MESSAGES.escape));
    begin();
    run(2);
    assert.equal((fight.strangle as { spores: boolean[] } | null)?.spores.length, 5);
    player.hp = 99;
    fight.destroySpore(0);
    run(7);
    assert.equal(fight.strangle, null);
    assert.equal(player.hp, 99 - 25);
    assert.ok(messages.includes(MESSAGES.tighten));
    begin();
    run(2);
    begin();
    run(2);
    assert.equal((fight.strangle as { spores: boolean[] } | null)?.spores.length, 6);
});

test("the strangle gives 5 ticks to clear the spores (3 awakened)", () => {
    for (const [mode, ticks] of [["normal", 5], ["awakened", 3]] as const) {
        const { fight, run } = setup({ mode, seed: 6 });
        fight.hitBoss(5);
        (fight as unknown as { beginStrangle(): void }).beginStrangle();
        run(2);
        assert.ok(fight.strangle);
        run(ticks - 1);
        assert.ok(fight.strangle, `${mode}: still open after ${ticks - 1}`);
        run(1);
        assert.equal(fight.strangle, null, `${mode}: closed after ${ticks}`);
    }
});

test("the barrier rings the arena edge and rises outward from both sides of the south-west", () => {
    const pieces = barrierPieces();
    assert.equal(pieces.length, 48);
    assert.ok(pieces.every((p) => !inInterior(p.tile)));
    assert.equal(Math.min(...pieces.map((p) => p.delay)), 0);
    assert.equal(ANCHORS.length, 8);
});

test("the fight ends: barrier drops 5 ticks after he dies, no more axes", () => {
    const { fight, run } = setup();
    fight.hitBoss(700);
    assert.equal(fight.dead, true);
    run(4);
    assert.equal(fight.barrierUp, true);
    run(1);
    assert.equal(fight.barrierUp, false);
    assert.equal(fight.barrierDown, true);
    run(30);
    assert.equal(fight.axes.length, 0);
});

test("out of reach, he launches one crack under the player that strikes 4 ticks later unless they step off", () => {
    const { fight, run, player } = setup({ seed: 4, at: translate(SPAWN, -3, -3) });
    fight.hitBoss(5);
    player.hp = 99;
    fight.throwSpike();
    assert.equal(fight.cracks.length, 1);
    assert.deepEqual(fight.cracks[0].tile, player.tile);
    run(6);
    const hit = 99 - player.hp;
    assert.ok(hit >= 0 && hit <= 25, `spike hit ${hit}`);
    player.hp = 99;
    fight.throwSpike();
    player.tile = translate(player.tile, 1, 0);
    run(6);
    assert.equal(player.hp, 99, "stepping off the crack dodges it");
});
