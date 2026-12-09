import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, sameTile, tile } from "../src/core/tile.js";
import {
    ATTACK_EVERY,
    BARRIER_END,
    BARRIER_START,
    CAVES,
    DEFENCE,
    FINAL_ATTACK_EVERY,
    FINAL_WAVE_EVERY,
    FIRST_ATTACK,
    HEAD_HITPOINTS,
    HeadAttack,
    HueyFight,
    MAX_DEFENCE_DRAIN,
    PLAYER_START,
    RAIN_FLIGHT,
    SAFESPOTS,
    SHIELD_AT,
    SYMBOL_STRIKE,
    TAIL_CAP,
    TAIL_CRUSH_CAP,
    TAIL_RISE,
    TAIL_SINK,
    TAIL_SLAM,
    TAIL_SWAP_EVERY,
    TAIL_TILES,
    boxDistance,
    drainedDefence,
    symbolTiles,
} from "../src/bosses/hueycoatl/hueycoatl.js";

/** The pocket and the summit as open boxes. */
const open = (t: Tile) => (t.x >= 46 && t.x <= 59 && t.z >= 7 && t.z <= 19) || (t.x >= 32 && t.x <= 47 && t.z >= 11 && t.z <= 25);

function setup(at: Tile = PLAYER_START, seed = 3) {
    const fx = new Fx(new Rng(seed));
    const player = new SimPlayer("p", at);
    const fight = new HueyFight(fx, player, { walkable: open });
    const attacks: { at: number; attack: HeadAttack }[] = [];
    const events: FxEvent[] = [];
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            for (const attack of fight.tick()) attacks.push({ at: fight.ticks, attack });
            events.push(...fx.drain());
        }
    };
    const runTo = (tick: number) => run(tick - fight.ticks);
    const hits = () => events.filter((e) => e.kind === "hit").map((e) => (e as { damage: number }).damage);
    const breakBodies = () => {
        for (const body of fight.bodies) fight.bodyHit(body, 999);
    };
    return { fx, player, fight, attacks, events, run, runTo, hits, breakBodies };
}

test("five body parts wait at the cave mouths; symbols first, rain fire 8 ticks later", () => {
    const { fight, attacks, run } = setup();
    assert.equal(fight.bodies.length, 5);
    fight.bodies.forEach((b, i) => assert.ok(sameTile(b.npc.tile, CAVES[i].body)));
    for (const b of fight.bodies) assert.ok(open(b.npc.tile), `body ${b.index} on open ground`);
    run(FIRST_ATTACK + ATTACK_EVERY * 2);
    assert.deepEqual(
        attacks.map((a) => [a.at, a.attack.kind]),
        [
            [FIRST_ATTACK, "symbols"],
            [FIRST_ATTACK + ATTACK_EVERY, "rain"],
            [FIRST_ATTACK + ATTACK_EVERY * 2, "symbols"],
        ],
    );
});

test("glowing symbols: every other tile around you, lightning 4 ticks later only if you stay", () => {
    const tiles = symbolTiles(tile(52, 12), open);
    assert.equal(tiles.length, 13);
    assert.ok(tiles.some((t) => sameTile(t, tile(52, 12))));
    assert.ok(!tiles.some((t) => sameTile(t, tile(53, 12))), "one step east is clear");

    const stay = setup(tile(52, 12));
    stay.runTo(FIRST_ATTACK + SYMBOL_STRIKE - 1);
    assert.equal(stay.fight.symbols.size, 13);
    stay.run(1);
    assert.equal(stay.fight.symbols.size, 0);
    assert.equal(stay.fight.symbolHits, 1);

    const step = setup(tile(52, 12));
    step.runTo(FIRST_ATTACK + 1);
    step.player.tile = tile(53, 12);
    step.runTo(FIRST_ATTACK + SYMBOL_STRIKE);
    assert.equal(step.fight.symbolHits, 0);
    assert.deepEqual(step.hits(), []);
});

test("rain fire: the prayer counts as the feather lands, 0-2 prayed and up to 14 not", () => {
    for (let seed = 1; seed <= 20; seed++) {
        const s = setup(PLAYER_START, seed);
        const rainAt = FIRST_ATTACK + ATTACK_EVERY;
        const dodgeSymbols = (t: typeof s) => {
            t.runTo(FIRST_ATTACK + 1);
            t.player.tile = tile(PLAYER_START.x + 1, PLAYER_START.z);
        };
        dodgeSymbols(s);
        s.runTo(rainAt);
        const rain = s.attacks.find((a) => a.attack.kind === "rain")!.attack as { style: "melee" | "ranged" | "magic" };
        s.runTo(rainAt + RAIN_FLIGHT - 1);
        s.player.overhead = { melee: "melee", ranged: "missiles", magic: "magic" }[rain.style] as never;
        s.run(1);
        assert.equal(s.fight.prayed, 1, "flicked on just before it lands");
        assert.ok(s.hits().every((d) => d <= 2));
        const off = setup(PLAYER_START, seed);
        dodgeSymbols(off);
        off.runTo(rainAt + RAIN_FLIGHT);
        assert.equal(off.fight.rains, 1);
        assert.ok(off.hits().every((d) => d <= 14));
    }
});

test("the head can't be hurt until all five parts break; then the barrier slides away", () => {
    const { fight, run, breakBodies } = setup();
    run(2);
    assert.equal(fight.headHit(50), 0);
    assert.equal(fight.bodyHit(fight.bodies[0], 300), 250);
    assert.equal(fight.bodiesLeft, 4);
    breakBodies();
    assert.equal(fight.phase, "head");
    assert.ok(!fight.barrierOpen);
    run(BARRIER_START + BARRIER_END);
    assert.ok(fight.barrierOpen);
    assert.ok(HueyFight.underBarrier(tile(44, 7)));
    assert.equal(fight.headHit(50), 50);
});

