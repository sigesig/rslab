import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, chebyshev, tile, translate } from "../src/core/tile.js";
import {
    ATTACK_RATE,
    AttackRoll,
    FIRST_ATTACK,
    FLOOR_FIRST,
    HOME,
    HunllefFight,
    MESSAGES,
    Mode,
    OFF_PRAYER_SWITCH,
    OUTER_RING,
    PATTERNS,
    PLAYER_START,
    SAFE_TILES,
    TORNADO_LIFETIME,
    floorTiming,
    fromArena,
    inArena,
    maxHit,
    stageFor,
    toArena,
    tornadoDamage,
    under,
} from "../src/bosses/hunllef/hunllef.js";

function setup(opts: { mode?: Mode; seed?: number; at?: Tile; tiers?: number; roll?: AttackRoll } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 3));
    const player = new SimPlayer("p", opts.at ?? PLAYER_START);
    player.hp = 9999;
    const rolls: { style: string; max: number }[] = [];
    const roll: AttackRoll = opts.roll ?? ((style, max) => (rolls.push({ style, max }), 0));
    const fight = new HunllefFight(fx, opts.mode ?? "corrupted", player, () => opts.tiers ?? 0, roll);
    const events: FxEvent[] = [];
    const messages: string[] = [];
    const hits: number[] = [];
    const run = (n: number, attack = true) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            fight.tick();
            if (attack) fight.attack();
            for (const e of fx.drain()) {
                events.push(e);
                if (e.kind === "message") messages.push(e.text);
                if (e.kind === "hit") hits.push(e.damage);
            }
        }
    };
    const anims = () => events.filter((e) => e.kind === "npc-anim").map((e) => (e.kind === "npc-anim" ? e.seq : ""));
    return { fx, player, fight, run, events, messages, hits, rolls, anims };
}

test("max hits follow the wiki tables at 0, 3, 6 and 9 armour tiers", () => {
    assert.deepEqual([0, 3, 6, 9].map((t) => maxHit("corrupted", t, true)), [16, 13, 10, 8]);
    assert.deepEqual([0, 3, 6, 9].map((t) => maxHit("corrupted", t, false)), [68, 55, 45, 35]);
    assert.deepEqual([0, 3, 6, 9].map((t) => maxHit("normal", t, true)), [12, 10, 8, 6]);
    assert.deepEqual(tornadoDamage("corrupted", 0), { min: 15, max: 30 });
    assert.deepEqual(tornadoDamage("corrupted", 9), { min: 7, max: 15 });
    assert.deepEqual(tornadoDamage("normal", 6), { min: 7, max: 13 });
    assert.equal(maxHit("corrupted", 4, true), 12, "in between tiers sit on the line");
    assert.equal(maxHit("corrupted", 12, true), 8, "clamped at 9");
});

test("stages by thirds of its hitpoints", () => {
    assert.equal(stageFor(1000, 1000), 1);
    assert.equal(stageFor(667, 1000), 1);
    assert.equal(stageFor(666, 1000), 2);
    assert.equal(stageFor(333, 1000), 2, "wiki: 666-333 is the second set");
    assert.equal(stageFor(332, 1000), 3);
    assert.equal(stageFor(401, 600), 1);
    assert.equal(stageFor(400, 600), 2);
    assert.equal(stageFor(200, 600), 2);
    assert.equal(stageFor(199, 600), 3);
});

test("its projectiles leave its centre tile at mouth height, not its south-west corner", () => {
    const { fight, run, events } = setup({ seed: 11 });
    run(FIRST_ATTACK);
    const shot = events.find((e) => e.kind === "projectile");
    assert.ok(shot && shot.kind === "projectile");
    assert.deepEqual(shot.from, translate(HOME, 2, 2));
    assert.deepEqual(shot.from, fight.centre);
    assert.deepEqual(shot.heights, { start: 214, end: 124, delay: 19, angle: 18 });
});

test("starts with 4 ranged attacks then 4 magic, one every 5 ticks from tick 5", () => {
    const { fight, run, rolls, anims } = setup({ seed: 11 });
    // Keep tornadoes out of this check: they're never due before the 8th attack.
    run(FIRST_ATTACK - 1);
    assert.equal(rolls.length, 0);
    run(1);
    assert.equal(rolls.length, 1);
    run(ATTACK_RATE * 3);
    assert.deepEqual(rolls.map((r) => r.style), ["ranged", "ranged", "ranged", "ranged"]);
    assert.equal(fight.style, "magic");
    run(2);
    assert.ok(anims().includes("seq.hunllef_attack_transition_magic"), "the switch animation plays 2 ticks after the 4th attack");
    run(ATTACK_RATE * 3 - 2);
    assert.deepEqual(rolls.slice(4).map((r) => r.style), ["magic", "magic", "magic"]);
});

