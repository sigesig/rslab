import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { tile } from "../src/core/tile.js";
import { BABA_TILE, BabaFight, FIRST_ATTACK, LANES, PLAYER_START, ROW_X, SARCOPHAGI, THROW_DELAY, THROW_LANDS, TOP_ZONE_X, WALL_X } from "../src/toa/rooms/baba.js";
import { ToaScaling } from "../src/toa/scaling.js";

function setup(opts: { path?: number; invocations?: string[]; seed?: number } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 5));
    const player = new SimPlayer("p", PLAYER_START);
    const active = new Set(opts.invocations ?? []);
    const swings: number[] = [];
    const anims: string[] = [];
    const fight = new BabaFight(fx, new ToaScaling(0, opts.path ?? 0), (k) => active.has(k), () => true, player, {
        melee: (max) => swings.push(max),
        knock: (seq) => anims.push(seq),
    });
    const events: FxEvent[] = [];
    const run = (n: number, beside = false) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            fight.tick();
            fight.attackTurn(beside);
            events.push(...fx.drain());
        }
    };
    const hits = () => events.flatMap((e) => (e.kind === "hit" ? [e.damage] : []));
    fight.start();
    return { fx, fight, player, run, events, swings, anims, hits };
}

test("first swing 7 ticks in, every 6 after, max 24", () => {
    const { run, swings } = setup();
    run(FIRST_ATTACK - 1, true);
    assert.equal(swings.length, 0);
    run(1, true);
    assert.deepEqual(swings, [24]);
    run(6, true);
    assert.equal(swings.length, 2);
});

test("the first special is a rockfall: one rock on the player, two piles at the edges, then a throw", () => {
    const { fight, run, player, hits, events } = setup();
    player.tile = tile(30, 32);
    run(FIRST_ATTACK, true);
    run(6, true);
    const marks = events.filter((e) => e.kind === "spot" && e.spot === "spotanim.toa_baba_rock_fall");
    assert.equal(marks.length, 3);
    run(7);
    assert.equal(fight.rubble.length, 2);
    assert.ok(hits().length >= 1, "the rock lands on the player who stood still");
    assert.ok(fight.throwAt > 0);
    const before = hits().length;
    player.tile = tile(24, 32);
    run(THROW_DELAY);
    run(THROW_LANDS + 1);
    assert.ok(events.some((e) => e.kind === "message" && e.text.includes("throws a large boulder")));
    assert.equal(hits().length, before + 1);
    assert.equal(hits()[hits().length - 1], 24, "no cover: the full 24");
});

test("cover beside a rubble pile takes the throw, and breaking it brings another rockfall", () => {
    const { fight, run, player, hits } = setup();
    fight.spawnRubble(tile(30, 32));
    fight.throwAt = fight.ticks + 1;
    fight.nextAttack = fight.ticks + 1;
    player.tile = tile(28, 32);
    run(1, false);
    const before = hits().length;
    run(THROW_LANDS + 1);
    assert.equal(hits().length, before);
    assert.equal(fight.rubble.length, 0);
    assert.ok(fight.throwAt > 0, "a new rockfall set up the next throw");
});

test("a sarcophagus or baboon next to the player also takes the throw", () => {
    const { fight, run, player, hits } = setup();
    const sarc = fight.sarcophagi[0];
    player.tile = tile(sarc.tile.x, sarc.tile.z + 1);
    fight.throwAt = fight.ticks + 1;
    fight.nextAttack = fight.ticks + 1;
    run(THROW_LANDS + 2);
    assert.equal(hits().length, 0);
    assert.equal(sarc.npc.hp, 30);
});

test("shockwave rings: a 5x5 square less its corners, damage falling off by ring", () => {
    const rings = BabaFight.rings(tile(30, 30), 2);
    assert.deepEqual(rings.map((r) => r.length), [1, 8, 4]);
    const { fight, run, player, hits } = setup();
    player.tile = tile(30, 30);
    fight.shockwave(tile(30, 30), 2, 5);
    run(7);
    assert.equal(hits().length, 1);
    assert.ok(hits()[0] >= 17 && hits()[0] <= 22);
    player.tile = tile(32, 30);
    fight.shockwave(tile(30, 30), 2, 5);
    run(7);
    assert.ok(hits()[1] >= 13 && hits()[1] <= 18, `ring 2: ${hits()[1]}`);
});

test("standing under her for two ticks brings a stomp", () => {
    const { fight, run, player, events } = setup();
    player.tile = tile(BABA_TILE.x + 2, BABA_TILE.z + 2);
    run(2);
    assert.ok(fight.busyUntil > fight.ticks);
    assert.ok(events.some((e) => e.kind === "spot" && e.spot === "spotanim.gargboss_debris_shadow_150"));
});

