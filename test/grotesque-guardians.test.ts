import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, sameTile, tile, translate } from "../src/core/tile.js";
import {
    ARENA,
    ARRIVE_TICKS,
    Attack,
    BLAST_DAMAGE,
    BLAST_LANDS,
    DAWN_LIGHTNING_TILE,
    ENRAGE_SPAWN,
    GuardiansFight,
    HALF,
    HITPOINTS,
    LIGHTNING_END,
    LIGHTNING_SETTLE,
    PLAYER_START,
    PRISON_DRAG,
    PRISON_HOLD,
    ROCK_STUN,
    SIZE,
    SMASH_BELOW,
    SPHERE_FLIGHT,
    SPHERE_HEAL,
    SPHERE_STAGE,
    WAKE_TICKS,
    besideBox,
    edgeDistance,
    inArena,
    prisonRing,
} from "../src/bosses/grotesque-guardians/fight.js";

function setup(opts: { seed?: number; smasher?: boolean; at?: Tile } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 5));
    const player = new SimPlayer("p", opts.at ?? PLAYER_START);
    const world = { stunned: 0, blinded: 0 };
    const fight = new GuardiansFight(
        fx,
        player,
        {
            walkable: inArena,
            stun: (ticks) => (world.stunned = ticks),
            blind: (ticks) => (world.blinded = ticks),
        },
        opts.smasher ?? true,
    );
    const attacks: { at: number; attack: Attack }[] = [];
    const events: FxEvent[] = [];
    const run = (n: number, each?: () => void) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            for (const attack of fight.tick()) attacks.push({ at: fight.ticks, attack });
            events.push(...fx.drain());
            each?.();
        }
    };
    return { fx, player, fight, world, attacks, events, run };
}

/** A tile beside neither guardian, in the arena's south-east corner (or another free one). */
const clear = (fight: GuardiansFight): Tile => {
    for (let x = ARENA.x1; x >= ARENA.x0; x--)
        for (let z = ARENA.z0; z <= ARENA.z1; z++) {
            const t = tile(x, z);
            if (edgeDistance(fight.dusk.tile, fight.duskSize, t) > 3 && edgeDistance(fight.dawn.tile, SIZE, t) > 3) return t;
        }
    throw new Error("no clear tile");
};

test("ringing the bell wakes both; Dawn's phase starts once they land", () => {
    const { fight, run, events } = setup();
    assert.equal(fight.phase, "asleep");
    assert.ok(fight.ring());
    assert.ok(events.length === 0);
    run(1);
    assert.equal(fight.phase, "waking");
    run(WAKE_TICKS + ARRIVE_TICKS);
    assert.equal(fight.phase, "dawn");
    assert.ok(fight.dawnHere);
    assert.equal(fight.ring(), false, "the bell can't be rung twice");
});

test("Dusk takes only melee, and only once his guard is down", () => {
    const { fight, run } = setup();
    fight.ring();
    run(WAKE_TICKS + ARRIVE_TICKS + 1);
    assert.equal(fight.hit("dusk", 20, "melee", false), 0, "guarded in phase one");
    assert.ok(fight.hit("dawn", 20, "ranged", false) > 0);
    assert.ok(fight.hit("dawn", 20, "magic", false) > 0);
    assert.equal(fight.hit("dawn", 20, "melee", false), 0, "Dawn flies too high for a sword");
    assert.equal(fight.hit("dawn", 20, "melee", true), 20, "a halberd reaches her");
    fight.dawn.hp = HALF;
    run(1);
    assert.equal(fight.phase, "dusk");
    assert.equal(fight.hit("dusk", 20, "ranged", false), 0);
    assert.equal(fight.hit("dusk", 20, "magic", false), 0);
    assert.equal(fight.hit("dusk", 20, "melee", false), 21, "his first form's -1 flat armour adds one");
    assert.equal(fight.hit("dusk", 0, "melee", false), 0, "a miss stays a miss");
});

test("no hit takes a guardian below 1 until it is smashed", () => {
    const { fight } = setup();
    fight.skipTo("lightning");
    fight.phase = "spheres";
    fight.dawn.hp = 30;
    assert.equal(fight.hit("dawn", 80, "ranged", false), 29);
    assert.equal(fight.dawn.hp, 1, "the hit is taken off");
});