test("protection prayers lower its max hit; prayer counts when it attacks", () => {
    const rolls: { style: string; max: number }[] = [];
    const { player, run, hits } = setup({ tiers: 3, roll: (style, max) => (rolls.push({ style, max }), max) });
    player.overhead = "missiles";
    run(FIRST_ATTACK);
    player.overhead = null;
    run(2);
    assert.deepEqual(rolls[0], { style: "ranged", max: 13 });
    assert.deepEqual(hits, [13], "switching prayer off mid-flight doesn't change the hit");
    run(ATTACK_RATE - 2);
    assert.deepEqual(rolls[1], { style: "ranged", max: 55 });
});

test("a tornado summon is never the 4th attack of a style and counts as one", () => {
    for (let seed = 1; seed <= 30; seed++) {
        const { run, anims, rolls } = setup({ seed });
        run(FIRST_ATTACK + ATTACK_RATE * 31);
        const attacks = anims().filter((s) => s === "seq.hunllef_attack_ranged" || s === "seq.hunllef_attack_special");
        assert.equal(attacks.length, 32);
        attacks.forEach((s, i) => {
            if (s === "seq.hunllef_attack_special") assert.notEqual(i % 4, 3, `seed ${seed}: tornado at attack ${i + 1}`);
        });
        assert.ok(attacks.includes("seq.hunllef_attack_special"), `seed ${seed}: tornadoes come every 8-11 attacks`);
        assert.equal(rolls.length + attacks.filter((s) => s === "seq.hunllef_attack_special").length, 32);
    }
});

test("tornadoes: stage count plus one in corrupted, spawn away from you, chase and hit", () => {
    for (const [mode, hp, count] of [["corrupted", 1000, 2], ["corrupted", 300, 4], ["normal", 600, 1], ["normal", 350, 2]] as const) {
        let seed = 1;
        for (; seed < 50; seed++) {
            const s = setup({ mode, seed, at: translate(HOME, -3, 2) });
            s.fight.boss.hp = hp;
            s.run(FIRST_ATTACK + ATTACK_RATE * 11);
            if (s.fight.tornadoes.length) {
                assert.equal(s.fight.tornadoes.length, count, `${mode} at ${hp} hp`);
                break;
            }
        }
        assert.ok(seed < 50);
    }

    const { fight, player, run, hits, events } = setup({ seed: 2, at: translate(HOME, -3, 2) });
    let spawned = false;
    for (let i = 0; i < 80 && !spawned; i++) {
        run(1);
        spawned = fight.tornadoes.length > 0;
    }
    assert.ok(spawned);
    for (const t of fight.tornadoes) {
        assert.ok(OUTER_RING.includes(toArena(t.tile)));
        assert.ok(chebyshev(t.tile, player.tile) > 2);
    }
    const first = fight.tornadoes[0];
    const before = chebyshev(first.tile, player.tile);
    run(1, false);
    assert.equal(chebyshev(first.tile, player.tile), before - 1, "one tile a tick, diagonals too");
    for (let i = 0; i < 12 && !fight.hasTornado(player.tile); i++) run(1, false);
    assert.ok(fight.hasTornado(player.tile));
    const count = hits.length;
    run(2, false);
    assert.ok(hits.length > count, "standing on it hurts");
    assert.ok(events.some((e) => e.kind === "spot" && e.spot === "spotanim.crystal_hunllef_crystals_hit_hm"));
    run(TORNADO_LIFETIME, false);
    assert.equal(fight.tornadoes.length, 0, "they fade after 20 ticks");
});

test("a tornado on your tile hits every tick, by armour tier", () => {
    const { fight, player, run, hits } = setup({ seed: 4, tiers: 9 });
    fight.tornadoes.push({ id: 1, tile: player.tile, until: 100, paused: false });
    run(5, false);
    assert.equal(hits.length, 4, "the hit lands the tick after");
    for (const h of hits) assert.ok(h >= 7 && h <= 15);
});

test("it prays against the style that hit it 6 times off its prayer, zeros included", () => {
    const { fight } = setup();
    assert.equal(fight.protect, "melee");
    assert.equal(fight.hitBoss(30, "melee"), 0, "prayed-against hits do nothing");
    for (let i = 0; i < OFF_PRAYER_SWITCH - 1; i++) fight.hitBoss(i % 2 ? 0 : 10, "ranged");
    assert.equal(fight.protect, "melee");
    assert.equal(fight.hitBoss(25, "ranged"), 25, "the 6th still lands");
    assert.equal(fight.protect, "ranged");
    assert.equal(fight.hitBoss(25, "ranged"), 0);
    for (let i = 0; i < 3; i++) fight.hitBoss(5, "magic");
    for (let i = 0; i < 3; i++) fight.hitBoss(5, "melee");
    assert.equal(fight.protect, "melee", "the count is of any off-prayer hit, mixed styles too");
});

