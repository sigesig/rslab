import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, tile, tileKey, translate } from "../src/core/tile.js";
import {
    ARENA,
    BOSS_SW,
    Shot,
    TORNADO_SPAWNS,
    directionTowards,
    firstBeam,
    onSpoke,
    turnBeam,
    ENRAGE_FRACTION,
    HINTS,
    LeviathanFight,
    LeviathanMode,
    MESSAGES,
    PATHFINDER_CORNERS,
    PLAYER_START,
    SIZE,
    VOLLEYS,
    lineOfSight,
    orbTicks,
} from "../src/bosses/leviathan/leviathan.js";
import { BEAM_TILES, PLATFORM, sectionsApart } from "../src/bosses/leviathan/platform.js";

/** The pool in tests: a ring two tiles wide round the 7x7 boss. */
const pool = (t: Tile) => t.x >= BOSS_SW.x - 2 && t.x <= BOSS_SW.x + SIZE + 1 && t.z >= BOSS_SW.z - 2 && t.z <= BOSS_SW.z + SIZE + 1;
const open = (t: Tile) => PLATFORM.has(tileKey(t));

function setup(opts: { mode?: LeviathanMode; seed?: number; at?: Tile } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 5));
    const player = new SimPlayer("p", opts.at ?? PLAYER_START);
    const spots: string[] = [];
    const log: { tick: number; what: string }[] = [];
    const fight = new LeviathanFight(fx, opts.mode ?? "normal", open, pool, player, { bossSpot: (s) => spots.push(s), roll: (_s, max) => max });
    const messages: string[] = [];
    let hits = 0;
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            fight.tick();
            for (const e of fx.drain()) {
                if (e.kind === "message") messages.push(e.text);
                if (e.kind === "npc-anim") log.push({ tick: fight.ticks, what: e.seq });
                if (e.kind === "loc-add") log.push({ tick: fight.ticks, what: "rubble" });
                if (e.kind === "hit" && e.source) log.push({ tick: fight.ticks, what: e.source });
                if (e.kind === "hit") hits += e.damage;
                if (e.kind === "teleport") player.tile = e.to;
            }
        }
    };
    /** Ticks something happened on: an animation's name ending, a damage source or rubble landing. */
    const at = (what: string) => log.filter((l) => l.what.endsWith(what)).map((l) => l.tick);
    return { fx, player, fight, run, messages, spots, at, hits: () => hits };
}

/** An attack that leaves and lands now. */
const FRONT: Shot = { stunned: false, wound: false, special: false, aura: false };

test("it rises a few ticks in and its first volley uses ranged and magic orbs every 3 ticks", () => {
    const { fight, run, spots } = setup();
    run(2);
    assert.equal(fight.phase, "submerged");
    run(1);
    assert.equal(fight.phase, "fight");
    run(4);
    assert.equal(fight.volleys, 1);
    run(3 * VOLLEYS[0].shots);
    const launches = spots.filter((s) => s.includes("projectile_spotanim"));
    assert.equal(launches.length, VOLLEYS[0].shots);
    assert.ok(launches.every((s) => !s.includes("melee")));
    assert.equal(fight.stage, 1);
});

test("an orb lands on impact and never misses: the right prayer then blocks it, the wrong one doesn't", () => {
    const { fight, run } = setup({ seed: 9 });
    run(3 + 4 + orbTicks(VOLLEYS[0].travel));
    assert.equal(fight.orbsLanded, 1);
    assert.ok(fight.taken.orb === 24 || fight.taken.orb === 32);
    const prayed = setup({ seed: 9 });
    prayed.player.overhead = fight.taken.orb === 24 ? "missiles" : "magic";
    prayed.run(3 + 4 + orbTicks(VOLLEYS[0].travel));
    assert.equal(prayed.fight.orbsBlocked, 1);
    assert.equal(prayed.fight.taken.orb, 0);
});