test("half of Dusk's hitpoints brings the lightning, then Dawn's spheres", () => {
    const { fight, run, events } = setup();
    fight.skipTo("dusk");
    run(2);
    fight.dusk.hp = HALF;
    run(1);
    assert.equal(fight.phase, "lightning");
    assert.ok(sameTile(fight.dawn.tile, DAWN_LIGHTNING_TILE));
    run(LIGHTNING_SETTLE + 1);
    const bolts = events.filter((e) => e.kind === "spot" && /gg_(dusk|dawn)_lightning_\d/.test(e.spot));
    assert.ok(bolts.length > 0, "lightning graphics are drawn");
    assert.ok(bolts.some((e) => e.kind === "spot" && /dusk/.test(e.spot)) && bolts.some((e) => e.kind === "spot" && /dawn/.test(e.spot)), "both colours");
    run(LIGHTNING_END);
    assert.equal(fight.phase, "spheres");
});

test("lightning hits a player standing still, and misses one who keeps walking away", () => {
    const still = setup({ seed: 9 });
    still.fight.skipTo("lightning");
    still.run(LIGHTNING_SETTLE + LIGHTNING_END);
    assert.ok(still.fight.lightningDamage > 0);

    const mover = setup({ seed: 9 });
    mover.fight.skipTo("lightning");
    mover.player.tile = tile(ARENA.x0, ARENA.z0);
    let step = 0;
    mover.run(LIGHTNING_SETTLE + LIGHTNING_END, () => {
        const bolts = mover.fight.lightning;
        const next = [translate(mover.player.tile, 2, 0), translate(mover.player.tile, -2, 0), translate(mover.player.tile, 0, 2), translate(mover.player.tile, 0, -2)].find(
            (t) => inArena(t) && bolts.every((b) => Math.max(Math.abs(b.tile.x - t.x), Math.abs(b.tile.z - t.z)) > 1),
        );
        if (next) mover.player.tile = next;
        step++;
    });
    assert.ok(step > 0);
    assert.ok(mover.fight.lightningDamage < still.fight.lightningDamage, `walking ${mover.fight.lightningDamage} vs standing ${still.fight.lightningDamage}`);
});

test("a sphere left alone heals Dawn 90; one stepped on is absorbed", () => {
    const { fight, run, player } = setup({ seed: 4 });
    fight.skipTo("lightning");
    player.tile = clear(fight);
    run(LIGHTNING_SETTLE + LIGHTNING_END + 1);
    assert.equal(fight.phase, "spheres");
    run(SPHERE_FLIGHT + 1);
    assert.ok(fight.spheres.length >= 2, "spheres thrown out");
    const first = fight.spheres[0];
    player.tile = first.tile;
    run(1);
    assert.equal(fight.absorbed, 1);
    player.tile = clear(fight);
    fight.dawn.hp = 100;
    run(SPHERE_STAGE * 3 + SPHERE_FLIGHT + 2);
    assert.ok(fight.healed >= SPHERE_HEAL, `healed ${fight.healed}`);
    assert.ok(fight.dawn.hp > 100);
});

test("Gargoyle smasher finishes Dawn below 10, and Dusk rises 6x6 into his prison", () => {
    const { fight, run, player } = setup({ seed: 2 });
    fight.skipTo("lightning");
    player.tile = clear(fight);
    run(LIGHTNING_SETTLE + LIGHTNING_END + 1);
    fight.dawn.hp = SMASH_BELOW - 1;
    run(1);
    assert.equal(fight.phase, "essence");
    run(10);
    assert.equal(fight.phase, "enraged");
    assert.equal(fight.duskSize, 6);
    assert.equal(fight.hit("dusk", 20, "melee", false), 0, "can't be hurt while rising");
    run(ENRAGE_SPAWN + PRISON_DRAG);
    assert.ok(fight.prison, "the prison opens the phase");
});

test("without the smasher, the rock hammer does it, and only once she's weak", () => {
    const { fight, run, player } = setup({ smasher: false });
    fight.skipTo("lightning");
    player.tile = clear(fight);
    run(LIGHTNING_SETTLE + LIGHTNING_END + 1);
    fight.dawn.hp = 50;
    assert.equal(fight.smash("dawn"), false);
    fight.dawn.hp = 5;
    run(1);
    assert.equal(fight.phase, "spheres", "no smash by itself");
    assert.equal(fight.smash("dawn"), true);
    assert.equal(fight.phase, "essence");
});

