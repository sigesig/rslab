import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, tile, tileKey, translate } from "../src/core/tile.js";
import { COLLISION } from "../src/generated/collision.js";
import {
    FIRST_ATTACK,
    GROUND_MAX,
    GROUND_MIN,
    JUG_ROLL,
    MISSILE_MAX,
    PLAYER_START,
    ROAR_AUTOS,
    ROAR_NEXT_AUTO,
    ROAR_SCREAM_DELAY,
    ROCK_STEPS,
    SCREAM_NEXT_AUTO,
    SPLIT_DELAYS,
    SPLIT_HIT_DELAYS,
    WAVE_ROW_TICKS,
    ZEBAK_SIZE,
    ZEBAK_TILE,
    ZebakFight,
    isBeside,
    linesUp,
} from "../src/toa/rooms/zebak.js";
import { ToaScaling } from "../src/toa/scaling.js";

const room = COLLISION.zebak;
const flags = (t: Tile) => {
    const row = room.move[t.z - room.y];
    const c = row?.[t.x - room.x];
    return c === undefined ? 1 : parseInt(c, 32);
};

function setup(opts: { path?: number; invocations?: string[]; seed?: number; prayerLeak?: number } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 7));
    const player = new SimPlayer("p", PLAYER_START);
    const active = new Set(opts.invocations ?? []);
    const melee: number[] = [];
    const missiles: { style: string; max: number; tick: number }[] = [];
    const swims: boolean[] = [];
    const fight = new ZebakFight(fx, new ToaScaling(0, opts.path ?? 0, 1, opts.prayerLeak ?? 0), (k) => active.has(k), flags, player, {
        melee: (max) => melee.push(max),
        missile: (style, max) => missiles.push({ style, max, tick: fight.ticks }),
        knock: () => {},
        swim: (on) => swims.push(on),
    });
    const events: FxEvent[] = [];
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            fight.tick();
            events.push(...fx.drain());
        }
    };
    const hits = () => events.flatMap((e) => (e.kind === "hit" ? [e.damage] : []));
    fight.start();
    return { fx, fight, player, run, events, melee, missiles, swims, hits };
}

/** Drops him to [fraction] of his hitpoints through the hit rules (queues specials). */
const hurtTo = (fight: ZebakFight, fraction: number) => fight.hitZebak(fight.zebak.hp - Math.floor(fight.zebak.maxHp * fraction));

test("the island: floor x22-38, z23-41, walled off from the water round it", () => {
    const { fight } = setup();
    assert.ok(fight.isOpenFloor(tile(30, 32)));
    assert.ok(fight.isOpenFloor(PLAYER_START));
    assert.ok(!fight.canStep(tile(38, 32), 1, 0), "east wall");
    assert.ok(!fight.blocked(tile(42, 32)), "water east is open");
    assert.ok(!fight.isOpenFloor(tile(22, 32)), "under his head");
    for (const steps of ROCK_STEPS) assert.ok(!fight.blocked(steps.land));
});

test("first auto 10 ticks in; a projectile splits after 4 and lands 4 later, every 7 ticks", () => {
    const { run, missiles } = setup();
    run(FIRST_ATTACK + SPLIT_DELAYS[0] + SPLIT_HIT_DELAYS[0] - 1);
    assert.equal(missiles.length, 0);
    run(1);
    assert.equal(missiles.length, 1);
    assert.equal(missiles[0].max, MISSILE_MAX);
    assert.equal(missiles[0].tick, FIRST_ATTACK + SPLIT_DELAYS[0] + SPLIT_HIT_DELAYS[0]);
    run(7);
    assert.equal(missiles.length, 2);
    assert.equal(missiles[1].tick - missiles[0].tick, 7);
});

test("path level 4 speeds his autos to 5 ticks", () => {
    const { fight } = setup({ path: 4 });
    assert.equal(fight.attackSpeed, 5);
});

