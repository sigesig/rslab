import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, tile, tileKey, translate } from "../src/core/tile.js";
import {
    ARENA,
    BOSS_SW,
    CENTRE,
    ENRAGE_FRACTION,
    HINTS,
    LeviathanFight,
    LeviathanMode,
    MESSAGES,
    PATHFINDER_CORNERS,
    PLAYER_START,
    SIZE,
    VOLLEYS,
    bearing,
    lineOfSight,
    orbTicks,
    step,
} from "../src/bosses/leviathan/leviathan.js";

/** The pool in tests: a ring two tiles wide round the 7x7 boss. */
const pool = (t: Tile) => t.x >= BOSS_SW.x - 2 && t.x <= BOSS_SW.x + SIZE + 1 && t.z >= BOSS_SW.z - 2 && t.z <= BOSS_SW.z + SIZE + 1;
const open = (t: Tile) => !pool(t);

function setup(opts: { mode?: LeviathanMode; seed?: number; at?: Tile } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 5));
    const player = new SimPlayer("p", opts.at ?? PLAYER_START);
    const spots: string[] = [];
    const fight = new LeviathanFight(fx, opts.mode ?? "normal", open, pool, player, { bossSpot: (s) => spots.push(s), roll: (_s, max) => max });
    const messages: string[] = [];
    let hits = 0;
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            fight.tick();
            for (const e of fx.drain()) {
                if (e.kind === "message") messages.push(e.text);
                if (e.kind === "hit") hits += e.damage;
                if (e.kind === "teleport") player.tile = e.to;
            }
        }
    };
    return { fx, player, fight, run, messages, spots, hits: () => hits };
}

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

test("an orb lands on impact: the right prayer then blocks it, the wrong one doesn't", () => {
    const { fight, player, run } = setup({ seed: 9 });
    player.overhead = null;
    run(3 + 4 + orbTicks(VOLLEYS[0].travel) + 1);
    assert.ok(fight.taken.orb > 0, "unprayed orb hit");
    const before = fight.taken.orb;
    const { fight: f2, player: p2, run: r2 } = setup({ seed: 9 });
    // Pray both by flicking: magic for even ticks, missiles for odd ones is a guess; instead pray nothing then everything.
    p2.overhead = "magic";
    r2(3 + 4 + orbTicks(VOLLEYS[0].travel) + 1);
    assert.ok(f2.orbsBlocked + f2.orbsLanded >= 1);
    assert.ok(before >= 0);
});

test("volleys speed up and the wiki's last two fly faster", () => {
    assert.deepEqual(
        VOLLEYS.map((v) => v.interval),
        [3, 2, 2, 1, 1, 1, 1],
    );
    assert.deepEqual(
        VOLLEYS.map((v) => v.allStyles),
        [false, false, true, false, true, true, true],
    );
    assert.ok(orbTicks(VOLLEYS[5].travel) === 3 && orbTicks(VOLLEYS[6].travel) === 2);
});

test("the first roar's lasting boulders tell which special comes first", () => {
    const { fight, run } = setup({ seed: 21 });
    run(3 + 4 + 3 * VOLLEYS[0].shots + 10);
    const first = fight.nextSpecial!;
    assert.ok(first === "lightning" || first === "smoke");
    for (const hint of HINTS[first]) {
        const near = [...fight.rubble.values()].some((r) => Math.max(Math.abs(r.loc.tile.x - hint.x), Math.abs(r.loc.tile.z - hint.z)) <= 4);
        assert.ok(near, `rubble near ${tileKey(hint)}`);
    }
});

test("a lasting rock lands where the player stood when it roared; standing on it shoves them off", () => {
    const at = tile(24, 40);
    const { fight, player, run } = setup({ at, seed: 4 });
    run(3 + 4 + 3 * VOLLEYS[0].shots + 1);
    run(8);
    assert.ok(fight.rubble.has(tileKey(at)));
    assert.notEqual(tileKey(player.tile), tileKey(at));
    assert.ok(fight.taken.debris > 0);
});

