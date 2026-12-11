import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, sameTile, tile, translate } from "../src/core/tile.js";
import {
    ARENA,
    CENTRE_SW,
    Element,
    GLYPH_COOLDOWN,
    GLYPH_IMMUNITY,
    GLYPH_SIDE,
    JUDGE_HP,
    METEOR_DAMAGE,
    PHASE_HP,
    PLAYER_START,
    POCKET_START,
    SLAM_TELEPORT,
    SNAP_DELAY,
    SPAWN_HOLD,
    STONES,
    STANDARDS_PER_SPECIAL,
    YamaEvent,
    YamaFight,
} from "../src/bosses/yama/yama.js";

const inArena = (t: Tile) => t.x >= ARENA.minX && t.x <= ARENA.maxX && t.z >= ARENA.minZ && t.z <= ARENA.maxZ;

function setup(opts: { main?: Element; seed?: number; at?: Tile } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 5));
    const player = new SimPlayer("p", opts.at ?? PLAYER_START);
    player.hp = 10_000;
    const staggers: number[] = [];
    const fight = new YamaFight(fx, player, { walkable: inArena, stagger: (t) => staggers.push(t) }, opts.main ?? "fire");
    const events: { at: number; event: YamaEvent }[] = [];
    const fxEvents: FxEvent[] = [];
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            for (const event of fight.tick()) events.push({ at: fight.ticks, event });
            for (const event of fx.drain()) {
                fxEvents.push(event);
                if (event.kind === "teleport") player.tile = event.to;
            }
        }
    };
    return { fx, player, fight, run, events, fxEvents, staggers };
}

const kinds = (events: { event: YamaEvent }[]) => events.map((e) => (e.event.kind === "cast" || e.event.kind === "snap" ? `${e.event.kind}:${e.event.style}` : e.event.kind === "special" ? `special:${e.event.element}` : e.event.kind));

test("fire glyphs by the throne: he opens with ranged, then a fire special after one attack, then three standards per special", () => {
    const { run, events } = setup({ main: "fire" });
    run(SPAWN_HOLD - 1);
    assert.equal(events.length, 0);
    run(1);
    assert.deepEqual(kinds(events), ["cast:ranged"]);
    run(SNAP_DELAY);
    assert.deepEqual(kinds(events), ["cast:ranged", "snap:ranged"]);
    run(8 - SNAP_DELAY);
    assert.equal(kinds(events)[2], "special:fire");
    const before = events.filter((e) => e.event.kind === "cast").length;
    run(8 * STANDARDS_PER_SPECIAL);
    assert.equal(events.filter((e) => e.event.kind === "cast").length - before, STANDARDS_PER_SPECIAL);
    assert.ok(events.slice(-6).some((e) => e.event.kind === "cast" && e.event.style === "magic"), "style switches at the special");
});

test("shadow glyphs: magic first, then a shadow special", () => {
    const { run, events, fight } = setup({ main: "shadow" });
    run(SPAWN_HOLD);
    assert.deepEqual(kinds(events), ["cast:magic"]);
    assert.equal(fight.nextElement, "shadow");
});

test("a lit glyph gives 10 ticks of immunity to its element, then rests 12 ticks; the throne ones are the main colour", () => {
    const { run, fight, player } = setup({ main: "fire" });
    const throne = GLYPH_SIDE.indexOf("main");
    const side = GLYPH_SIDE.indexOf("other");
    assert.equal(fight.glyphElement(throne), "fire");
    assert.equal(fight.glyphElement(side), "shadow");
    const hp = player.hp;
    player.tile = fight.glyphCentre(throne);
    run(1);
    assert.ok(fight.isImmune("fire"));
    assert.ok(!fight.isImmune("shadow"));
    assert.ok(player.hp < hp, "a fire glyph costs hitpoints");
    assert.ok(!fight.glyphReady(throne));
    run(GLYPH_IMMUNITY - 1);
    assert.ok(fight.isImmune("fire"));
    run(1);
    assert.ok(!fight.isImmune("fire"));
    player.tile = PLAYER_START;
    run(GLYPH_COOLDOWN - GLYPH_IMMUNITY - 1);
    assert.ok(!fight.glyphReady(throne));
    run(1);
    assert.ok(fight.glyphReady(throne));
    const prayer = player.stats.prayer;
    player.tile = fight.glyphCentre(side);
    run(1);
    assert.ok(fight.isImmune("shadow"));
    assert.ok(player.stats.prayer < prayer, "a shadow glyph costs prayer");
});

test("the fire glyph blocks his magic snap", () => {
    const { run, events, fight, player } = setup({ main: "shadow" });
    run(SPAWN_HOLD);
    assert.deepEqual(kinds(events), ["cast:magic"]);
    player.tile = fight.glyphCentre(GLYPH_SIDE.indexOf("other"));
    run(SNAP_DELAY);
    const snap = events.find((e) => e.event.kind === "snap")!.event as { blocked: boolean };
    assert.equal(snap.blocked, true);
});