test("melee only from beside his head; otherwise every auto is a projectile", () => {
    const far = setup();
    far.run(200);
    assert.equal(far.melee.length, 0);
    assert.ok(far.missiles.length > 20);
    const near = setup({ seed: 3 });
    near.player.tile = tile(ZEBAK_TILE.x + ZEBAK_SIZE, 32);
    assert.ok(isBeside(ZEBAK_TILE, ZEBAK_SIZE, near.player.tile));
    near.run(900);
    assert.ok(near.melee.length > 0);
    assert.ok(near.events.some((e) => e.kind === "message" && e.text.includes("bleed")), "a quarter of swings bleed instead");
});

test("a bleed hurts every step for 10 ticks and leaves blood", () => {
    const { fight, run, player, hits } = setup();
    fight.bleedUntil = fight.ticks + 10;
    player.tile = tile(30, 30);
    run(1);
    const before = hits().length;
    for (let i = 0; i < 4; i++) {
        player.tile = translate(player.tile, 1, 0);
        run(1);
    }
    assert.equal(hits().length - before, 4);
    assert.ok(fight.splats.size >= 3);
    run(10);
    const after = hits().length;
    player.tile = translate(player.tile, 0, 1);
    run(1);
    assert.equal(hits().length, after, "bleed over");
});

test("85/70/55/40% each queue one special; it starts the tick after his turn", () => {
    const { fight, run } = setup();
    hurtTo(fight, 0.5);
    assert.equal(fight.specialsQueued, 3);
    run(FIRST_ATTACK);
    assert.equal(fight.special, null);
    run(1);
    assert.notEqual(fight.special, null);
    assert.equal(fight.specialsQueued, 2);
});

test("specials alternate roar and waves", () => {
    const { fight, run } = setup();
    const first = fight.nextSpecialIsRoar ? "roar" : "waves";
    hurtTo(fight, 0.6);
    const seen: string[] = [];
    for (let i = 0; i < 200 && seen.length < 2; i++) {
        run(1);
        if (fight.special && seen[seen.length - 1] !== fight.special) seen.push(fight.special);
    }
    assert.deepEqual(seen, [first, first === "roar" ? "waves" : "roar"]);
});

/** Ticks from the start of a roar special to his scream: the first auto, the rest of them, then the scream. */
const screamAfter = (speed: number, autos: number) => ROAR_NEXT_AUTO + speed * (autos - 1) + ROAR_SCREAM_DELAY;

function startRoar(seed = 7, invocations: string[] = [], path = 0) {
    const s = setup({ seed, invocations, path });
    s.fight.nextSpecialIsRoar = true;
    hurtTo(s.fight, 0.8);
    s.run(FIRST_ATTACK + 1);
    assert.equal(s.fight.special, "roar");
    return { ...s, begin: s.fight.ticks };
}

test("Great Roar throws 3 boulders, acid behind each, and jugs with one solve per boulder", () => {
    const { fight, run } = startRoar();
    run(8);
    assert.equal(fight.boulders.length, 3);
    assert.ok(fight.jugs.length >= 6 && fight.jugs.length <= 8, `jugs ${fight.jugs.length}`);
    const solving = fight.jugs.filter((j) => fight.boulderPlan.some((b) => linesUp(j.npc.tile, b)));
    assert.ok(solving.length >= 3, "a solving jug per boulder");
    const behind = fight.boulderPlan.filter((b) => fight.poison.has(tileKey(translate(b, 2, 0))));
    assert.ok(behind.length >= 2, "acid sits two east of the boulders");
});

test("the roar comes after his 4th attack: 3 waves, pushes anyone not behind a boulder", () => {
    const { fight, run, player, hits, begin } = startRoar();
    run(3);
    for (const k of [...fight.poison.keys()]) fight.removePoison(tile(+k.split(",")[0], +k.split(",")[1]));
    player.tile = tile(37, 40);
    const before = hits().length;
    run(screamAfter(7, 4) + 3 - (fight.ticks - begin));
    assert.equal(fight.ticks - begin, screamAfter(7, 4) + 3);
    assert.ok(hits().length > before, "first roar wave hit");
    assert.ok(hits().slice(before).some((d) => d >= 20));
    assert.ok(fight.boulders.every((b) => b.hp === 100), "boulders take 50 a wave");
});