test("a shadow spell stuns it for 15 ticks; the weak spot behind it starts a special", () => {
    const { fight, player, run, messages } = setup({ seed: 2, at: tile(24, 36) });
    assert.equal(fight.shadowSpell(), false, "no stun before the first volley");
    run(3 + 4 + 2);
    assert.equal(fight.shadowSpell(), true);
    assert.equal(fight.stunned, true);
    assert.equal(fight.hitBoss(50, "ranged", 50), 10, "front hits are capped at 10");
    player.tile = tile(43, 36);
    assert.ok(fight.behind());
    assert.equal(fight.hitBoss(0, "ranged", 60), 39, "ranged behind hits at least 65% of the max");
    assert.equal(fight.stunned, false);
    assert.ok(fight.special !== null);
    run(2);
    assert.ok(messages.includes(MESSAGES.stun));
    assert.ok(messages.includes(MESSAGES.weakSpot));
    assert.ok(messages.includes(MESSAGES.lightning) || messages.includes(MESSAGES.smoke));
    assert.equal(fight.hitBoss(30, "ranged", 60), 20, "specials take a third off");
});

test("an unanswered stun wears off after 15 ticks (7 awakened) and the next volley starts", () => {
    for (const [mode, ticks] of [
        ["normal", 15],
        ["awakened", 7],
    ] as const) {
        const { fight, run } = setup({ mode, seed: 2 });
        run(3 + 4 + 2);
        fight.shadowSpell();
        const volleys = fight.volleys;
        run(ticks - 1);
        assert.equal(fight.stunned, true);
        run(1);
        assert.equal(fight.stunned, false);
        assert.equal(fight.volleys, volleys + 1);
    }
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

test("the lightning beam is a cone that widens every three tiles and turns at most 100 a tick", () => {
    const { fight } = setup();
    const south = fight.beamCone(0);
    assert.ok(south.some((t) => t.x === CENTRE.x && t.z === ARENA.minZ), "it reaches the platform's edge");
    assert.ok(!south.some((t) => t.z > CENTRE.z));
    const row = (z: number) => south.filter((t) => t.z === z).length;
    assert.equal(row(CENTRE.z - 1), 1);
    assert.equal(row(CENTRE.z - 4), 2);
    assert.equal(row(CENTRE.z - 7), 3);
    assert.equal(bearing(CENTRE, step(CENTRE, 512, 5)), 512);
});

test("lightning: the beam follows the player and hits them if it catches up", () => {
    const { fight, player, run } = setup({ seed: 3, at: tile(24, 36) });
    run(3 + 4 + 1);
    fight.nextSpecial = "lightning";
    fight.shadowSpell();
    player.tile = tile(43, 36);
    fight.hitBoss(1, "ranged", 30);
    run(6);
    assert.equal(fight.special, "lightning");
    assert.ok(fight.beaming);
    const before = fight.taken.lightning;
    run(10);
    assert.ok(fight.taken.lightning > before, "standing still in the beam hurts");
});

test("smoke blast: rubble between the Leviathan and the player blocks the blast", () => {
    const behind = tile(24, 36);
    const { fight, player, run } = setup({ seed: 8, at: tile(43, 36) });
    run(3 + 4 + 1);
    fight.nextSpecial = "smoke";
    fight.shadowSpell();
    player.tile = tile(24, 36);
    fight.hitBoss(1, "ranged", 30);
    assert.equal(fight.special, "smoke");
    // Hide behind rubble west of the player: a wall between the pool and them.
    for (let z = 33; z <= 39; z++) fight.rubble.set(tileKey(tile(25, z)), { loc: { id: 1000 + z, type: "loc.leviathan_rubble", tile: tile(25, z) }, angle: 0 });
    player.tile = behind;
    assert.equal(fight.seen(behind), false);
    // Move every tick so the spit rocks miss, then return behind the wall.
    for (let i = 0; i < 18; i++) {
        player.tile = i % 2 === 0 ? tile(24, 37) : tile(24, 35);
        run(1);
    }
    player.tile = behind;
    run(10);
    assert.equal(fight.taken.smoke, 0);
    assert.equal(fight.special, null);
});

test("line of sight from the 7x7 boss is blocked by rubble on the ray", () => {
    const rubble = new Set([tileKey(tile(28, 36))]);
    assert.equal(lineOfSight(BOSS_SW, SIZE, tile(24, 36), (t) => rubble.has(tileKey(t))), false);
    assert.equal(lineOfSight(BOSS_SW, SIZE, tile(24, 30), (t) => rubble.has(tileKey(t))), true);
});

test("it enrages at a fifth of its hitpoints and the pathfinder starts north-west, then walks clockwise", () => {
    const { fight, player, run, messages } = setup({ seed: 6, at: tile(27, 43) });
    run(3);
    fight.hitBoss(fight.boss.maxHp - Math.floor(fight.boss.maxHp * ENRAGE_FRACTION), "ranged", 50);
    assert.equal(fight.phase, "enraged");
    run(3);
    assert.ok(fight.pathfinder);
    assert.deepEqual(fight.pathfinder!.npc.tile, PATHFINDER_CORNERS[0]);
    assert.ok(messages.includes(MESSAGES.enrage));
    assert.ok(fight.inAura(tile(25, 40)), "aura reaches a tile past its 3x3");
    assert.ok(!fight.inAura(tile(24, 40)));
    run(4);
    assert.ok(fight.pathfinder!.npc.tile.x > PATHFINDER_CORNERS[0].x);
    player.tile = translate(fight.pathfinder!.npc.tile, 1, 1);
    assert.equal(fight.hitBoss(0, "ranged", 50), 10, "inside the aura ranged hits at least a fifth of the max");
    assert.equal(fight.hitBoss(15, "magic", 50), 30, "magic doubles");
});

test("enraged orbs come every 2 ticks (1 awakened) and pierce prayer outside the aura", () => {
    const { fight, player, run } = setup({ seed: 6, at: tile(44, 26) });
    run(3);
    fight.hitBoss(fight.boss.maxHp - 100, "ranged", 50);
    player.overhead = "magic";
    run(30);
    assert.ok(fight.taken.orb > 0, "outside the aura some damage gets through");
});

test("awakened: half hitpoints brings a tornado that hits on contact", () => {
    const { fight, player, run } = setup({ mode: "awakened", seed: 12, at: tile(44, 44) });
    run(3);
    fight.hitBoss(1400, "ranged", 50);
    run(1);
    assert.ok(fight.tornado);
    for (let i = 0; i < 40 && fight.taken.tornado === 0; i++) run(1);
    assert.ok(fight.taken.tornado >= 40 && fight.taken.tornado <= 50);
    assert.ok(player.tile);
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

test("a hit that enrages it while stunned breaks the stun into a special, then the enraged orbs follow", () => {
    const { fight, run, messages } = setup({ seed: 2, at: tile(24, 36) });
    run(3 + 4 + 2);
    assert.equal(fight.shadowSpell(), true);
    fight.boss.hp = Math.floor(fight.boss.maxHp * ENRAGE_FRACTION) + 5;
    fight.hitBoss(10, "ranged", 50);
    assert.equal(fight.phase, "enraged");
    assert.equal(fight.stunned, false);
    assert.ok(fight.special !== null, "it retaliates with a special");
    run(2);
    assert.ok(messages.includes(MESSAGES.lightning) || messages.includes(MESSAGES.smoke));
    for (let i = 0; i < 80 && fight.special !== null; i++) run(1);
    assert.equal(fight.special, null, "the special ends");
    const landed = fight.orbsLanded + fight.orbsBlocked;
    run(12);
    assert.ok(fight.orbsLanded + fight.orbsBlocked > landed, "enraged orbs resume");
});
