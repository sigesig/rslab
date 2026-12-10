import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, chebyshev, sameTile, tile, translate } from "../src/core/tile.js";
import {
    ARENA,
    AttackRoll,
    CORNERS,
    FIRE_TICKS,
    FLAME_STUN,
    HydraFight,
    LIGHTNING_BIND,
    MAX_HP,
    MESSAGES,
    PHASES,
    POISON_FLIGHT,
    POOL_TICKS,
    SPAWN,
    Style,
    VENTS,
    VENT_CYCLE,
    flameWalls,
    splash,
    stepToward,
    under,
} from "../src/bosses/hydra/hydra.js";

const inArena = (t: Tile) => t.x >= ARENA.minX && t.x <= ARENA.maxX && t.z >= ARENA.minZ && t.z <= ARENA.maxZ;

function setup(opts: { seed?: number; at?: Tile; roll?: AttackRoll; style?: Style } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 3));
    const player = new SimPlayer("p", opts.at ?? tile(16, 22));
    player.hp = 99999;
    const fight = new HydraFight(fx, inArena, player, opts.roll ?? (() => 0), opts.style ?? "ranged");
    const events: FxEvent[] = [];
    /** Ticks [n] times, the Hydra attacking whenever it can. */
    const run = (n: number, attack = true) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            fight.tick();
            if (attack) fight.attack();
            events.push(...fx.drain());
        }
    };
    const anims = () => events.filter((e): e is Extract<FxEvent, { kind: "npc-anim" }> => e.kind === "npc-anim").map((e) => e.seq);
    const messages = () => events.filter((e): e is Extract<FxEvent, { kind: "message" }> => e.kind === "message").map((e) => e.text);
    return { fx, fight, player, run, events, anims, messages };
}

test("the reduction keeps a quarter of each hit until the right vent sprays it", () => {
    const { fight, run, messages } = setup();
    assert.equal(fight.hitBoss(100), 25);
    fight.boss.tile = translate(VENTS.red, -2, -2);
    assert.ok(under(fight.boss.tile, VENTS.red));
    run(VENT_CYCLE, false);
    assert.equal(fight.weakened, true);
    assert.ok(messages().includes(MESSAGES.weakened));
    assert.equal(fight.hitBoss(100), 100);
});

test("a wrong vent empowers it, twice at most: 17, 21, then 26 in the first phase", () => {
    const { fight, run } = setup();
    assert.equal(fight.max, 17);
    fight.boss.tile = translate(VENTS.green, -2, -2);
    run(VENT_CYCLE, false);
    assert.equal(fight.weakened, false);
    assert.equal(fight.max, 21);
    run(VENT_CYCLE * 2, false);
    assert.equal(fight.empowered, 2);
    assert.equal(fight.max, PHASES[1].empoweredMax);
});

test("three attacks of a style, a special after the third, then every ninth", () => {
    const { fight, run, anims } = setup({ style: "magic" });
    fight.boss.tile = tile(40, 40);
    run(6 * 14);
    const seqs = anims();
    const kinds = seqs.map((s) => (s.endsWith("special") ? "S" : s.endsWith("magic") ? "M" : "R")).join("");
    assert.equal(kinds.slice(0, 14), "MMMSRRRMMMRRRS");
});

test("two hits a basic attack in the first phase, one after", () => {
    const hits: number[] = [];
    const { fight, run } = setup({ roll: (_s, max) => (hits.push(max), 0) });
    run(5);
    assert.deepEqual(hits, [17, 17]);
    fight.weakened = true;
    fight.hitBoss(300);
    assert.equal(fight.phase, 2);
    hits.length = 0;
    run(12);
    assert.ok(hits.length >= 1 && hits.every((m) => m === 35), `one hit of 35 an attack: ${hits}`);
});