test("standing in a boulder's strip (1-3 tiles east, same row) is safe from the roar", () => {
    const { fight, run, player, hits, begin } = startRoar();
    run(8);
    for (const k of [...fight.poison.keys()]) fight.removePoison(tile(+k.split(",")[0], +k.split(",")[1]));
    const b = fight.boulderPlan[0];
    player.tile = translate(b, 1, 0);
    const before = hits().length;
    run(screamAfter(7, 4) + 8 - (fight.ticks - begin));
    assert.equal(hits().length, before);
    assert.ok(fight.inSafeStrip(translate(b, 3, 0), false));
    assert.ok(!fight.inSafeStrip(translate(b, 4, 0), false));
    assert.ok(!fight.inSafeStrip(translate(b, 1, 1), false));
});

test("next auto 10 ticks after the roar starts", () => {
    const { fight, begin } = startRoar();
    assert.equal(fight.nextAttack, begin + ROAR_NEXT_AUTO);
});

test("he screams 2 ticks after his 4th attack, 3rd the second time, and attacks 15 after it, at any speed", () => {
    for (const path of [0, 2, 4]) {
        const { fight, run, events, player } = startRoar(7, [], path);
        player.hp = 10000;
        const speed = fight.attackSpeed;
        for (const autos of ROAR_AUTOS) {
            const from = events.length;
            const begin = fight.ticks;
            const screams = () => events.slice(from).filter((e) => e.kind === "npc-anim" && e.seq === "seq.npc_zebak01_attack_roar").length;
            run(screamAfter(speed, autos) - 1);
            assert.equal(screams(), 0, `path ${path}, ${autos} attacks: too early`);
            run(1);
            assert.equal(screams(), 1, `path ${path}, ${autos} attacks: scream`);
            assert.equal(fight.nextAttack - begin, screamAfter(speed, autos) - ROAR_SCREAM_DELAY + SCREAM_NEXT_AUTO);
            for (let i = 0; i < 60 && fight.special; i++) run(1);
            fight.nextSpecialIsRoar = true;
            fight.specialsQueued = 1;
            for (let i = 0; i < 60 && !fight.special; i++) run(1);
        }
    }
});

test("linesUp: never straight west of the jug's row or close beside it", () => {
    assert.ok(!linesUp(tile(30, 30), tile(35, 30)));
    assert.ok(!linesUp(tile(30, 30), tile(28, 30)));
    assert.ok(linesUp(tile(30, 30), tile(25, 30)));
    assert.ok(linesUp(tile(30, 30), tile(27, 27)));
    assert.ok(!linesUp(tile(30, 30), tile(15, 30)));
});

test("a pushed jug rolls 8 tiles, a pulled one comes towards you", () => {
    const { fight, run, player } = setup();
    fight["landJug"](tile(34, 32));
    const jug = fight.jugs[0];
    player.tile = tile(35, 32);
    assert.ok(fight.moveJug(jug, true));
    run(JUG_ROLL + 2);
    assert.equal(jug.npc.tile.x, 34 - JUG_ROLL);
    assert.ok(!fight.rolling(jug));
    player.tile = translate(jug.npc.tile, 1, 1);
    assert.ok(fight.moveJug(jug, false));
    run(2);
    assert.deepEqual(jug.npc.tile, tile(28, 34));
});

test("a jug rolled into a boulder shatters and washes a 5x5 of acid a tick later", () => {
    const { fight, run, player } = setup();
    fight["landBoulder"](tile(26, 32));
    for (let dx = -2; dx <= 3; dx++) fight.addPoison(tile(26 + dx, 33), false, false);
    fight["landJug"](tile(30, 32));
    player.tile = tile(31, 32);
    fight.moveJug(fight.jugs[0], true);
    run(4);
    assert.equal(fight.jugs.length, 0);
    run(1);
    assert.ok(!fight.poison.has(tileKey(tile(24, 33))));
    assert.ok(!fight.poison.has(tileKey(tile(28, 33))));
    assert.ok(fight.poison.has(tileKey(tile(29, 33))), "outside the 5x5");
});

