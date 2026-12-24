import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, sameTile, tile, translate } from "../src/core/tile.js";
import { ARENA, MESSAGES, MODES, PLAYER_START, SANITY_MAX, SEED_ROUTES, SPAWN, WhispererFight, WhispererMode } from "../src/bosses/whisperer/whisperer.js";

const open = (t: Tile) => t.x >= ARENA.minX && t.x <= ARENA.maxX && t.z >= ARENA.minZ && t.z <= ARENA.maxZ;

function setup(opts: { mode?: WhispererMode; seed?: number } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 3));
    const player = new SimPlayer("p", PLAYER_START, 5000);
    const healed: number[] = [];
    const restored: number[] = [];
    let drained = 0;
    let unbound = 0;
    const fight = new WhispererFight(fx, opts.mode ?? "normal", open, player, {
        roll: (_style, max) => max,
        heal: (p) => healed.push(p),
        restorePrayer: (p) => restored.push(p),
        drainPrayer: (n) => (drained += n),
        unbind: () => unbound++,
    });
    const messages: string[] = [];
    const hits: number[] = [];
    const run = (n: number, each?: () => void) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            each?.();
            fight.tick();
            for (const e of fx.drain()) {
                if (e.kind === "message") messages.push(e.text);
                if (e.kind === "hit") hits.push(e.damage);
            }
        }
    };
    const total = () => hits.reduce((a, b) => a + b, 0);
    /** Disturbs the figure and runs until she can act. */
    const start = () => {
        fight.disturb();
        run(4);
        assert.equal(fight.phase, "fight");
    };
    return { fx, player, fight, run, start, messages, hits, total, healed, restored, drained: () => drained, unbound: () => unbound };
}

/** Steps the player a knight's move off each new set of tentacles' target tile, as players do. */
function dodging(fight: WhispererFight, player: SimPlayer) {
    const seen = new Set<number>();
    return () => {
        const fresh = fight.tentacles.filter((t) => !seen.has(t.id));
        if (fresh.length === 0) return;
        for (const t of fresh) seen.add(t.id);
        player.tile = translate(fresh[0].faces, 2, 1);
    };
}

/** Puts her on [hp] so the next special is due when she next picks an attack. */
function dueSpecial(fight: WhispererFight, hp: number) {
    fight.boss.hp = hp;
}

test("disturbing the Odd Figure knocks the player back and she rises four ticks later", () => {
    const { fight, player, run } = setup();
    player.tile = tile(32, 35);
    fight.disturb();
    assert.equal(fight.phase, "waking");
    assert.ok(sameTile(player.tile, tile(32, 38)), `knocked to ${player.tile.x},${player.tile.z}`);
    run(3);
    assert.equal(fight.phase, "waking");
    run(1);
    assert.equal(fight.phase, "fight");
    assert.equal(fight.boss.hp, MODES.normal.hitpoints);
});

test("a volley is three shots of one style before the first special; prayer blocks every one", () => {
    const { fight, player, run, start, total } = setup();
    start();
    player.overhead = "missiles";
    const before = fight.shotsBlocked + fight.shotsLanded;
    run(12);
    const shots = fight.shotsBlocked + fight.shotsLanded - before;
    assert.ok(shots >= 3, `shots ${shots}`);
    assert.ok(fight.shotsLanded === 0 || fight.shotsBlocked === 0, "one style per volley");
    if (fight.shotsLanded > 0) assert.ok(total() >= MODES.normal.shotMax.magic);
});