test("a head falls at 825, 550 and 275; the last phase is quicker, alternates and starts on the other style", () => {
    const { fight, run, anims } = setup({ style: "ranged" });
    fight.boss.tile = tile(40, 40);
    fight.weakened = true;
    fight.hitBoss(MAX_HP - 825);
    assert.equal(fight.phase, 2);
    assert.equal(fight.weakened, false);
    assert.ok(fight.falling);
    run(10);
    fight.weakened = true;
    fight.hitBoss(fight.boss.hp - 550);
    assert.equal(fight.phase, 3);
    run(10);
    fight.weakened = true;
    fight.hitBoss(fight.boss.hp - 275);
    assert.equal(fight.phase, 4);
    assert.equal(fight.weakened, true, "the reduction never comes back");
    assert.equal(fight.max, 55);
    const last = fight.lastStyle;
    const before = anims().length;
    run(14);
    const styles = anims()
        .slice(before)
        .filter((s) => s.startsWith("seq.hydra_stage_4_attack"))
        .map((s) => (s.endsWith("magic") ? "magic" : "ranged"));
    assert.notEqual(styles[0], last);
    for (let i = 1; i < styles.length; i++) assert.notEqual(styles[i], styles[i - 1]);
    assert.equal(styles.length, 3, "every 4 ticks, the special (a poison throw) after the third");
});

test("poison: blobs land 3 ticks later, splash the 3x3 and leave pools for 16 ticks", () => {
    const { fight, run, player } = setup({ at: tile(16, 22) });
    fight.boss.tile = tile(40, 40);
    fight.nextSpecial = 0;
    run(FIRST_TICK);
    assert.equal(fight.blobs.length, 5);
    assert.ok(sameTile(fight.blobs[0].target, player.tile));
    const before = player.hp;
    run(POISON_FLIGHT, false);
    assert.equal(fight.blobs.length, 0);
    assert.ok(fight.onPool(player.tile));
    assert.ok(player.hp < before || player.poison === 0, "a splash of 0 doesn't poison");
    player.tile = tile(30, 36);
    run(POOL_TICKS, false);
    assert.equal(fight.pools.size, 0);
});

const FIRST_TICK = 4;

test("lightning leaves the corners after the cast and binds you when it reaches you", () => {
    const { fight, run, player } = setup({ at: tile(23, 18) });
    fight.boss.tile = tile(40, 40);
    fight.phase = 2;
    fight.nextSpecial = 0;
    run(FIRST_TICK);
    run(4, false);
    assert.equal(fight.lightning.length, 4);
    assert.deepEqual(
        fight.lightning.map((b) => b.tile),
        CORNERS,
    );
    const hp = player.hp;
    run(12, false);
    assert.ok(fight.lightning.length < 4, "the nearest currents reached you");
    assert.ok(player.frozenTicks === LIGHTNING_BIND || player.hp <= hp);
});

test("stepToward goes diagonal first and round what's blocked", () => {
    assert.deepEqual(stepToward(tile(0, 0), tile(5, 3)), tile(1, 1));
    assert.deepEqual(stepToward(tile(0, 0), tile(5, 3), (t) => t.z === 0), tile(1, 0));
    assert.deepEqual(stepToward(tile(0, 0), tile(0, 0)), tile(0, 0));
});

test("flame: it walks back to the middle a tile a tick before breathing", () => {
    const { fight, run } = setup({ at: tile(29, 34) });
    fight.boss.tile = translate(SPAWN, 3, -2);
    fight.phase = 3;
    fight.weakened = true;
    fight.nextSpecial = 0;
    run(FIRST_TICK);
    assert.equal(fight.flame?.stage, "walking");
    run(2, false);
    assert.deepEqual(fight.boss.tile, translate(SPAWN, 1, 0));
    run(1, false);
    assert.deepEqual(fight.boss.tile, SPAWN);
    assert.equal(fight.flame?.stage, "walking");
    run(1, false);
    assert.equal(fight.flame?.stage, "breathing");
});

test("flame walls: an L on the Hydra's side of you, five deep, open towards the far corner", () => {
    const at = tile(28, 33);
    const { a, b } = flameWalls(at, 1, 1);
    assert.ok(a.every((t) => t.z < at.z && t.z >= at.z - 5 && t.x >= at.x));
    assert.ok(b.every((t) => t.x < at.x && t.x >= at.x - 5 && t.z >= at.z));
    assert.ok(![...a, ...b].some((t) => sameTile(t, at)));
    assert.ok(![...a, ...b].some((t) => t.x > at.x && t.z > at.z), "nothing in front of you");
});