test("Upset Stomach: jugs wash only 3x3", () => {
    const { fight, run } = setup({ invocations: ["upset_stomach"] });
    fight.addPoison(tile(28, 30), false, false);
    fight.addPoison(tile(29, 30), false, false);
    fight["landJug"](tile(30, 30));
    fight.hitJug(fight.jugs[0]);
    run(3);
    assert.ok(!fight.poison.has(tileKey(tile(29, 30))));
    assert.ok(fight.poison.has(tileKey(tile(28, 30))));
});

test("a jug rolled off the floor splashes away", () => {
    const { fight, run, player } = setup();
    fight["landJug"](tile(36, 32));
    player.tile = tile(35, 32);
    fight.moveJug(fight.jugs[0], true);
    run(6);
    assert.equal(fight.jugs.length, 0);
});

test("acid hurts more the longer you stand in it and poisons for 2", () => {
    const { fight, run, player, hits } = setup();
    player.tile = tile(30, 30);
    fight.addPoison(player.tile, false, false);
    run(3);
    const h = hits();
    assert.equal(h.length, 3);
    assert.ok(h[0] <= 3 && h[2] >= 6);
    assert.equal(player.poison, 2);
});

function startWaves(path = 0) {
    const s = setup({ path });
    s.fight.nextSpecialIsRoar = false;
    hurtTo(s.fight, 0.8);
    s.run(FIRST_ATTACK + 1);
    assert.equal(s.fight.special, "waves");
    return { ...s, begin: s.fight.ticks };
}

test("Tidal Waves: first from the south, 3 rows 7 ticks apart, a 3-wide gap (2 at path 2)", () => {
    const { fight, run, begin } = startWaves();
    assert.ok(fight.wavesFromSouth);
    run(WAVE_ROW_TICKS[0] - 1);
    assert.equal(fight.waves.length, 0);
    run(1);
    assert.equal(fight.ticks - begin, WAVE_ROW_TICKS[0]);
    assert.equal(fight.waves.length, 18);
    assert.ok(fight.waves.every((w) => w.dz === 1));
    run(7);
    assert.equal(fight.waves.length, 36);
    assert.equal(startWaves(2).fight.gapColumns(0).length, 2);
});

test("a wave washes the player north into the water: swimming, no attacking, climb the steps back", () => {
    const { fight, run, player, swims, begin } = startWaves();
    run(WAVE_ROW_TICKS[0]);
    const wave = fight.waves.find((w) => w.npc.tile.x === 30) ?? fight.waves.find((w) => w.npc.tile.x === 34)!;
    player.tile = tile(wave.npc.tile.x, 40);
    for (let i = 0; i < 40 && !fight.swimming; i++) {
        if (fight.waves.includes(wave)) player.tile = tile(wave.npc.tile.x, Math.max(40, player.tile.z));
        run(1);
    }
    assert.ok(fight.swimming, `swimming after ${fight.ticks - begin}`);
    assert.ok(player.tile.z >= 44, `in the water at ${player.tile.z}`);
    assert.ok(!fight.canAttack);
    assert.ok(fight.crocodilesHunt);
    assert.ok(fight.climb(1));
    assert.deepEqual(player.tile, ROCK_STEPS[1].land);
    assert.deepEqual(swims, [true, false]);
});

test("waves roll jugs two tiles ahead of them", () => {
    const { fight, run } = startWaves();
    run(WAVE_ROW_TICKS[0]);
    const lane = fight.waves[0].npc.tile.x;
    fight["landJug"](tile(lane, 30));
    run(15);
    const jug = fight.jugs.find((j) => j.npc.tile.x === lane);
    assert.ok(!jug || jug.npc.tile.z > 30);
});