test("the prison: staying in hurts and heals Dusk, the gap gets you out clean", () => {
    for (const leave of [false, true]) {
        const { fight, run, player } = setup({ seed: 6 });
        fight.skipTo("enraged");
        run(ENRAGE_SPAWN + PRISON_DRAG);
        const prison = fight.prison!;
        assert.ok(prison);
        assert.ok(sameTile(player.tile, prison.centre), "dragged to the cell's middle");
        assert.ok(prison.flames.length <= 15 && prison.flames.length > 0, "a 5x5 ring with one gap (cut off by the roof edge)");
        assert.ok(!prison.flames.some((t) => sameTile(t, prison.gap)));
        assert.ok(fight.flameAt(prison.flames[0]));
        fight.dusk.hp = 200;
        if (leave) player.tile = prison.gap;
        const hp = player.hp;
        run(PRISON_HOLD);
        if (leave) {
            assert.equal(player.hp, hp);
            assert.equal(fight.prisonHits, 0);
        } else {
            assert.equal(fight.prisonHits, 1);
            assert.ok(player.hp < hp);
            assert.equal(fight.dusk.hp, 200 + (hp - player.hp), "the damage heals him");
        }
    }
});

test("Dusk's wing glow bursts 3 ticks later: beside him knocks you back and blinds, a tile away is safe", () => {
    for (const away of [false, true]) {
        const { fight, run, player, world } = setup({ seed: 1 });
        fight.skipTo("dusk");
        player.tile = translate(fight.dusk.tile, SIZE, 1);
        assert.ok(besideBox(fight.dusk.tile, SIZE, player.tile));
        let burstAt = -1;
        run(30, () => {
            if (fight.blastAt > 0 && burstAt < 0) {
                burstAt = fight.blastAt;
                if (away) player.tile = translate(fight.dusk.tile, SIZE + 1, 1);
            }
            if (burstAt < 0) player.tile = translate(fight.dusk.tile, SIZE, 1);
        });
        assert.ok(burstAt > 0, "he charged the burst after a slash");
        if (away) {
            assert.equal(fight.blastHits, 0);
        } else {
            assert.equal(fight.blastHits, 1);
            assert.ok(world.blinded > 0);
            assert.ok(edgeDistance(fight.dusk.tile, SIZE, player.tile) > 1, "knocked back");
            assert.ok(player.hp <= 99 - BLAST_DAMAGE.min);
        }
        assert.ok(BLAST_LANDS > 0);
    }
});

test("falling rocks: one aimed at you, a direct hit knocks you out", () => {
    const { fight, run, player, world } = setup({ seed: 8 });
    fight.skipTo("dusk");
    player.tile = clear(fight);
    let rocksAt: Tile | null = null;
    run(20, () => {
        if (!rocksAt && fight.rocks.length > 0) rocksAt = fight.rocks.find((r) => sameTile(r.tile, player.tile))?.tile ?? null;
    });
    assert.ok(rocksAt, "one rock comes down on the player's tile");
    assert.equal(world.stunned, ROCK_STUN);
    assert.ok(fight.rockHits >= 1);
});

test("his last form's first attack is twice as likely to be the style you aren't praying", () => {
    let ranged = 0;
    const n = 300;
    for (let seed = 1; seed <= n; seed++) {
        const { fight, run, player, attacks } = setup({ seed });
        fight.skipTo("enraged");
        player.overhead = "melee";
        run(ENRAGE_SPAWN + 13 + 3, () => {
            if (fight.prison) player.tile = fight.prison.gap;
            const d = fight.dusk.tile;
            if (!fight.prison) player.tile = translate(d, 6, 2);
        });
        const first = attacks.find((a) => a.attack.kind === "enraged-melee" || a.attack.kind === "enraged-ranged");
        if (first?.attack.kind === "enraged-ranged") ranged++;
    }
    const share = ranged / n;
    assert.ok(share > 0.55 && share < 0.78, `ranged first ${share}`);
});

test("the prison ring is the 16 tiles around a 3x3", () => {
    const centre = tile(30, 30);
    const ring = prisonRing(centre);
    assert.equal(ring.length, 16);
    assert.equal(new Set(ring.map((t) => `${t.x},${t.z}`)).size, 16);
    for (const t of ring) assert.equal(Math.max(Math.abs(t.x - 30), Math.abs(t.z - 30)), 2);
});

test("both have 450 hitpoints", () => {
    const { fight } = setup();
    assert.equal(fight.dusk.hp, HITPOINTS);
    assert.equal(fight.dawn.hp, HITPOINTS);
});