test("volleys speed up: orbs land 5, 5, 4, 3, 3, 2 and 1 ticks after they leave", () => {
    assert.deepEqual(
        VOLLEYS.map((v) => v.interval),
        [3, 2, 2, 1, 1, 1, 1],
    );
    assert.deepEqual(
        VOLLEYS.map((v) => v.allStyles),
        [false, false, true, false, true, true, true],
    );
    assert.deepEqual(
        VOLLEYS.map((v) => orbTicks(v.travel)),
        [5, 5, 4, 3, 3, 2, 1],
    );
});

test("a roar comes an interval after the last orb, chips 4-7 a tick later, and the next volley 5 ticks after (6 after an orb a tick)", () => {
    for (const [stage, recovery] of [
        [0, 5],
        [3, 6],
    ]) {
        const { fight, player, run, at } = setup({ seed: 3 });
        fight.stage = stage;
        player.hp = 5000;
        const volley = VOLLEYS[stage];
        run(7);
        const roars = 7 + volley.shots * volley.interval;
        run(roars - 7);
        assert.equal(fight.rubble.size, 0);
        run(1);
        assert.deepEqual(at("chip"), [roars + 1]);
        assert.ok(fight.taken.chip >= 4 && fight.taken.chip <= 7);
        run(recovery - 2);
        assert.equal(fight.volleys, 1);
        run(1);
        assert.equal(fight.volleys, 2);
        assert.equal(at("projectile_start_01").at(-1), roars + recovery);
    }
});

test("the first roar's lasting boulders tell which special comes first", () => {
    const { fight, run } = setup({ seed: 21 });
    run(3 + 4 + 3 * VOLLEYS[0].shots + 10);
    const first = fight.nextSpecial!;
    assert.ok(first === "lightning" || first === "smoke");
    for (const hint of HINTS[first]) {
        const near = [...fight.rubble.values()].some((r) => Math.max(Math.abs(r.loc.tile.x - hint.x), Math.abs(r.loc.tile.z - hint.z)) <= 1);
        assert.ok(near, `rubble near ${tileKey(hint)}`);
    }
});

test("a lasting rock lands 7 ticks after the roar where you stood; staying there it hits you and pushes you south-west", () => {
    const from = tile(26, 40);
    const { fight, player, run, at } = setup({ at: from, seed: 4 });
    player.hp = 5000;
    const roars = 3 + 4 + 3 * VOLLEYS[0].shots;
    run(roars + 6);
    assert.ok(!fight.rubble.has(tileKey(from)));
    run(1);
    assert.ok(fight.rubble.has(tileKey(from)));
    assert.equal(at("rubble")[0], roars + 7);
    assert.equal(tileKey(player.tile), tileKey(tile(25, 39)));
});

test("a stunned Leviathan: 10 a hit at most, except at the wound three sections round, which starts a special", () => {
    const { fight, player, run, messages } = setup({ seed: 2, at: tile(24, 36) });
    assert.equal(fight.shadowSpell(), false, "no stun before the first volley");
    run(3 + 4 + 2);
    assert.equal(fight.shadowSpell(), true);
    assert.equal(fight.stunned, true);
    assert.equal(fight.hitBoss(50, "ranged", 50, FRONT), 50, "an arrow that left before the stun lands in full");
    assert.equal(fight.hitBoss(50, "ranged", 50), 10, "front hits are capped at 10");
    player.tile = tile(33, 27);
    assert.ok(!fight.behind(), "two sections round isn't behind it");
    player.tile = tile(43, 36);
    assert.ok(fight.behind());
    const dealt = fight.hitBoss(0, "ranged", 60);
    assert.ok(dealt >= 39 && dealt <= 60, "ranged at the wound rolls from 65% of the max");
    assert.equal(fight.stunned, false);
    assert.ok(fight.special !== null);
    run(2);
    assert.ok(messages.includes(MESSAGES.stun));
    assert.ok(messages.includes(MESSAGES.weakSpot));
    assert.ok(messages.includes(MESSAGES.lightning) || messages.includes(MESSAGES.smoke));
    assert.equal(fight.hitBoss(30, "ranged", 60), 20, "specials take a third off");
    assert.equal(fight.hitBoss(30, "ranged", 60, FRONT), 30, "but not off an arrow thrown before");
});