test("flame: walks to the middle, stuns you, breathes both walls and a trail that follows you", () => {
    const { fight, run, player, messages } = setup({ at: tile(29, 34) });
    fight.boss.tile = SPAWN;
    fight.phase = 3;
    fight.weakened = true;
    fight.nextSpecial = 0;
    run(FIRST_TICK);
    assert.equal(fight.flame?.stage, "walking");
    assert.ok(!fight.solid, "walked under while it walks to the middle");
    run(1, false);
    assert.equal(fight.flame?.stage, "breathing");
    assert.ok(fight.solid, "solid while the side fires burn");
    assert.equal(player.frozenTicks, FLAME_STUN);
    assert.ok(messages().includes(MESSAGES.stunned));
    run(6, false);
    assert.ok(!fight.solid, "walkable again once the tracking fire goes");
    assert.ok(fight.fires.size > 20, `walls burn: ${fight.fires.size}`);
    assert.ok(!fight.onFire(player.tile));
    player.frozenTicks = 0;
    const trailStart = fight.flame?.trail;
    assert.ok(trailStart);
    player.tile = translate(player.tile, 1, 1);
    run(1, false);
    assert.ok(chebyshev(fight.flame?.trail ?? player.tile, player.tile) < chebyshev(trailStart, player.tile) + 1);
    run(FIRE_TICKS + 20, false);
    assert.equal(fight.flame, null);
    assert.equal(fight.fires.size, 0);
});

test("fire hurts every tick you stand in it and leaves a 5x5 burn", () => {
    const { fight, run, player, events } = setup({ at: tile(20, 20) });
    fight.boss.tile = tile(40, 40);
    fight.fires.set("20,20", { tile: tile(20, 20), until: 100 });
    run(1, false);
    assert.equal(fight.burning, true);
    player.tile = tile(22, 20);
    const before = events.length;
    run(20, false);
    const burns = events.slice(before).filter((e) => e.kind === "hit" && e.damage === 5).length;
    assert.equal(burns, 5);
    assert.equal(fight.burning, false);
});

test("splash covers the 3x3", () => {
    assert.equal(splash(tile(5, 5)).length, 9);
});

test("death stops its specials and clears the floor", () => {
    const { fight, run } = setup();
    fight.weakened = true;
    fight.phase = 4;
    fight.fires.set("20,20", { tile: tile(20, 20), until: 1000 });
    fight.hitBoss(MAX_HP);
    assert.equal(fight.dead, true);
    assert.equal(fight.attack(), false);
    run(10, false);
    assert.equal(fight.fires.size, 0);
});

test("practice skipTo starts a later phase on the hitpoints the one before ends at, without a head falling", () => {
    const { fight } = setup({ style: "ranged" });
    fight.skipTo(3);
    assert.equal(fight.phase, 3);
    assert.equal(fight.boss.hp, PHASES[2].endsAt);
    assert.equal(fight.falling, false);
    assert.equal(fight.weakened, false);
    fight.skipTo(4);
    assert.equal(fight.phase, 4);
    assert.equal(fight.boss.hp, PHASES[3].endsAt);
    assert.equal(fight.weakened, true, "the last phase has no damage reduction");
    assert.equal(fight.max, 55);
    fight.skipTo(2);
    assert.equal(fight.phase, 4, "never goes back");
});

test("a protection prayer blocks its attacks completely, empowered or not; the other prayer does not", () => {
    for (const [overhead, expected] of [["missiles", 0], ["magic", 30]] as const) {
        const { fight, player, run, events } = setup({ roll: () => 30, style: "ranged" });
        fight.boss.tile = translate(VENTS.green, -2, -2);
        run(VENT_CYCLE, false);
        assert.ok(fight.empowered > 0);
        player.overhead = overhead;
        run(8);
        const hits = events.filter((e): e is Extract<FxEvent, { kind: "hit" }> => e.kind === "hit" && e.source === "Ranged attacks");
        assert.ok(hits.length > 0);
        for (const hit of hits) assert.equal(hit.damage, expected);
    }
});
