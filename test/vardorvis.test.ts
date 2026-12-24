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
    axeTile,
    barrierPieces,
    dartCount,
    inInterior,
} from "../src/bosses/vardorvis/vardorvis.js";
import { planDart } from "../src/bosses/vardorvis/spikes.js";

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

test("axe counts follow his hitpoints", () => {
    assert.equal(axeCount(700, "normal", 0), 1);
    assert.equal(axeCount(690, "normal", 0.9), 2);
    assert.equal(axeCount(690, "normal", 0), 3);
    assert.equal(axeCount(231, "normal", 0.9), 2);
    assert.equal(axeCount(230, "normal", 0.9), 3);
    assert.equal(axeCount(1390, "awakened", 0), 2);
    assert.equal(axeCount(1200, "awakened", 0), 3);
    assert.equal(axeCount(800, "awakened", 0.4), 4);
    assert.equal(axeCount(800, "awakened", 0.6), 3);
    assert.equal(axeCount(300, "awakened", 0.8), 4);
    assert.equal(axeCount(300, "awakened", 0.9), 3);
});

test("nothing happens until he is hit; the first axes come one wave after his first swing", () => {
    const { fight, run } = setup();
    run(30);
    assert.equal(fight.started, false);
    assert.equal(fight.axes.length, 0);
    assert.equal(fight.nextAttack(), null);
    fight.hitBoss(5);
    assert.equal(fight.started, true);
    assert.equal(fight.barrierUp, true);
    run(13);
    assert.equal(fight.axes.length, 0);
    run(1);
    assert.equal(fight.axes.length, 1, "above 690 hitpoints a single axe");
    const awakened = setup({ mode: "awakened" });
    awakened.fight.hitBoss(30);
    awakened.run(8);
    assert.equal(awakened.fight.axes.length, 0);
    awakened.run(1);
    assert.equal(awakened.fight.axes.length, 3);
});

test("an axe leaves its tendril after 3 ticks, crosses in 5 and hits whoever ends a tick in its way, once", () => {
    const { fight, run, player } = setup({ seed: 11 });
    fight.hitBoss(1);
    player.tile = translate(SPAWN, 0, 30);
    run(14);
    const axe = fight.axes[0];
    run(2);
    assert.equal(axe.at, null);
    const seen: Tile[] = [];
    const boss = fight.boss.hp;
    for (let leg = 0; leg < 6; leg++) {
        if (leg === 4) player.tile = translate(axeTile(axe.anchor, 4), 1, 1);
        run(1);
        if (leg < 5) seen.push(axe.at!);
        assert.equal(fight.bleeding, leg >= 4, `leg ${leg}`);
    }
    assert.deepEqual(seen, [1, 2, 3, 4, 5].map((leg) => axeTile(axe.anchor, leg)));
    assert.equal(fight.axes.length, 0);
    assert.equal(fight.boss.hp, boss, "an axe never heals him");
});

test("stepping onto a tile the axe is moving off is safe", () => {
    const { fight, run, player } = setup({ seed: 11 });
    fight.hitBoss(1);
    player.tile = translate(SPAWN, 0, 30);
    run(14);
    const axe = fight.axes[0];
    run(3 + 2);
    // Ends the tick where the axe stood and still stands, then it moves on.
    const before = axeTile(axe.anchor, 2);
    const now = axeTile(axe.anchor, 3);
    const shared = [0, 1, 2].flatMap((dx) => [0, 1, 2].map((dz) => translate(before, dx, dz))).find((t) => t.x >= now.x && t.x < now.x + 3 && t.z >= now.z && t.z < now.z + 3)!;
    player.tile = shared;
    run(1);
    assert.equal(fight.bleeding, false);
});