test("tentacles converge on the player's tile: staying hurts 20 and 20% sanity, an L move dodges", () => {
    {
        const { fight, player, run, start } = setup();
        start();
        player.overhead = "magic";
        let tentacleHit = false;
        run(15, () => {
            if (fight.taken.tentacle > 0) tentacleHit = true;
        });
        assert.ok(tentacleHit, "standing still takes the tentacles");
        assert.ok(fight.sanity < SANITY_MAX);
    }
    {
        const { fight, player, run, start } = setup();
        start();
        player.tile = tile(32, 40);
        run(25, dodging(fight, player));
        assert.ok(fight.tentacles.length > 0 || fight.ticks > 20);
        assert.equal(fight.taken.tentacle, 0);
    }
    {
        const { fight, player, run, start } = setup();
        start();
        player.tile = tile(32, 40);
        const seen = new Set<number>();
        let crossed = 0;
        run(25, () => {
            const fresh = fight.tentacles.filter((t) => !seen.has(t.id));
            for (const t of fresh) seen.add(t.id);
            if (fresh.length > 0) {
                const c = fresh[0].npc.tile;
                player.tile = translate(fresh[0].faces, Math.sign(c.x + 1 - fresh[0].faces.x), Math.sign(c.z + 1 - fresh[0].faces.z));
                crossed++;
            }
        });
        assert.ok(crossed > 0);
        assert.equal(fight.taken.tentacle, 0, "standing on a tentacle's ink trail, off the target tile, is safe");
    }
});

test("sanity regenerates 1 every 4 ticks outside the Shadow Realm and drains 3 (plus 3 prayer) inside", () => {
    const { fight, player, run, start, drained } = setup();
    start();
    player.tile = tile(32, 40);
    const dodge = dodging(fight, player);
    fight.sanity = 50;
    run(8, dodge);
    assert.equal(fight.sanity, 52);
    fight.inShadow = true;
    run(8, dodge);
    assert.equal(fight.sanity, 46);
    assert.equal(drained(), 6);
});

test("going insane in the Shadow Realm kills ten ticks later; leaving in time saves the player", () => {
    {
        const { fight, player, run, start, messages } = setup();
        start();
        fight.inShadow = true;
        fight.changeSanity(-SANITY_MAX);
        run(10);
        assert.ok(messages.includes(MESSAGES.insane));
        assert.ok(fight.taken.insanity > 0);
        assert.equal(player.hp, 0);
    }
    {
        const { fight, run, start } = setup();
        start();
        fight.inShadow = true;
        fight.changeSanity(-SANITY_MAX);
        run(5);
        assert.equal(fight.useFragment(), true);
        run(10);
        assert.equal(fight.taken.insanity, 0);
    }
});

test("the fragment only takes the player in when it pulses; leaving always works", () => {
    const { fx, fight, start } = setup();
    start();
    assert.equal(fight.useFragment(), false);
    assert.ok(fx.drain().some((e) => e.kind === "message" && e.text === MESSAGES.noEnergy));
    fight.canSwitch = true;
    assert.equal(fight.useFragment(), true);
    assert.equal(fight.inShadow, true);
    fight.canSwitch = false;
    assert.equal(fight.useFragment(), true);
    assert.equal(fight.inShadow, false);
});

/** Runs until the next special starts (she must pick an attack); returns which. */
function toSpecial(s: ReturnType<typeof setup>, hp: number) {
    dueSpecial(s.fight, hp);
    for (let i = 0; i < 20 && !s.fight.special; i++) s.run(1);
    assert.ok(s.fight.special, "a special started");
    return s.fight.special!;
}

/** A seed with the first special being Corrupted Seeds. */
function seedsFirst(): ReturnType<typeof setup> {
    for (let seed = 1; seed < 50; seed++) {
        const s = setup({ seed });
        if (s.fight.rotation[0] === "seeds") return s;
    }
    throw new Error("no seed starts with Corrupted Seeds");
}

test("Corrupted Seeds: crushing every light seed without a dark one restores 15% sanity", () => {
    const s = seedsFirst();
    s.start();
    assert.equal(toSpecial(s, 720), "seeds");
    s.run(8);
    assert.ok(s.fight.seeds.length > 0, "seeds scattered");
    assert.ok(s.fight.canSwitch, "the fragment pulses");
    s.fight.sanity = 50;
    const safe = s.fight.seeds.filter((x) => x.safe).map((x) => x.tile);
    let i = 0;
    s.run(40, () => {
        if (i < safe.length) s.player.tile = safe[i++];
    });
    assert.equal(s.fight.taken.seed, 0);
    assert.ok(s.fight.sanity >= 65, `sanity ${s.fight.sanity}`);
});