test("standing under it gets you trampled instead of its attack", () => {
    const { fight, player, run, rolls, messages, anims } = setup({ at: translate(HOME, 2, 2) });
    assert.ok(under(fight.boss.tile, player.tile));
    run(FIRST_ATTACK);
    assert.deepEqual(rolls, [{ style: "typeless", max: 68 }]);
    assert.ok(messages.includes(MESSAGES.stomp));
    assert.ok(anims().includes("seq.hunllef_attack_melee"));
    assert.equal(fight.attacksInStyle, 0, "a stomp isn't one of the 4");
});

test("prayer-disable magic turns your overhead off when it lands, at most once in 20 ticks", () => {
    let disables = 0;
    let gaps: number[] = [];
    for (let seed = 1; seed <= 20; seed++) {
        const { fight, player, run, messages, events } = setup({ seed });
        player.overhead = "magic";
        const at: number[] = [];
        for (let t = 0; t < 400; t++) {
            run(1);
            const sent = events.splice(0).some((e) => e.kind === "projectile" && e.spot === "spotanim.crystal_hunllef_prayer_travel_hm");
            if (sent) {
                at.push(fight.ticks);
                assert.equal(player.overhead, "magic");
                run(2);
                assert.equal(player.overhead, null);
                assert.ok(player.prayerLockTicks >= 1);
                player.overhead = "magic";
                t += 2;
            }
        }
        disables += at.length;
        gaps = gaps.concat(at.slice(1).map((t, i) => t - at[i]));
        assert.equal(messages.filter((m) => m === MESSAGES.disabled).length, at.length);
    }
    assert.ok(disables > 20);
    assert.ok(gaps.every((g) => g >= 20));
});

test("floor: first pattern at tick 7, burns after the warning, then a different one", () => {
    const { fight, player, run, hits } = setup({ seed: 8, at: fromArena("0,0") });
    run(FLOOR_FIRST - 1, false);
    assert.equal(fight.floor, null);
    run(1, false);
    const floor = fight.floor!;
    assert.ok(floor);
    assert.deepEqual(floor.timing, floorTiming("corrupted", 1, 1000, 1000));
    assert.deepEqual(floor.timing, { warning: 8, hit: 14 });
    assert.ok(PATTERNS[1].includes(floor.tiles));
    player.tile = fromArena(floor.tiles[0]);
    run(floor.timing.warning - 1, false);
    assert.equal(floor.state, "warning");
    assert.equal(hits.length, 0, "warning tiles are safe");
    run(1, false);
    assert.equal(floor.state, "hit");
    run(3, false);
    assert.equal(hits.length, 3);
    for (const h of hits) assert.ok(h >= 10 && h <= 20);
    run(floor.timing.hit - 3, false);
    assert.notEqual(fight.floor, floor);
    assert.notEqual(fight.floor!.tiles, floor.tiles);
});

test("floor speeds up by stage, and every pattern leaves safe floor", () => {
    assert.deepEqual(floorTiming("corrupted", 1, 850, 1000), { warning: 7, hit: 12 });
    assert.deepEqual(floorTiming("corrupted", 2, 500, 1000), { warning: 5, hit: 10 });
    assert.deepEqual(floorTiming("corrupted", 3, 100, 1000), { warning: 3, hit: 6 });
    assert.deepEqual(floorTiming("normal", 3, 100, 600), { warning: 4, hit: 8 });
    for (const pattern of [...PATTERNS[1], ...PATTERNS[2], ...PATTERNS[3]]) {
        for (const key of pattern) assert.ok(inArena(fromArena(key)));
        assert.ok(new Set(pattern).size <= 12 * 12 - 36, "at least a quarter of the arena stays safe");
    }
    for (const pattern of PATTERNS[3]) for (const safe of SAFE_TILES) assert.ok(!pattern.includes(safe), `stage 3 burns ${safe}`);
});

test("death plays both parts and clears the room", () => {
    const { fight, run, anims } = setup({ seed: 5 });
    run(30);
    fight.tornadoes.push({ id: 9, tile: tile(51, 51), until: 999, paused: false });
    fight.protect = "melee";
    fight.hitBoss(2000, "ranged");
    assert.ok(fight.dead);
    assert.equal(fight.floor, null);
    assert.equal(fight.tornadoes.length, 0);
    run(4);
    const seqs = anims();
    assert.ok(seqs.indexOf("seq.hunllef_death_part_b") > seqs.indexOf("seq.hunllef_death_part_a"));
    assert.equal(fight.attack(), false);
});