test("she can't die before her rolls; at 66% she knocks the player back and rolls boulders", () => {
    const { fight, run, player, anims } = setup();
    run(FIRST_ATTACK);
    assert.equal(fight.hitBaba(9999, "ranged", player.tile), fight.baba.maxHp - 1);
    assert.equal(fight.baba.hp, 1);
    run(1);
    assert.equal(fight.phase, "rolling");
    player.tile = tile(30, 36);
    run(5);
    assert.equal(player.tile.x, WALL_X);
    assert.ok(anims.includes("seq.human_troll_flyback_merge"));
    run(4);
    assert.equal(fight.boulders.length, LANES);
    const cracked = fight.boulders.filter((b) => b.cracked);
    assert.equal(cracked.length, 1);
    const lane = (cracked[0].npc.tile.z - 25) / 3;
    assert.ok(lane >= 1 && lane <= 3, "the first cracked boulder is in the middle three lanes");
    assert.ok(fight.boulders[0].npc.tile.x < ROW_X, "rolling west");
    assert.equal(fight.boulders[0].npc.maxHp, 25);
    assert.equal(fight.hitBoulder(cracked[0].npc, 1, "ranged"), 25, "ranged on the cracked one always destroys it");
});

test("a boulder that reaches the player knocks them back four tiles", () => {
    const { fight, run, player, hits, anims } = setup();
    fight.spawnRow(2);
    player.tile = tile(35, 26);
    run(3);
    assert.equal(player.tile.x, 31);
    assert.ok(anims.includes("seq.human_knockdown"));
    run(1);
    assert.ok(hits().length === 1 && hits()[0] >= 14 && hits()[0] <= 18);
});

test("a melee hit from the top ends the roll early; after two rolls she can die", () => {
    const { fight, run, player } = setup();
    run(FIRST_ATTACK);
    fight.hitBaba(9999, "ranged", player.tile);
    run(10);
    assert.equal(fight.phase, "rolling");
    fight.baba.hp = fight.baba.maxHp;
    fight.hitBaba(1, "melee", tile(TOP_ZONE_X, 32));
    run(2);
    assert.equal(fight.phase, "normal_2");
    fight.hitBaba(9999, "ranged", player.tile);
    run(1);
    assert.equal(fight.phase, "rolling");
    run(10);
    fight.baba.hp = fight.baba.maxHp;
    fight.hitBaba(1, "melee", tile(TOP_ZONE_X, 32));
    run(2);
    assert.equal(fight.phase, "final");
    assert.equal(fight.form, "npc.toa_baba_coffin");
    fight.hitBaba(9999, "ranged", player.tile);
    assert.equal(fight.dead, true);
});

test("without melee the roll lasts ten rows", () => {
    const { fight, run } = setup({ seed: 9 });
    run(FIRST_ATTACK);
    fight.hitBaba(9999, "ranged", PLAYER_START);
    fight.baba.hp = Math.floor(fight.baba.maxHp / 2);
    run(1);
    let rows = 0;
    for (let i = 0; i < 120 && fight.rolling; i++) {
        const before = fight.boulders.length;
        run(1);
        if (fight.boulders.length > before) rows++;
    }
    assert.equal(rows, 10);
    assert.equal(fight.phase, "normal_2");
});

test("Mind the Gap: the scream throws a player in the middle rows into the pit", () => {
    const { fight, run, player } = setup({ invocations: ["mind_the_gap"] });
    run(FIRST_ATTACK);
    fight.hitBaba(9999, "ranged", player.tile);
    player.tile = tile(30, 32);
    run(10);
    assert.equal(player.alive, false);
});

test("discharge: one baboon solo, any hit kills it; a raided sarcophagus opens and blasts ahead", () => {
    const { fight, run, player, hits } = setup({ seed: 11 });
    fight.discharge();
    assert.equal(fight.baboons.length, 1);
    const b = fight.baboons[0];
    const sarc = fight.sarcophagi.find((s) => s.tile.z === SARCOPHAGI[0].z)!;
    b.npc.tile = tile(sarc.tile.x + 1, sarc.tile.z + 1);
    b.raiding = sarc;
    player.tile = tile(sarc.tile.x, sarc.tile.z + 3);
    for (let i = 0; i < 40 && sarc.openedAt < 0; i++) {
        b.raiding = sarc;
        run(1);
    }
    assert.ok(sarc.openedAt >= 0, "three bashes of 20 open it");
    run(4);
    assert.ok(hits().some((d) => d >= 8 && d <= 9), "energy blast in front of it");
    assert.equal(fight.hitBaboon(b.npc), 10);
    assert.equal(b.npc.alive, false);
});

test("boulders gain hitpoints every two path levels: 25, 27, 31", () => {
    for (const [path, hp] of [[0, 25], [2, 27], [4, 31]] as const) {
        const { fight } = setup({ path });
        fight.spawnRow(2);
        assert.equal(fight.boulders[0].npc.maxHp, hp);
    }
});