test("an unanswered stun wears off after 15 ticks (8 awakened) and the volley goes on where it stopped", () => {
    for (const [mode, ticks] of [
        ["normal", 15],
        ["awakened", 8],
    ] as const) {
        const { fight, run, at } = setup({ mode, seed: 2 });
        run(3 + 4 + 2);
        const orbs = at("projectile_start_01").length;
        fight.shadowSpell();
        run(ticks - 1);
        assert.equal(fight.stunned, true);
        run(1);
        assert.equal(fight.stunned, false);
        assert.equal(at("projectile_start_01").length, orbs, "it stays still for the last tick the wound can be hit");
        run(3);
        assert.equal(fight.volleys, 1);
        assert.equal(at("projectile_start_01").length, orbs + 1);
    }
});

test("it holds still while an attack at its wound is in flight", () => {
    const { fight, player, run, at } = setup({ mode: "awakened", seed: 2, at: tile(24, 36) });
    run(3 + 4 + 2);
    fight.shadowSpell();
    run(9);
    player.tile = tile(43, 36);
    const shot = fight.launch();
    assert.ok(shot.wound);
    const orbs = at("projectile_start_01").length;
    run(4);
    assert.equal(at("projectile_start_01").length, orbs);
    fight.hitBoss(20, "ranged", 40, shot);
    assert.ok(fight.special !== null);
});

test("a weak-spot hit sends the volleys back to the second on the list, then the third", () => {
    const { fight, player, run } = setup({ seed: 2, at: tile(24, 36) });
    run(3);
    fight.stage = 5;
    run(4 + 1);
    fight.shadowSpell();
    player.tile = tile(43, 36);
    fight.hitBoss(10, "ranged", 40);
    assert.equal(fight.stage, 1);
    fight.stage = 6;
    run(80);
    while (fight.special !== null) run(1);
    run(20);
    player.tile = tile(24, 36);
    assert.ok(fight.shadowSpell());
    player.tile = tile(43, 36);
    fight.hitBoss(10, "ranged", 40);
    assert.equal(fight.stage, 2);
});

test("the lightning beam points 20 ways, turns a step a tick after you and throws orbs on every fourth", () => {
    assert.equal(Object.keys(BEAM_TILES).length, 20);
    assert.deepEqual([firstBeam(11), firstBeam(45), firstBeam(129)], [351, 27, 117]);
    assert.equal(turnBeam(9, tile(43, 36)), 27);
    assert.equal(turnBeam(9, tile(24, 36)), 351);
    assert.equal(turnBeam(81, tile(43, 36)), 99, "exactly half a step away still turns");
    assert.equal(turnBeam(45, tile(40, 43)), 45);
    assert.deepEqual([9, 81, 153, 225, 297, 27, 351].map(onSpoke), [true, true, true, true, true, false, false]);
});

test("eight sections round the pool", () => {
    assert.equal(sectionsApart(tile(24, 36), tile(43, 36)), 4);
    assert.equal(sectionsApart(tile(24, 36), tile(33, 43)), 2);
    assert.equal(sectionsApart(tile(24, 36), tile(41, 42)), 3);
});

test("lightning: it spins up 3 ticks after the wound, beams from 7 to 41, ends on 42 and fires again on 48", () => {
    const { fight, player, run, at } = setup({ seed: 3, at: tile(24, 36) });
    player.hp = 50_000;
    run(3 + 4 + 1);
    fight.nextSpecial = "lightning";
    fight.shadowSpell();
    player.tile = tile(43, 36);
    fight.hitBoss(1, "ranged", 30);
    const wound = fight.ticks;
    player.tile = tile(42, 36);
    assert.equal(fight.special, "lightning");
    const lit: number[] = [];
    for (let i = 0; i < 47; i++) {
        run(1);
        if (fight.beaming) lit.push(fight.ticks - wound);
    }
    assert.deepEqual([lit[0], lit.at(-1), lit.length], [7, 41, 35]);
    assert.deepEqual([at("360_start")[0] - wound, at("360_end")[0] - wound], [3, 42]);
    assert.ok(fight.taken.lightning >= 18 * 20, "standing still in the beam hurts every tick");
    const volleys = fight.volleys;
    run(1);
    assert.equal(fight.volleys, volleys + 1);
});