test("at half health she shields and the western tail rises, slams and becomes attackable", () => {
    const { fight, run, breakBodies } = setup(tile(40, 20));
    run(2);
    breakBodies();
    fight.headHit(HEAD_HITPOINTS - SHIELD_AT);
    assert.equal(fight.phase, "tail");
    assert.equal(fight.headHit(100), 0, "shielded");
    const tail = fight.tail!;
    assert.ok(sameTile(tail.npc.tile, TAIL_TILES.west));
    assert.equal(fight.tailHit(10, false), 0, "still rising");
    run(TAIL_SLAM);
    assert.ok(fight.wave, "slammed");
    run(TAIL_RISE - TAIL_SLAM);
    assert.ok(tail.targetable);
    assert.equal(fight.tailHit(30, false), TAIL_CAP);
    assert.equal(fight.tailHit(30, true), TAIL_CRUSH_CAP);
    assert.equal(fight.tailHit(0, false), 0, "a miss without crush as your best bonus deals nothing");
    assert.equal(fight.tailHit(0, true), 1, "with crush as your best bonus a miss still chips 1");
});

test("defence drains stop 5 levels below her 125", () => {
    assert.equal(drainedDefence(DEFENCE), DEFENCE);
    assert.equal(drainedDefence(DEFENCE - 3), DEFENCE - 3);
    assert.equal(drainedDefence(DEFENCE - 40), DEFENCE - MAX_DEFENCE_DRAIN);
    assert.equal(DEFENCE - MAX_DEFENCE_DRAIN, 120);
});

test("the tail swaps sides about every 20 seconds", () => {
    const { fight, run, breakBodies } = setup(tile(40, 20));
    run(2);
    breakBodies();
    fight.headHit(HEAD_HITPOINTS - SHIELD_AT);
    run(TAIL_SWAP_EVERY - TAIL_SINK);
    assert.equal(fight.tail!.state, "sinking");
    assert.equal(fight.tailHit(10, false), 0);
    run(TAIL_SINK);
    assert.equal(fight.tail!.side, "east");
    assert.ok(sameTile(fight.tail!.npc.tile, TAIL_TILES.east));
});

test("the shockwave rolls out a tile a tick: stand still and it hits, step onto it and it passes", () => {
    const at = tile(40, 19);
    const d = boxDistance(TAIL_TILES.west, 5, at);
    assert.equal(d, 6);

    const still = setup(at);
    still.run(2);
    still.breakBodies();
    still.fight.headHit(HEAD_HITPOINTS - SHIELD_AT);
    const slamAt = still.fight.ticks + TAIL_SLAM;
    still.runTo(slamAt + d);
    assert.equal(still.fight.waveHits, 1);
    assert.ok(still.hits().some((h) => h >= 20 && h <= 25));

    const dodge = setup(at);
    dodge.run(2);
    dodge.breakBodies();
    dodge.fight.headHit(HEAD_HITPOINTS - SHIELD_AT);
    dodge.runTo(slamAt + d - 1);
    assert.equal(dodge.fight.wave!.radius, d - 1);
    dodge.player.tile = tile(39, 19);
    dodge.runTo(slamAt + WAVE_PASS);
    assert.equal(dodge.fight.waveHits, 0);
});

const WAVE_PASS = 18;

test("the wiki safespots in front of her never take the wave", () => {
    for (const spot of SAFESPOTS) {
        const s = setup(spot);
        s.run(2);
        s.breakBodies();
        s.fight.headHit(HEAD_HITPOINTS - SHIELD_AT);
        s.run(TAIL_SLAM + WAVE_PASS);
        assert.equal(s.fight.waveHits, 0);
    }
});

test("breaking the tail drops the shield: faster attacks, a wave every 25 ticks, then the knockout", () => {
    const { fight, run, breakBodies, attacks } = setup(tile(40, 24));
    run(2);
    breakBodies();
    fight.headHit(HEAD_HITPOINTS - SHIELD_AT);
    run(TAIL_RISE);
    while (fight.tail!.npc.hp > 0) fight.tailHit(9, true);
    assert.equal(fight.phase, "final");
    assert.ok(fight.tail!.broken);
    const from = fight.ticks;
    run(FINAL_WAVE_EVERY + TAIL_SLAM + 1);
    const late = attacks.filter((a) => a.at > from + FINAL_ATTACK_EVERY).map((a) => a.at);
    for (let i = 1; i < late.length; i++) assert.equal(late[i] - late[i - 1], FINAL_ATTACK_EVERY);
    assert.ok(fight.wave || fight.waveHits > 0, "the broken tail slams again");
    assert.equal(fight.headHit(5000), SHIELD_AT);
    run(1);
    assert.ok(fight.dead);
});

test("practice runs can start at a later phase", () => {
    const head = setup();
    head.fight.skipTo("head");
    assert.equal(head.fight.phase, "head");
    assert.ok(head.fight.barrierOpen);
    assert.equal(head.fight.bodiesLeft, 0);
    const tail = setup();
    tail.fight.skipTo("tail");
    assert.equal(tail.fight.phase, "tail");
    assert.equal(tail.fight.head.hp, SHIELD_AT);
    assert.equal(tail.fight.tail!.side, "west");
    const final = setup();
    final.fight.skipTo("final");
    assert.equal(final.fight.phase, "final");
    assert.ok(final.fight.tail!.broken);
    final.run(FINAL_WAVE_EVERY + TAIL_SLAM + 1);
    const slams = final.events.filter((e) => e.kind === "message" && e.text === "The tail slams the ground!");
    assert.equal(slams.length, 1, "the broken tail slams 25 ticks in");
});
