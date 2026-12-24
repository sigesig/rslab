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
    const fight = new YamaFight(fx, player, { walkable: inArena, stagger: (t) => staggers.push(t), quicken: () => true }, opts.main ?? "fire");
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
    assert.ok(player.tile.x >= 29 && player.tile.x <= 33 && player.tile.z >= 35 && player.tile.z <= 39);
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

/** Phase 3 from its first tick, the player held at [at] out of his reach; [events] and hits are dated from that tick. */
function finalPhase(at: Tile, seed = 5) {
    const s = setup({ seed });
    s.fight.skipTo("p3");
    s.fx.drain();
    s.player.tile = at;
    const start = s.fight.ticks;
    return { ...s, start, of: (kind: YamaEvent["kind"]) => s.events.filter((e) => e.event.kind === kind).map((e) => e.at - start) };
}

test("captures: phase 3 acts every 7 ticks from the 5th; crashes on 1, 4 and 8 of ten, casts on the rest, the 4th with both from round two", () => {
    const { run, of } = finalPhase(tile(45, 39));
    run(146);
    const at = (...actions: number[]) => actions.map((n) => 5 + 7 * n);
    assert.deepEqual(of("throw"), at(0, 3, 7, 10, 13, 17, 20));
    assert.deepEqual(of("cast"), at(1, 2, 4, 5, 6, 8, 9, 11, 12, 13, 14, 15, 16, 18, 19));
    assert.deepEqual(of("snap"), of("cast").map((t) => t + 3));
    assert.deepEqual(of("flares"), [61, 131]);
});

test("captures: phase 3's standard attacks swap style every cast, whatever comes between them", () => {
    const { run, events } = finalPhase(tile(45, 39));
    run(140);
    const styles = events.flatMap((e) => (e.event.kind === "cast" ? [e.event.style] : []));
    for (let i = 1; i < styles.length; i++) assert.notEqual(styles[i], styles[i - 1]);
});

test("captures: crossing waves reach the arena 16, 30 and 37 ticks into a round, only the second in the first round", () => {
    const { run, fight, start } = finalPhase(tile(45, 39));
    const seen: number[] = [];
    let last = 0;
    for (let i = 0; i < 150; i++) {
        run(1);
        if (fight.waves.length > last) seen.push(fight.ticks - start);
        if (seen.length === 1 && seen[0] === fight.ticks - start) {
            const lit = fight.waves.flatMap((w) => fight.waveTiles(w));
            assert.ok(lit.every((t) => [40, 41].includes(t.x + t.z) || [-20, -19].includes(t.z - t.x)));
        }
        last = fight.waves.length;
    }
    assert.deepEqual(seen, [30, 86, 100, 107]);
});

test("captures: a swing drops one flare that goes off after 17 ticks, a pair after 25; the spots go round in order", () => {
    const spots = ["26,25", "23,33", "35,25", "38,33"];
    const near = finalPhase(tile(34, 30));
    near.run(5);
    assert.deepEqual(near.of("melee"), [5]);
    assert.deepEqual(near.of("throw"), []);
    const [first] = near.fight.flares;
    assert.equal(first.fuse, 17);
    near.player.tile = tile(45, 39);
    near.run(16);
    assert.ok(first.alive);
    near.run(1);
    assert.ok(first.exploded);

    const far = finalPhase(tile(45, 39));
    far.run(61);
    const pair = far.fight.flares.map((f) => `${f.npc.tile.x},${f.npc.tile.z}`);
    assert.equal(pair.length, 2);
    assert.equal(spots.indexOf(pair[1]), (spots.indexOf(pair[0]) + 1) % 4);
    assert.ok(far.fight.flares.every((f) => f.fuse === 25 && f.npc.hp === 71));
});

test("captures: a full phase 3 flare hits 23-27 and heals him 8/3 of it", () => {
    for (let seed = 1; seed < 20; seed++) {
        const s = finalPhase(tile(45, 39), seed);
        s.run(84);
        s.fight.waves.length = 0;
        s.fight.crashes.length = 0;
        s.fight.flares.splice(1);
        s.fight.yama.hp = 100;
        s.player.hp = 1000;
        s.run(2);
        assert.equal(s.fight.waves.length > 0, true);
        const hit = 1000 - s.player.hp;
        assert.ok(hit === 0 || (hit >= 23 && hit <= 27), `${hit}`);
        s.run(1);
        const dealt = 1000 - s.player.hp;
        assert.ok(dealt >= 23 && dealt <= 27, `${dealt}`);
        assert.equal(s.fight.yama.hp, 100 + Math.floor((dealt * 8) / 3));
    }
});

test("a shadow crash misses you one tile off its line, and speeds your next attack up", () => {
    const { run, fight, player, events } = finalPhase(tile(45, 30));
    run(8);
    const crash = events.find((e) => e.event.kind === "crash")!.event as { crash: { centre: Tile; line: string; tiles: Tile[]; burst: Tile[] } };
    const { centre, line, tiles, burst } = crash.crash;
    assert.ok(sameTile(centre, tile(45, 30)));
    const off = line === "vertical" ? [1, 0] : [0, 1];
    const hp = player.hp;
    player.tile = translate(centre, off[0], off[1]);
    assert.ok(![...tiles, ...burst].some((t) => sameTile(t, player.tile)));
    run(3);
    assert.equal(player.hp, hp);
    assert.equal(fight.crashes.length, 1, "the second line is on its way");
});