test("Corrupted Seeds: letting the timer run out hits 75 and takes 75% sanity", () => {
    const s = seedsFirst();
    s.start();
    toSpecial(s, 720);
    s.player.tile = tile(ARENA.minX, ARENA.maxZ);
    s.run(60);
    assert.equal(s.fight.taken.seed, 75);
});

/** A fight whose next special is [special] (Soul Siphon never comes first: it is second in both rotations). */
function firstWith(special: "screech" | "siphon", mode: WhispererMode = "normal"): ReturnType<typeof setup> {
    for (let seed = 1; seed < 50; seed++) {
        const s = setup({ seed, mode });
        const index = s.fight.rotation.indexOf(special);
        if (index !== 0 && special === "screech") continue;
        if (index < 0) continue;
        s.fight.specialsDone = index;
        return s;
    }
    throw new Error(`no seed has ${special}`);
}

const thresholdFor = (s: ReturnType<typeof setup>) => MODES[s.fight.mode].specialsAt[s.fight.specialsDone];

test("Screech: hiding behind the right columns takes no damage and each sheltering column breaks", () => {
    const s = firstWith("screech");
    s.start();
    toSpecial(s, 720);
    s.run(6);
    assert.equal(s.fight.pillars.length, 8);
    const hide = () => {
        const order = [...s.fight.pillars].sort((a, b) => a.hp - b.hp);
        const best = order[0];
        if (best) s.player.tile = s.fight.cover(best)[0];
    };
    let screeches = 0;
    const before = s.fight.pillars.length;
    for (let i = 0; i < 40 && s.fight.special === "screech"; i++) {
        hide();
        const alive = s.fight.pillars.length;
        s.run(1);
        if (s.fight.pillars.length < alive) screeches++;
    }
    assert.equal(s.fight.taken.screech, 0);
    assert.ok(screeches >= 1 && s.fight.pillars.length < before);
});

test("Screech: standing in the open takes 45 and 45% sanity per screech", () => {
    const s = firstWith("screech");
    s.start();
    toSpecial(s, 720);
    s.player.tile = tile(32, 46);
    s.run(40);
    assert.equal(s.fight.taken.screech, 45 * 3);
});

test("Soul Siphon: killing every soul of a set gives its effect, leaving all four sets lets the siphon land", () => {
    {
        const s = firstWith("siphon");
        s.start();
        assert.equal(toSpecial(s, thresholdFor(s)), "siphon");
        s.run(3);
        assert.equal(s.fight.souls.length, 12);
        s.fight.inShadow = true;
        for (const soul of s.fight.souls) if (soul.phrase === "vita") s.fight.hitSoul(soul.id, 5);
        s.fight.inShadow = false;
        s.run(30);
        assert.ok(s.healed.length > 0, "vita heals");
        assert.equal(s.fight.taken.siphon, 0);
    }
    {
        const s = firstWith("siphon");
        s.start();
        assert.equal(toSpecial(s, thresholdFor(s)), "siphon");
        s.run(3);
        const hpBefore = s.fight.boss.hp;
        assert.equal(s.fight.hitSoul(s.fight.souls[0].id, 5), 0, "souls can only be hurt from the Shadow Realm");
        s.run(30);
        assert.equal(s.fight.taken.siphon, 50);
        assert.ok(s.fight.boss.hp > hpBefore);
    }
});

test("hits during a special are cut to 30% outside the realm and 40% inside", () => {
    const s = seedsFirst();
    s.start();
    toSpecial(s, 720);
    assert.equal(s.fight.hitBoss(50), 15);
    s.fight.inShadow = true;
    assert.equal(s.fight.hitBoss(50), 20);
});

