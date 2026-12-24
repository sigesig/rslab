import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, sameTile, tile, tileKey } from "../src/core/tile.js";
import { ARENA, CORRIDORS, DukeFight, DukeMode, MESSAGES, MODES, PLAYER_START, PREP_VENT_GROUPS, SEQ, VENTS, Vent } from "../src/bosses/duke/duke.js";

const open = (t: Tile) => t.x >= ARENA.minX && t.x <= ARENA.maxX && t.z >= ARENA.minZ && t.z <= ARENA.maxZ;
const SAFE = tile(31, 36);

function setup(opts: { mode?: DukeMode; seed?: number; at?: Tile } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 3));
    const player = new SimPlayer("p", opts.at ?? SAFE, 5000);
    const fight = new DukeFight(fx, opts.mode ?? "normal", open, player, { roll: (_style, max) => max });
    const messages: string[] = [];
    const hits: number[] = [];
    const anims: { tick: number; seq: string }[] = [];
    const flush = () => {
        for (const e of fx.drain()) {
            if (e.kind === "message") messages.push(e.text);
            if (e.kind === "hit") hits.push(e.damage);
            if (e.kind === "npc-anim") anims.push({ tick: fight.ticks, seq: e.seq });
        }
    };
    const run = (n: number, each?: () => void) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            each?.();
            fight.tick();
            flush();
        }
    };
    /** The last chat message, including ones a direct call (picking, filling) just sent. */
    const said = () => (flush(), messages.at(-1));
    /** Brews nothing: hands the player the poisons, feeds them and runs until he is awake. */
    const wake = () => {
        fight.stock.poison = fight.feedsNeeded;
        while (fight.phase === "asleep") fight.feed();
        run(3);
        assert.equal(fight.phase, "fight");
    };
    const total = () => hits.reduce((a, b) => a + b, 0);
    return { fx, player, fight, run, wake, said, messages, hits, anims, total };
}

test("mushrooms: eight picks a cluster, three ticks apart, and the last pick says so", () => {
    const { fight, said } = setup();
    const waits = Array.from({ length: 8 }, () => fight.pick("arder"));
    assert.deepEqual(waits, [3, 3, 3, 3, 3, 3, 3, 0]);
    assert.equal(fight.stock.arder, 8);
    assert.equal(fight.pick("arder"), 0);
    assert.equal(fight.stock.arder, 8);
    assert.equal(said(), MESSAGES.depleted);
    assert.equal(fight.clusters.musca.left, 8);
});

test("grinding needs the pestle and yields powder by Herblore level (1 to 6)", () => {
    const { fight, said } = setup();
    fight.stock.arder = 4;
    assert.equal(fight.grind("arder"), false);
    assert.equal(said(), MESSAGES.noPestle);
    fight.takeTool("pestle");
    const yieldAt = (level: number) => {
        fight.herblore = level;
        const before = fight.stock.arderPowder;
        assert.ok(fight.grind("arder"));
        return fight.stock.arderPowder - before;
    };
    assert.deepEqual([yieldAt(99), yieldAt(55), yieldAt(30), yieldAt(10)], [6, 3, 1, 1]);
    assert.equal(fight.stock.arder, 0);
    assert.equal(fight.grind("arder"), false);
});

test("salt: yield by Mining level, nothing without a pickaxe, and a five-minute limit", () => {
    const { fight, run, said } = setup({ seed: 7 });
    const yields = [99, 80, 79, 75, 70, 69].map((level) => ((fight.mining = level), fight.saltYield()));
    assert.deepEqual(yields, [6, 6, 5, 5, 4, 3]);
    fight.mining = 99;
    assert.equal(fight.mine("none"), 0);
    assert.equal(said(), MESSAGES.noPickaxe);
    fight.startMining();
    let swings = 0;
    while (fight.stock.salt < 60 && swings < 400) {
        assert.equal(fight.mine("crystal"), 3);
        swings++;
    }
    assert.equal(fight.stock.salt % 6, 0);
    assert.ok(swings > 10 && swings < 25, `crystal pickaxe took ${swings} swings for 10 salt`);
    run(500);
    assert.equal(fight.mine("crystal"), 0);
    assert.equal(said(), MESSAGES.mineTired);
});