test("smoke blast: ten spits from tick 4, the blast on 16, the next volley on 24; rubble shields you", () => {
    for (const shielded of [true, false]) {
        const { fight, player, run, at } = setup({ seed: 8, at: tile(43, 36) });
        player.hp = 50_000;
        run(3 + 4 + 1);
        fight.nextSpecial = "smoke";
        fight.shadowSpell();
        player.tile = tile(24, 36);
        fight.hitBoss(1, "ranged", 30);
        const wound = fight.ticks;
        assert.equal(fight.special, "smoke");
        if (shielded) for (let z = 33; z <= 39; z++) fight.rubble.set(tileKey(tile(26, z)), { loc: { id: 1000 + z, type: "loc.leviathan_rubble", tile: tile(26, z) }, angle: 0 });
        assert.equal(fight.seen(tile(24, 36)), !shielded);
        const already = new Set(fight.rubble.keys());
        for (let i = 1; i < 16; i++) {
            player.tile = tile(24, 34 + 2 * (i % 3));
            run(1);
        }
        const spat = [...fight.rubble.keys()].filter((k) => !already.has(k));
        assert.ok(spat.length === 3, "one rock a tile however often it spits there");
        player.tile = tile(24, 35);
        assert.equal(fight.taken.smoke, 0);
        run(1);
        assert.equal(fight.taken.smoke > 0, !shielded);
        assert.equal(at("explosion_start")[0] - wound, 13);
        run(1);
        assert.equal(fight.special, null);
        const volleys = fight.volleys;
        run(6);
        assert.equal(fight.volleys, volleys);
        run(1);
        assert.equal(fight.volleys, volleys + 1);
    }
});

test("line of sight from the 7x7 boss is blocked by rubble on the ray", () => {
    const rubble = new Set([tileKey(tile(28, 36))]);
    assert.equal(lineOfSight(BOSS_SW, SIZE, tile(24, 36), (t) => rubble.has(tileKey(t))), false);
    assert.equal(lineOfSight(BOSS_SW, SIZE, tile(24, 30), (t) => rubble.has(tileKey(t))), true);
});

test("it enrages on its next action at a fifth of its hitpoints; the pathfinder comes 3 ticks after the roar and walks 3 later", () => {
    const { fight, player, run, messages, at } = setup({ seed: 6, at: tile(27, 43) });
    player.hp = 50_000;
    run(3);
    fight.hitBoss(fight.boss.maxHp - Math.floor(fight.boss.maxHp * ENRAGE_FRACTION), "ranged", 50, FRONT);
    run(4);
    assert.equal(fight.phase, "enraged");
    run(3);
    assert.ok(fight.pathfinder);
    assert.deepEqual(fight.pathfinder!.npc.tile, PATHFINDER_CORNERS[0]);
    assert.ok(messages.includes(MESSAGES.enrage));
    assert.ok(fight.inAura(tile(25, 40)), "aura reaches a tile past its 3x3");
    assert.ok(!fight.inAura(tile(24, 40)));
    run(2);
    assert.equal(at("projectile_start_01")[0], 7 + 5, "its first orb 5 ticks after the roar");
    assert.deepEqual(fight.pathfinder!.npc.tile, PATHFINDER_CORNERS[0]);
    run(1);
    assert.equal(fight.pathfinder!.npc.tile.x, PATHFINDER_CORNERS[0].x + 1);
    player.tile = translate(fight.pathfinder!.npc.tile, 1, 1);
    const dealt = fight.hitBoss(0, "ranged", 50);
    assert.ok(dealt >= 10 && dealt <= 50, "inside the aura ranged rolls from a fifth of the max");
    assert.equal(fight.hitBoss(15, "magic", 50), 30, "magic doubles");
});