test("at 25% he enrages on his next turn: speed 4, queued specials dropped", () => {
    const { fight, run } = setup();
    hurtTo(fight, 0.2);
    run(FIRST_ATTACK);
    assert.ok(fight.enraged);
    assert.equal(fight.specialsQueued, 0);
    assert.equal(fight.attackSpeed, 4);
    run(30);
    assert.equal(fight.special, null);
});

test("Not Just a Head: blood barrage heals twice its damage unless prayed against", () => {
    const { fight, run, player } = setup({ invocations: ["not_just_a_head"], seed: 11 });
    fight["nextIsBarrage"] = true;
    fight.hitZebak(100);
    const hp = fight.zebak.hp;
    fight.bloodCast();
    run(4);
    assert.ok(fight.zebak.hp >= hp + 16);
    fight["nextIsBarrage"] = true;
    player.overhead = "magic";
    const healed = fight.zebak.hp;
    fight.bloodCast();
    run(4);
    assert.equal(fight.zebak.hp, healed);
});

test("Arterial Spray: the barrage heals three times its damage", () => {
    const { fight, run, hits } = setup({ invocations: ["not_just_a_head", "arterial_spray"], seed: 11 });
    fight["nextIsBarrage"] = true;
    fight.hitZebak(200);
    const hp = fight.zebak.hp;
    fight.bloodCast();
    run(4);
    const [damage] = hits();
    assert.ok(damage >= 8);
    assert.equal(fight.zebak.hp, hp + damage * 3);
});

test("Quiet Prayers: a prayed barrage still lands 10% and heals nothing", () => {
    const { fight, run, player, hits } = setup({ invocations: ["not_just_a_head"], seed: 11, prayerLeak: 0.1 });
    fight["nextIsBarrage"] = true;
    fight.hitZebak(200);
    const hp = fight.zebak.hp;
    player.overhead = "magic";
    fight.bloodCast();
    run(4);
    assert.deepEqual(hits(), [1]);
    assert.equal(fight.zebak.hp, hp);
});

test("blood clouds lose 2 a tick, chase and leech 2 when beside", () => {
    const { fight, run, player, hits } = setup({ invocations: ["not_just_a_head"] });
    fight["nextIsBarrage"] = false;
    fight["cloudsFromSouth"] = true;
    player.tile = tile(30, 29);
    fight.bloodCast();
    run(3);
    assert.equal(fight.clouds.length, 1);
    const cloud = fight.clouds[0];
    run(6);
    assert.ok(isBeside(cloud.npc.tile, 2, player.tile));
    assert.ok(hits().includes(2));
});

test("a cloud chasing a player by the far ramp wastes away before it gets there (wiki)", () => {
    const { fight, run, player, hits } = setup({ invocations: ["not_just_a_head"] });
    fight["nextIsBarrage"] = false;
    fight["cloudsFromSouth"] = true;
    player.tile = ROCK_STEPS[1].land;
    fight.bloodCast();
    run(30);
    assert.equal(fight.clouds.length, 0);
    assert.ok(!hits().includes(2));
});

test("the first blood cast comes 6 autos into the fight", () => {
    const { fight, run, events } = setup({ invocations: ["not_just_a_head"] });
    run(7 * 6 - 1);
    const casts = () => events.filter((e) => e.kind === "spot" && e.spot === "spotanim.spell_blood_barrage_impact" && "x" in (e.at as object)).length;
    assert.equal(casts(), 2);
    assert.ok(fight.ticks > 0);
});

test("no tile thrown lands off the arena floor", () => {
    const { fight, run } = startRoar(13);
    run(8);
    for (const j of fight.jugs) assert.ok(j.npc.tile.x >= GROUND_MIN.x && j.npc.tile.x <= GROUND_MAX.x && fight.isOpenFloor(j.npc.tile));
    for (const k of fight.poison.keys()) assert.ok(fight.isOpenFloor(tile(+k.split(",")[0], +k.split(",")[1])));
});

test("path level four and up shortens both flights by a tick", () => {
    assert.deepEqual(SPLIT_DELAYS.map((d, i) => d + SPLIT_HIT_DELAYS[i]), [8, 8, 6]);
});