test("a vat takes six of each, ferments, and gives one poison; extra stays in the inventory", () => {
    const { fight, run, said, messages } = setup();
    fight.stock.arderPowder = 8;
    fight.stock.muscaPowder = 3;
    fight.stock.salt = 6;
    fight.fillVat(0);
    assert.deepEqual([fight.vats[0].arderPowder, fight.vats[0].muscaPowder, fight.vats[0].salt], [6, 3, 6]);
    assert.deepEqual([fight.stock.arderPowder, fight.stock.muscaPowder, fight.stock.salt], [2, 0, 0]);
    assert.equal(fight.vats[0].stage, "filling");
    fight.fillVat(0);
    assert.equal(said(), MESSAGES.vatNothing);
    fight.stock.muscaPowder = 6;
    fight.fillVat(0);
    assert.equal(fight.stock.muscaPowder, 3);
    assert.equal(fight.vats[0].stage, "fermenting");
    fight.collectVat(0);
    assert.equal(fight.stock.poison, 0);
    run(6);
    assert.equal(fight.vats[0].stage, "fermenting");
    run(1);
    assert.equal(fight.vats[0].stage, "ready");
    assert.ok(messages.includes(MESSAGES.vatReady));
    fight.collectVat(0);
    assert.equal(fight.stock.poison, 1);
    assert.equal(fight.vats[0].stage, "filling");
    assert.equal(fight.vats[0].salt, 0);
});

test("two poisons wake him (three awakened); he wakes, and attacks five ticks later", () => {
    for (const [mode, feeds] of [
        ["normal", 2],
        ["awakened", 3],
    ] as const) {
        const { fight, run, anims, player } = setup({ mode, at: tile(31, 40) });
        assert.equal(fight.feedsNeeded, feeds);
        fight.stock.poison = feeds;
        for (let i = 0; i < feeds - 1; i++) fight.feed();
        assert.equal(fight.phase, "asleep");
        fight.feed();
        assert.equal(fight.phase, "waking");
        assert.equal(fight.stock.poison, 0);
        run(2);
        assert.equal(fight.phase, "waking");
        run(1);
        assert.equal(fight.phase, "fight");
        assert.equal(anims.at(-1)?.seq, SEQ.wake);
        assert.equal(fight.boss.hp, MODES[mode].hitpoints);
        const attacks = () => anims.filter((a) => a.seq === SEQ.magic || a.seq === SEQ.melee).length;
        run(4);
        assert.equal(attacks(), 0);
        run(1);
        assert.equal(attacks(), 1);
        assert.ok(player.alive);
    }
});

test("powder without poison fills the meter a little", () => {
    const { fight, said } = setup();
    fight.stock.muscaPowder = 2;
    fight.feed();
    assert.equal(fight.meter, 5);
    assert.equal(said(), MESSAGES.feedPowder);
    fight.stock.muscaPowder = 0;
    fight.feed();
    assert.equal(said(), MESSAGES.noPoison);
});

test("prep vents vent in the wiki's three groups, 25 ticks apart, and burn and drain prayer near them", () => {
    const { fight, run, player, hits } = setup();
    const groups: number[][] = [];
    let seen = 0;
    run(80, () => {
        if (fight.vents.length > seen) groups.push(fight.vents.slice(seen).map((v: Vent) => VENTS.findIndex((c) => sameTile(c, v.centre))));
        seen = fight.vents.length;
    });
    assert.deepEqual(
        groups.slice(0, 3).map((g) => [...g].sort()),
        PREP_VENT_GROUPS.map((g) => [...g]),
    );
    const vent = fight.vents.find((v) => fight.ticks < v.to);
    assert.ok(vent);
    player.tile = { ...vent!.centre, x: vent!.centre.x + 1 };
    const prayer = player.stats.prayer;
    run(12);
    assert.ok(hits.length > 0 && hits.every((h) => h >= 5 && h <= 12));
    assert.ok(player.stats.prayer < prayer);
});