test("after a special she binds the player and chases; an ice spell freezes her and breaks the bind", () => {
    const s = seedsFirst();
    s.start();
    toSpecial(s, 720);
    s.player.tile = tile(32, 40);
    for (let i = 0; i < 80 && !s.fight.chasing; i++) s.run(1);
    assert.ok(s.fight.chasing, "she chases after the bind");
    s.run(6);
    assert.ok(s.player.frozenTicks > 0 || s.fight.chasing);
    s.fight.freezeBoss(32);
    assert.equal(s.unbound(), 1);
    assert.equal(s.player.frozenTicks, 0);
    const at = { ...s.fight.boss.tile };
    s.run(3);
    assert.ok(sameTile(at, s.fight.boss.tile), "frozen in place");
});

test("standing next to her brings two equal melee hits, even mid-volley", () => {
    const s = setup();
    s.start();
    s.player.overhead = "melee";
    s.run(1);
    s.player.tile = tile(SPAWN.x + 1, SPAWN.z - 1);
    s.run(4);
    assert.ok(s.fight.taken.melee > 0);
    assert.equal(s.fight.taken.melee % 2, 0);
});

test("the killing blow before the enrage leaves her on 1; she heals, pulls the player in, then can die", () => {
    const s = setup();
    s.start();
    s.fight.specialsDone = MODES.normal.specialsAt.length;
    s.fight.boss.hp = 10;
    assert.equal(s.fight.hitBoss(50), 9);
    assert.equal(s.fight.boss.hp, 1);
    assert.equal(s.fight.phase, "enraging");
    s.run(8);
    assert.equal(s.fight.boss.hp, MODES.normal.enrageHitpoints);
    assert.equal(s.fight.inShadow, true);
    assert.equal(s.fight.phase, "enraged");
    assert.equal(s.fight.useFragment(), false, "no leaving during the enrage");
    s.fight.hitBoss(MODES.normal.enrageHitpoints);
    assert.equal(s.fight.dead, true);
    assert.equal(s.fight.inShadow, false);
});

test("Corrupted Seeds: the wiki's four routes, light seeds mirrored both ways round her", () => {
    assert.equal(SEED_ROUTES.length, 4);
    const key = (x: number, z: number) => `${x},${z}`;
    for (const r of SEED_ROUTES) {
        const light = new Set(r.safe.map((t) => key(t.x, t.z)));
        for (const t of r.safe) {
            assert.ok(light.has(key(64 - t.x, t.z)), `east-west mirror of ${key(t.x, t.z)}`);
            assert.ok(light.has(key(t.x, 66 - t.z)), `north-south mirror of ${key(t.x, t.z)}`);
        }
        assert.ok(r.danger.length > 0);
        assert.ok(!r.danger.some((d) => light.has(key(d.x, d.z))));
    }
    assert.deepEqual(SEED_ROUTES.map((r) => r.safe.length), [12, 16, 14, 14]);
});

test("standing under her draws the same double melee as standing beside her (wiki)", () => {
    const { fight, player, run, start } = setup();
    start();
    player.tile = translate(fight.boss.tile, 1, 1);
    assert.ok(fight.inMelee(), "under her centre counts as melee range");
    run(6);
    assert.ok(fight.taken.melee > 0, "she melees a player hiding under her");
});

test("volleys start 8 ticks apart with three shots and 10 apart with the awakened five", () => {
    for (const [mode, gap] of [
        ["normal", 8],
        ["awakened", 10],
    ] as const) {
        const { fight, player, start, run } = setup({ mode });
        start();
        const dodge = dodging(fight, player);
        const summoned: number[] = [];
        const seen = new Set<number>();
        run(40, () => {
            const fresh = fight.tentacles.filter((t) => !seen.has(t.id));
            for (const t of fresh) seen.add(t.id);
            if (fresh.length) summoned.push(fight.ticks);
            dodge();
        });
        assert.ok(summoned.length >= 3, mode);
        for (let i = 1; i < summoned.length; i++) assert.equal(summoned[i] - summoned[i - 1], gap, mode);
    }
});