test("void flares take one shadow slot: no style switch, and the next special is fire", () => {
    for (let seed = 1; seed < 12; seed++) {
        const { run, events, fight } = setup({ main: "shadow", seed });
        run(SPAWN_HOLD + 8 * 32);
        const order = events.filter((e) => e.event.kind === "special" || e.event.kind === "flares").map((e) => (e.event.kind === "flares" ? "flares" : (e.event as { element: Element }).element));
        const at = order.indexOf("flares");
        assert.ok(at >= 0, `seed ${seed}: flares in ${order}`);
        assert.equal(order[at + 1], "fire", `seed ${seed}: ${order}`);
        assert.ok(fight.specialsDone > 0);
    }
});

test("meteor strike: the centre tile and the next ring kill, further out 80 then 40, beyond that nothing", () => {
    for (let d = 0; d < METEOR_DAMAGE.length + 1; d++) {
        const { run, fight, player, staggers } = setup({ main: "fire" });
        fight.skipTo("p2");
        fight.mainGlyph = "fire";
        fight.nextElement = "fire";
        fight.standardsLeft = 0;
        fight.nextAttack = fight.ticks + 1;
        const centre = tile(31, 33);
        player.tile = centre;
        run(1);
        assert.ok(fight.meteor, "meteor cast");
        fight.streaks.length = 0;
        fight.waves.length = 0;
        assert.deepEqual(staggers, [6]);
        player.tile = translate(centre, d, 0);
        player.hp = 99;
        run(6);
        const expected = d >= METEOR_DAMAGE.length ? 0 : METEOR_DAMAGE[d] === Infinity ? 99 : METEOR_DAMAGE[d];
        assert.equal(99 - Math.max(0, player.hp), expected, `distance ${d}`);
    }
});

test("at two thirds he slams, takes half damage meanwhile, and sends you to the judge", () => {
    const { run, fight, player, events } = setup({ main: "fire" });
    run(SPAWN_HOLD + 1);
    fight.yama.hp = PHASE_HP[0] + 10;
    fight.hitYama(20, "melee");
    assert.equal(fight.yama.hp, PHASE_HP[0] - 10);
    run(1);
    assert.ok(fight.transition);
    assert.equal(fight.hitYama(20, "melee"), 10, "half damage while transitioning");
    run(8);
    assert.ok(events.some((e) => e.event.kind === "slam"));
    run(SLAM_TELEPORT);
    assert.equal(fight.phase, "judge1");
    assert.ok(sameTile(player.tile, POCKET_START));
    assert.equal(fight.judge.hp, JUDGE_HP);
});

test("the judge prays melee (and always ranged) first, then against whatever hit it", () => {
    const { fight } = setup();
    fight.skipTo("judge1");
    assert.equal(fight.hitJudge(40, "melee"), 0);
    assert.equal(fight.hitJudge(40, "ranged"), 0);
    assert.equal(fight.hitJudge(40, "magic"), 40);
    assert.equal(fight.hitJudge(40, "magic"), 0);
    assert.equal(fight.hitJudge(40, "melee"), 40);
});

test("the judge surges stones ahead of you, and throws at your own tile once you reach the last stone", () => {
    const { run, fight, player, fxEvents } = setup();
    fight.skipTo("judge1");
    run(SLAM_TELEPORT + 1);
    const aims = () => fxEvents.filter((e) => e.kind === "projectile").map((e) => (e as { to: Tile }).to);
    const stone = STONES[2];
    player.tile = stone;
    fxEvents.length = 0;
    run(6);
    assert.ok(aims().length > 0 && aims().every((t) => t.z > stone.z));
    player.tile = STONES[STONES.length - 1];
    fxEvents.length = 0;
    run(6);
    assert.ok(aims().length > 0 && aims().every((t) => sameTile(t, STONES[STONES.length - 1])));
});

test("killing the judge returns you to the throne for phase 2, Yama back in the middle", () => {
    const { run, fight, player } = setup();
    fight.skipTo("judge1");
    run(20);
    assert.equal(fight.phase, "judge1");
    fight.judge.hp = 0;
    run(4);
    assert.equal(fight.phase, "p2");
    assert.ok(sameTile(player.tile, PLAYER_START));
    assert.ok(sameTile(fight.yama.tile, CENTRE_SW));
});

test("phase 3: no glyphs, waves, crashes and flares on a loop, and he dies at 0", () => {
    const { run, fight, events } = setup();
    fight.skipTo("p3");
    assert.equal(fight.glyphElement(1), null);
    run(80);
    assert.ok(events.some((e) => e.event.kind === "crash"));
    assert.ok(events.some((e) => e.event.kind === "flares"));
    fight.yama.hp = 0;
    run(1);
    assert.ok(fight.dead);
});

test("one slam per threshold: phase 2 doesn't send you straight back to a judge", () => {
    const { run, fight } = setup();
    run(SPAWN_HOLD + 1);
    fight.hitYama(fight.yama.hp - PHASE_HP[0], "melee");
    run(30);
    assert.equal(fight.phase, "judge1");
    fight.judge.hp = 0;
    run(40);
    assert.equal(fight.phase, "p2");
});