test("ice only falls on corridor floor, never on the two mushroom tiles each side", () => {
    const { fight, run } = setup({ seed: 11 });
    const landed = new Set<string>();
    run(600, () => fight.ice.forEach((i) => landed.add(tileKey(i.at))));
    const inCorridor = (t: Tile) => Object.values(CORRIDORS).some((c) => t.x >= c.minX && t.x <= c.maxX) && t.z >= 38 && t.z <= 52;
    for (const key of landed) {
        const [x, z] = key.split(",").map(Number);
        assert.ok(inCorridor(tile(x, z)), `ice at ${key}`);
    }
    for (const key of ["22,52", "23,52", "40,52", "39,52"]) assert.ok(!landed.has(key), `ice on mushroom tile ${key}`);
    assert.ok(landed.has("24,52") || landed.has("38,52"));
});

test("an extremity's gaze freezes, hits and takes a quarter of prayer across its whole corridor width", () => {
    for (const x of [22, 23, 24]) {
        const { fight, run, player, messages } = setup();
        player.tile = tile(x, 45);
        let before = 0;
        for (let i = 0; i < 40 && fight.taken.extremity === 0; i++) {
            player.frozenTicks = 0;
            before = player.stats.prayer;
            run(1);
        }
        assert.equal(fight.ticks, 17, `x ${x}: the first sweep's southern-middle cone resolves on tick 17`);
        assert.ok(fight.taken.extremity >= 30 && fight.taken.extremity <= 70);
        assert.equal(player.frozenTicks, 5);
        assert.equal(before - player.stats.prayer, Math.floor(before / 4));
        assert.ok(messages.includes(MESSAGES.frozenInPlace));
    }
});

test("melee from any adjacent tile (corners too), magic beyond; the slam only lands on the row in front", () => {
    const front = setup({ at: tile(31, 51) });
    front.wake();
    front.run(5);
    assert.equal(front.anims.at(-1)?.seq, SEQ.melee);
    assert.equal(front.fight.taken.chip, 11, "the icicles hit on the windup");
    front.run(1);
    assert.equal(front.fight.taken.slam, 0);
    front.run(1);
    assert.ok(front.hits.length === 2 && front.fight.taken.slam === front.hits[1], "the slam hits two ticks after the windup");
    const corner = setup({ at: tile(27, 51) });
    corner.wake();
    corner.run(8);
    assert.equal(corner.anims.at(-1)?.seq, SEQ.melee);
    assert.equal(corner.fight.taken.slam, 0);
    const far = setup({ at: tile(31, 45) });
    far.wake();
    far.run(9);
    assert.equal(far.anims.at(-1)?.seq, SEQ.magic);
    assert.ok(far.fight.taken.magic >= 19 && far.fight.taken.magic <= MODES.normal.magicMax);
});

test("protect from melee cuts the slam to the prayed max and halves the icicle chip", () => {
    const { fight, run, player, wake } = setup({ at: tile(31, 51) });
    player.overhead = "melee";
    wake();
    run(8);
    assert.ok(fight.taken.slam > 0 && fight.taken.slam <= MODES.normal.slamPrayed);
    assert.equal(fight.taken.chip, 5);
});

test("every fifth standard attack is a Freezing Gaze: only the row right behind a pillar dodges it", () => {
    for (const [x, z, dodged] of [
        [26, 51, true],
        [35, 51, true],
        [36, 47, true],
        [26, 50, false],
        [27, 44, false],
        [31, 51, false],
    ] as const) {
        const { fight, run, wake, anims } = setup({ at: tile(x, z) });
        wake();
        run(60);
        const order = anims.map((a) => (a.seq === SEQ.melee ? SEQ.magic : a.seq)).filter((s) => s === SEQ.magic || s === SEQ.gaze);
        assert.deepEqual(order.slice(0, 6), [SEQ.magic, SEQ.magic, SEQ.magic, SEQ.magic, SEQ.magic, SEQ.gaze]);
        assert.equal(fight.gazesDodged === fight.gazes, dodged, `${x}, ${z}`);
        assert.equal(fight.taken.gaze > 0, !dodged);
    }
});