test("bleed: hits 6, 11 and 16 ticks after the axe, and 2 ticks after each tick you run", () => {
    const ticksOf = (runsOn: number[]) => {
        const { fight, player, run } = setup({ seed: 5 });
        run(1);
        const start = fight.ticks;
        (fight as unknown as { bleed: unknown }).bleed = { amount: 3, hitAt: start, due: [6, 11, 16].map((t) => start + t) };
        const hits: number[] = [];
        for (let t = 0; t <= 20; t++) {
            player.hp = 99;
            if (t > 0) run(1);
            if (player.hp < 99) hits.push(t);
            if (runsOn.includes(t)) player.tile = translate(player.tile, t % 2 ? 2 : -2, 0);
        }
        return hits;
    };
    assert.deepEqual(ticksOf([]), [6, 11, 16]);
    // Scim.GG's P2 196 and N2 42.
    assert.deepEqual(ticksOf([4, 8, 12, 16]), [6, 10, 11, 14, 16]);
    assert.deepEqual(ticksOf([0, 7, 12]), [2, 6, 9, 11, 14, 16]);
});

test("a haemostatic dressing stops the bleed and reports it", () => {
    const { fight, run, player } = setup({ seed: 5 });
    (fight as unknown as { bleed: unknown }).bleed = { amount: 3, hitAt: 0, due: [3, 11, 16] };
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

test("dart counts: by hitpoints in the normal fight, awakened three only once enraged", () => {
    assert.deepEqual([700, 501, 500, 131, 130].map((hp) => dartCount(hp, "normal", false)), [1, 1, 2, 2, 3]);
    assert.deepEqual([1400, 933, 932, 259].map((hp) => dartCount(hp, "awakened", false)), [1, 1, 2, 2]);
    assert.equal(dartCount(259, "awakened", true), 3);
});

test("two darts across a player who stands still crack the recorded X (Scim.GG P1 235)", () => {
    const floor = { open: inInterior, inside: inInterior };
    // Their template tiles minus (1088, 3392): from 1132, 3421 across a player on 1131, 3421.
    const at = (x: number, z: number) => tile(x - 1088, z - 3392);
    const player = at(1131, 3421);
    const first = planDart(0, at(1132, 3421), player, floor, [], () => 0.99);
    assert.deepEqual(first.to, at(1129, 3420));
    const key = (m: { tile: Tile; delay: number }) => `${m.tile.x},${m.tile.z},${m.delay}`;
    assert.deepEqual(first.marks.map(key).sort(), ([[1133, 3422, 3], [1132, 3420, 3], [1131, 3421, 6], [1130, 3422, 9], [1129, 3420, 12]] as const).map(([x, z, delay]) => key({ tile: at(x, z), delay })).sort());
    const second = planDart(1, first.to, player, floor, first.marks.map((m) => m.tile), () => 0.99);
    assert.deepEqual(second.to, at(1132, 3421));
    assert.deepEqual(second.marks.map(key).sort(), ([[1129, 3422, 3], [1130, 3420, 3], [1132, 3422, 9], [1133, 3420, 12]] as const).map(([x, z, delay]) => key({ tile: at(x, z), delay })).sort());
});

/** Swings as the engine does, whenever he may, and returns [tick, plan] of each. */
function swings(s: ReturnType<typeof setup>, ticks: number, each?: () => void) {
    const list: [number, string][] = [];
    let next = 0;
    for (let i = 0; i < ticks; i++) {
        s.run(1);
        each?.();
        s.player.hp = 99;
        if (s.fight.ticks < next) continue;
        const plan = s.fight.nextAttack();
        if (!plan) continue;
        list.push([s.fight.ticks, plan]);
        if (plan === "melee" || plan === "hidden") next = s.fight.ticks + 5;
    }
    return list;
}

test("he dashes after 5 attacks awakened and 6 normally, and swings again the tick after his last dart", () => {
    for (const [mode, hp, attacks, darts] of [
        ["awakened", 1300, 5, 1],
        ["awakened", 900, 5, 2],
        ["normal", 650, 6, 1],
    ] as const) {
        const s = setup({ mode, seed: 21, at: translate(SPAWN, 2, 1) });
        s.fight.hitBoss(5);
        s.fight.boss.hp = hp;
        const list = swings(s, 60, () => ((s.fight.boss.hp = hp), (s.fight as unknown as { strangleDue: boolean }).strangleDue = false));
        const at = list.findIndex(([, plan]) => plan === "dash");
        assert.equal(at, attacks, `${mode}: ${list}`);
        assert.equal(list[at][0] - list[at - 1][0], 5);
        assert.equal(list[at + 1][0] - list[at][0], darts, `${mode} at ${hp}`);
    }
});

test("spikes hit 3 ticks after the dart, through prayer, and heal him half a tick later", () => {
    const { fight, run, player } = setup({ mode: "awakened", seed: 21, at: translate(SPAWN, 2, 1) });
    fight.hitBoss(100);
    run(1);
    (fight as unknown as { sinceDash: number }).sinceDash = 5;
    assert.equal(fight.nextAttack(), "dash");
    const at = fight.ticks;
    assert.ok(fight.cracks.some((c) => c.tile.x === player.tile.x && c.tile.z === player.tile.z), "a crack under the player");
    player.overhead = "melee";
    player.hp = 99;
    const hp = fight.boss.hp;
    run(2);
    assert.equal(player.hp, 99);
    run(1);
    assert.equal(fight.ticks - at, 3);
    const hit = 99 - player.hp;
    assert.ok(hit > 0 && hit <= 40);
    assert.equal(fight.boss.hp, hp);
    run(1);
    assert.equal(fight.boss.hp, hp + Math.floor(hit / 2));
});

test("against the tendrils he hops along them in place: one crack, never under the player", () => {
    const edge = tile(ARENA.maxX - 1, SPAWN.z + 1);
    const { fight, run, player } = setup({ seed: 2, at: edge });
    fight.boss.tile = translate(edge, -2, -1);
    fight.hitBoss(5);
    run(1);
    (fight as unknown as { sinceDash: number }).sinceDash = 6;
    assert.equal(fight.nextAttack(), "dash");
    assert.deepEqual(fight.boss.tile, translate(edge, -2, 0));
    assert.deepEqual(fight.cracks.map((c) => c.tile), [translate(edge, -1, 0)]);
    assert.ok(!fight.cracks.some((c) => c.tile.x === player.tile.x && c.tile.z === player.tile.z));
});

test("head gaze below 570: blocked with Protect from Missiles, else 10 prayer and 3 ticks without overheads", () => {
    const { fight, run, player, messages } = setup({ seed: 1 });
    fight.hitBoss(200);
    player.stats.prayer = 50;
    run(1);
    fight.nextAttack();
    assert.equal(fight.heads.length, 1);
    run(0);
    run(2);
    assert.ok(messages.includes(MESSAGES.gaze));
    assert.equal(player.stats.prayer, 50);
    run(1);
    assert.equal(player.stats.prayer, 40);
    assert.equal(player.prayerLockTicks, 3);
    assert.ok(messages.includes(MESSAGES.lockout));
    assert.equal(fight.heads.length, 0, "gone as it lands");
    const blocked = setup({ seed: 1 });
    blocked.fight.hitBoss(200);
    blocked.player.overhead = "missiles";
    blocked.player.stats.prayer = 50;
    blocked.run(1);
    blocked.fight.nextAttack();
    blocked.run(4);
    assert.equal(blocked.player.stats.prayer, 50);
});

test("awakened heads below half come in pairs, one of each style", () => {
    const { fight, run } = setup({ mode: "awakened", seed: 8 });
    fight.hitBoss(800);
    run(1);
    fight.nextAttack();
    assert.equal(fight.heads.length, 1);
    run(1);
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

test("out of reach, he launches one crack under the player that strikes 3 ticks later unless they step off", () => {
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

test("a Strangle: he hits as he entangles, again 3 ticks later, then every 5, and stays put until it is over", () => {
    const s = setup({ mode: "awakened", seed: 6, at: translate(SPAWN, 2, 1) });
    s.fight.hitBoss(400);
    s.run(1);
    Object.assign(s.fight, { strangleDue: true, afterStrangle: true });
    assert.equal(s.fight.nextAttack(), "entangle");
    const start = s.fight.ticks;
    const list = swings(s, 9);
    assert.deepEqual(list.map(([t, plan]) => [t - start, plan]), [[3, "hidden"], [8, "melee"]]);
    assert.equal(s.fight.strangle, null);
});

test("enraged from the attack after the one that finds him below the threshold", () => {
    const { fight, run } = setup({ mode: "awakened", at: translate(SPAWN, 2, 1) });
    fight.hitBoss(1400 - 279);
    run(1);
    assert.equal(fight.enraged, false);
    fight.nextAttack();
    assert.equal(fight.enraged, true);
});