test("a lasting rock within two tiles of the corner's middle sends the pathfinder to the next one", () => {
    const { fight, run } = setup({ seed: 6, at: tile(41, 30) });
    run(3);
    fight.rubble.set(tileKey(tile(25, 41)), { loc: { id: 900, type: "loc.leviathan_rubble", tile: tile(25, 41) }, angle: 0 });
    fight.hitBoss(fight.boss.maxHp - 100, "ranged", 50, FRONT);
    run(8);
    assert.deepEqual(fight.pathfinder!.npc.tile, PATHFINDER_CORNERS[1]);
});

test("enraged orbs come every 2 ticks (1 awakened) and pierce prayer outside the aura once the pathfinder is up", () => {
    for (const mode of ["normal", "awakened"] as const) {
        const { fight, player, run, spots } = setup({ mode, seed: 6, at: tile(42, 28) });
        player.hp = 50_000;
        run(3);
        fight.hitBoss(fight.boss.maxHp - 100, "ranged", 50, FRONT);
        run(14);
        const before = spots.filter((s) => s.includes("projectile_spotanim")).length;
        run(10);
        assert.equal(spots.filter((s) => s.includes("projectile_spotanim")).length - before, mode === "awakened" ? 10 : 5);
        player.overhead = "magic";
        assert.ok(fight.taken.orb > 0, "outside the aura some damage gets through");
    }
});

test("awakened: half hitpoints brings a tornado that only catches you standing still, hits a tick later and waits 7", () => {
    const { fight, player, run, at } = setup({ mode: "awakened", seed: 12, at: tile(41, 28) });
    player.hp = 50_000;
    run(3);
    fight.hitBoss(1400, "ranged", 50, FRONT);
    run(1);
    assert.ok(TORNADO_SPAWNS.some((t) => tileKey(t) === tileKey(fight.tornado!.tile)));
    let caught = 0;
    for (let i = 0; i < 60 && at("tornado").length === 0; i++) {
        run(1);
        if (!caught && tileKey(fight.tornado!.tile) === tileKey(player.tile)) caught = fight.ticks;
    }
    assert.deepEqual(at("tornado"), [caught + 1]);
    assert.ok(fight.taken.tornado >= 40 && fight.taken.tornado <= 50);
    const held = tileKey(fight.tornado!.tile);
    player.tile = translate(player.tile, 0, 3);
    run(6);
    assert.equal(tileKey(fight.tornado!.tile), held);
    assert.ok(fight.tornadoHidden);
    run(1);
    assert.notEqual(tileKey(fight.tornado!.tile), held);
    assert.deepEqual(directionTowards(tile(0, 0), tile(4, 2)), { dx: 1, dz: 0 });
    assert.deepEqual(directionTowards(tile(0, 0), tile(2, 4)), { dx: 1, dz: 1 });
});

test("killing it clears the rubble", () => {
    const { fight, run } = setup({ seed: 6 });
    run(3 + 4 + 3 * VOLLEYS[0].shots + 10);
    assert.ok(fight.rubble.size > 0);
    fight.hitBoss(fight.boss.maxHp, "ranged", 1000);
    assert.ok(fight.dead);
    run(8);
    assert.equal(fight.rubble.size, 0);
});

test("arena box covers the platform", () => {
    assert.ok(ARENA.minX <= PLAYER_START.x);
});

test("a wound hit that takes it to a fifth enrages it instead of starting the special", () => {
    const { fight, player, run, at } = setup({ seed: 2, at: tile(24, 36) });
    player.hp = 50_000;
    run(3 + 4 + 2);
    assert.equal(fight.shadowSpell(), true);
    fight.boss.hp = Math.floor(fight.boss.maxHp * ENRAGE_FRACTION) + 5;
    player.tile = tile(43, 36);
    fight.hitBoss(10, "ranged", 50);
    const wound = fight.ticks;
    assert.equal(fight.phase, "enraged");
    assert.equal(fight.special, null);
    run(4);
    assert.ok(fight.pathfinder, "the pathfinder 4 ticks after the wound");
    assert.deepEqual(at("chip"), [wound + 2]);
    run(2);
    assert.equal(at("projectile_start_01").at(-1), wound + 6);
});