test("gas flares: first after eight standard attacks, then every five above 75%, never straight after a gaze", () => {
    const { run, wake, anims } = setup({ at: tile(26, 44) });
    wake();
    run(300);
    const actions = anims.map((a) => (a.seq === SEQ.melee ? SEQ.magic : a.seq)).filter((s) => s === SEQ.magic || s === SEQ.gaze || s === SEQ.flare);
    const firstFlare = actions.indexOf(SEQ.flare);
    assert.equal(actions.slice(0, firstFlare).filter((s) => s === SEQ.magic).length, 8);
    for (let i = 1; i < actions.length; i++) assert.ok(!(actions[i] === SEQ.flare && actions[i - 1] === SEQ.gaze), `flare right after gaze at ${i}`);
    const flares = actions.map((s, i) => (s === SEQ.flare ? i : -1)).filter((i) => i >= 0);
    const gaps = flares.slice(1).map((at, i) => actions.slice(flares[i] + 1, at).filter((s) => s === SEQ.magic).length);
    assert.ok(gaps.length > 2 && gaps.every((g) => g === 5), `standard attacks between flares: ${gaps}`);
});

test("below half he flares twice (awakened: four flares below 76%), and enrages at 25% to attack every 4 ticks", () => {
    const normal = setup({ at: tile(26, 44) });
    normal.wake();
    normal.fight.boss.hp = 200;
    normal.run(120);
    const flareTicks = normal.anims.filter((a) => a.seq === SEQ.flare).map((a) => a.tick);
    assert.ok(flareTicks.some((t, i) => flareTicks[i + 1] === t + 3), `echo flare 3 ticks later: ${flareTicks}`);
    normal.fight.boss.hp = 121;
    normal.run(1);
    assert.ok(normal.fight.enraged);
    assert.equal(normal.fight.attackRate, 4);
    const awakened = setup({ mode: "awakened", at: tile(26, 44) });
    awakened.wake();
    awakened.fight.boss.hp = 1000;
    awakened.run(120);
    const ticks = awakened.anims.filter((a) => a.seq === SEQ.flare).map((a) => a.tick);
    const burst = ticks.filter((t) => t >= ticks[0] && t <= ticks[0] + 7);
    assert.deepEqual(
        burst.map((t) => t - ticks[0]),
        [0, 3, 5, 7],
    );
});

test("gas: burns from 4 ticks after the flare's windup, every 2 ticks, and is gone after 18 (16 enraged)", () => {
    for (const [hp, last] of [
        [1697, 16],
        [400, 14],
    ] as const) {
        const { fight, run, wake, anims, player } = setup({ mode: "awakened", at: tile(31, 46) });
        wake();
        const burns: number[] = [];
        let before = 0;
        let vent: Tile | undefined;
        let cast = -1;
        run(160, () => {
            if (cast < 0) fight.boss.hp = hp;
            if (fight.taken.gas > before && cast >= 0) burns.push(fight.ticks - cast);
            before = fight.taken.gas;
            if (cast < 0) cast = anims.find((a) => a.seq === SEQ.flare)?.tick ?? -1;
            // Out of the way of the volley's other three flares.
            if (cast >= 0 && fight.ticks === cast) (vent = tile(31, 46)), (player.tile = tile(26, 36));
            if (cast >= 0 && fight.ticks === cast + 7) player.tile = tile(31, 46);
            if (cast >= 0 && fight.ticks > cast + 20) player.tile = tile(26, 36);
        });
        assert.ok(vent);
        assert.ok(burns.length > 0);
        assert.deepEqual(
            burns.filter((t) => t <= 20),
            [8, 10, 12, 14, 16].filter((t) => t <= last),
            `at ${hp} hitpoints`,
        );
    }
});

test("flares go for the nearest vent that isn't smoking, the northern one on a tie", () => {
    const { fight, run, wake, player, anims } = setup({ at: tile(31, 48) });
    wake();
    assert.deepEqual(fight.targetVent(), tile(31, 50));
    player.tile = tile(31, 45);
    run(80);
    const cast = anims.find((a) => a.seq === SEQ.flare)!.tick;
    run(1);
    assert.ok(fight.ticks - cast > 3);
    if (fight.vents.length > 0) assert.notDeepEqual(fight.targetVent(), fight.vents[0].centre);
});

test("awakened from 560 hitpoints: orbs roll along the row in front of him and drain every stat by 8", () => {
    const { fight, run, wake, player } = setup({ mode: "awakened", at: tile(31, 51) });
    player.overhead = "melee";
    wake();
    fight.boss.hp = Math.floor(fight.boss.maxHp * 0.3);
    const attack = player.stats.attack;
    run(3);
    assert.equal(fight.orbs.length, 0, "the warning shows 3 ticks before the orb");
    run(1);
    assert.deepEqual(
        fight.orbs.map((o) => o.at.z),
        [51],
    );
    run(5);
    assert.equal(player.stats.attack, attack, "on his tile, not yet burst");
    run(1);
    assert.equal(fight.orbs.length, 0);
    assert.equal(player.stats.attack, attack - 8);
});

test("a kill: he dies, the room resets and he falls asleep again, ready to be poisoned for the next one", () => {
    const { fight, run, wake, messages } = setup({ at: tile(26, 44) });
    wake();
    run(10);
    assert.equal(fight.hitBoss(10_000), MODES.normal.hitpoints);
    assert.equal(fight.phase, "dying");
    assert.equal(fight.hitBoss(50), 0);
    run(4);
    assert.ok(messages.some((m) => m.startsWith(MESSAGES.dead)));
    run(19);
    assert.equal(fight.phase, "asleep");
    assert.equal(fight.kills, 1);
    assert.equal(fight.meter, 0);
    assert.equal(fight.boss.hp, MODES.normal.hitpoints);
    assert.equal(fight.clusters.arder.left, 8);
});

test("the player never takes a hit while standing still at the gate during prep", () => {
    const { run, total } = setup({ at: PLAYER_START });
    run(500);
    assert.equal(total(), 0);
});

test("awakened: orbs every 12 ticks; bolts land 4 ticks after the windup; away from his row a third of attacks are melee", () => {
    const orbs = setup({ mode: "awakened", at: tile(31, 44) });
    orbs.wake();
    orbs.fight.boss.hp = Math.floor(orbs.fight.boss.maxHp * 0.3);
    const spawned: number[] = [];
    let count = 0;
    for (let i = 0; i < 40; i++) {
        orbs.run(1);
        const now = orbs.fight.orbs.length;
        if (now > count) spawned.push(orbs.fight.ticks);
        count = now;
    }
    const gaps = spawned.slice(1).map((t, i) => t - spawned[i]);
    assert.ok(gaps.length >= 2 && gaps.every((g) => g === 12), `${gaps}`);

    const far = setup({ mode: "awakened", seed: 21, at: tile(31, 40) });
    far.wake();
    far.run(400, () => (far.fight.boss.hp = far.fight.boss.maxHp));
    const melee = far.anims.filter((a) => a.seq === SEQ.melee).length;
    const magic = far.anims.filter((a) => a.seq === SEQ.magic).length;
    assert.ok(melee > 0 && melee / (melee + magic) > 0.15 && melee / (melee + magic) < 0.5, `${melee} melee, ${magic} magic`);
    assert.equal(far.fight.taken.chip, 0, "an off-row melee chips nobody");
    const windup = far.anims.find((a) => a.seq === SEQ.magic)!.tick;
    const bolt = setup({ mode: "awakened", seed: 21, at: tile(31, 40) });
    bolt.wake();
    let landed = -1;
    bolt.run(windup - bolt.fight.ticks + 6, () => {
        if (landed < 0 && bolt.fight.taken.magic > 0) landed = bolt.fight.ticks;
    });
    assert.equal(landed - windup, 4);
});

test("awakened bile pools hurt from 1 tick after they drip through the 9th, the tick they dry", () => {
    const { fight, run, wake, player } = setup({ mode: "awakened", at: tile(31, 44) });
    wake();
    (fight as unknown as { bile: number }).bile = 1;
    run(1);
    const before = fight.taken.bile;
    run(9);
    const per = (fight.taken.bile - before) / 9;
    assert.ok(per >= 9 && per <= 12, `${fight.taken.bile - before}`);
    run(1);
    const after = fight.taken.bile;
    run(3);
    assert.equal(fight.taken.bile, after, "dried after 9 ticks");
    assert.ok(player.alive);
});

test("bile drips on the tile run over too, and never renews a pool that is still there", () => {
    const { fight, run, wake, player } = setup({ mode: "awakened", at: tile(31, 44) });
    wake();
    (fight as unknown as { bile: number }).bile = 3;
    run(1);
    const dries = fight.pools.get("31,44");
    run(1);
    assert.equal(fight.pools.get("31,44"), dries);
    player.tile = tile(33, 44);
    run(1);
    assert.deepEqual([...fight.pools.keys()].sort(), ["31,44", "32,44", "33,44"]);
});
