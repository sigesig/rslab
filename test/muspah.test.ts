import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, chebyshev, sameTile, tile, tileKey } from "../src/core/tile.js";
import {
    ARENA,
    AttackRoll,
    CENTRE,
    CENTRE_OF,
    CLEAR_MIND_DRAIN,
    CLOUD_SAFE_TILES,
    CORRUPTION_INTERVAL,
    FINAL_HP,
    HOME,
    MAX_HP,
    MESSAGES,
    MuspahFight,
    PLAYER_START,
    SHIELD_POINTS,
    launchTile,
    rayTiles,
    shockwaveTiles,
    under,
} from "../src/bosses/muspah/muspah.js";

const inArena = (t: Tile) => t.x >= ARENA.minX && t.x <= ARENA.maxX && t.z >= ARENA.minZ && t.z <= ARENA.maxZ;

function setup(opts: { spawn?: "ranged" | "melee"; seed?: number; at?: Tile; roll?: AttackRoll } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 5));
    const player = new SimPlayer("p", opts.at ?? PLAYER_START);
    player.hp = 9999;
    const fight = new MuspahFight(fx, inArena, player, opts.roll ?? (() => 0), opts.spawn ?? "ranged");
    const messages: string[] = [];
    const hits: number[] = [];
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            fight.tick();
            for (const e of fx.drain()) {
                if (e.kind === "message") messages.push(e.text);
                if (e.kind === "hit") hits.push(e.damage);
            }
        }
    };
    return { fx, player, fight, run, messages, hits };
}

test("ranged form swaps after 100 damage, melee after 80 and at least 4 hits", () => {
    const { fight, run, player } = setup({ spawn: "ranged" });
    run(3);
    fight.hitBoss(99);
    assert.equal(fight.specialDue, false);
    fight.hitBoss(1);
    assert.equal(fight.specialDue, true);
    assert.equal(fight.attack(false, 0), true);
    assert.equal(fight.busy, true);
    run(1);
    assert.equal(fight.form, "melee");
    assert.ok(fight.hasSpike(player.tile, ["warning"]), "a swap slams a spike under the player");
    assert.ok(fight.spikes.size >= 3 && fight.spikes.size <= 5, "plus 2-4 more round the arena");

    fight.hitBoss(40);
    fight.hitBoss(40);
    fight.hitBoss(1);
    assert.equal(fight.specialDue, false, "80 damage in 3 hits is not enough after the first swap");
    fight.hitBoss(1);
    assert.equal(fight.specialDue, true);
    run(6);
    assert.equal(fight.attack(false, 0), true);
    run(1);
    assert.equal(fight.form, "ranged");
});

test("a spike warns for 2 ticks, rises, then impales: 15-25 damage the tick it throws you aside, 75% heals the Muspah", () => {
    const { fight, run, player, hits } = setup();
    fight.boss.hp = 500;
    const start = player.tile;
    fight.slam([start]);
    run(2);
    assert.ok(fight.hasSpike(start, ["rising"]));
    assert.equal(hits.length, 0);
    run(1);
    assert.ok(fight.hasSpike(start, ["solid"]));
    assert.ok(!sameTile(player.tile, start), "thrown off the spike");
    assert.equal(chebyshev(player.tile, start), 1);
    assert.equal(hits.length, 1, "the hit shows the same tick the spike throws you");
    assert.ok(hits[0] >= 15 && hits[0] <= 25);
    assert.equal(fight.boss.hp, 500 + Math.floor(hits[0] * 0.75));
    assert.deepEqual(fight.spikeHeals, [Math.floor(hits[0] * 0.75)], "the heal is there for a heal splat");
    run(1);
    assert.equal(hits.length, 1);
    assert.deepEqual(fight.spikeHeals, []);
});

test("the first special follows the spawn form (ranged: clouds, melee: homing), the other comes at 50%", () => {
    const ranged = setup({ spawn: "ranged" });
    ranged.run(3);
    ranged.fight.hitBoss(MAX_HP - 636);
    assert.equal(ranged.fight.attack(false, 0), true);
    assert.deepEqual(ranged.fight.specials, ["clouds"]);
    assert.equal(ranged.fight.form, "teleport");
    ranged.run(4);
    assert.ok(ranged.fight.clouds.length > 0, "the first hop leaves clouds");
    ranged.run(9);
    assert.equal(ranged.fight.form, "melee", "comes back in melee form");
    ranged.fight.hitBoss(220);
    ranged.run(6);
    assert.equal(ranged.fight.attack(false, 0), true);
    assert.deepEqual(ranged.fight.specials, ["clouds", "homing"]);

    const melee = setup({ spawn: "melee" });
    melee.run(3);
    melee.fight.hitBoss(MAX_HP - 636);
    assert.equal(melee.fight.attack(false, 0), true);
    assert.deepEqual(melee.fight.specials, ["homing"]);
});

test("homing spikes are existing spikes away from the player, step 1 tile per 2 ticks and harden after 34", () => {
    const { fight, run, player } = setup({ spawn: "melee", at: tile(31, 25) });
    fight.slam([tile(25, 25), tile(31, 26), tile(31, 40)]);
    run(3);
    assert.equal([...fight.spikes.values()].filter((s) => s.stage === "solid").length, 3);
    fight.hitBoss(MAX_HP - 636);
    assert.equal(fight.attack(true, 0), true);
    const homing = [...fight.spikes.values()].filter((s) => s.stage === "homing");
    assert.ok(homing.length >= 2);
    assert.ok(!homing.some((s) => sameTile(s.tile, tile(31, 26))), "never the spike beside the player");
    assert.ok(homing.every((s) => !under(fight.boss.tile, s.tile)));
    const west = homing.find((s) => sameTile(s.tile, tile(25, 25)));
    assert.ok(west);
    run(1);
    assert.ok(sameTile(west.tile, tile(25, 25)));
    run(1);
    assert.ok(sameTile(west.tile, tile(26, 25)), "one orthogonal step towards the player");
    player.tile = tile(40, 40);
    run(34);
    assert.ok([...fight.spikes.values()].every((s) => s.stage === "solid"), "they harden after 34 ticks");
});

test("a homing spike reaching the player hits 8-16", () => {
    const { fight, run, player, hits } = setup({ spawn: "melee", at: tile(31, 25) });
    fight.slam([tile(28, 25)]);
    run(3);
    fight.hitBoss(MAX_HP - 636);
    fight.attack(true, 0);
    const spike = [...fight.spikes.values()].find((s) => s.stage === "homing" && sameTile(s.tile, tile(28, 25)));
    assert.ok(spike);
    run(8);
    const damage = hits.filter((h) => h >= 8 && h <= 16);
    assert.equal(damage.length >= 1, true, "hit on reaching the player");
    assert.ok(!sameTile(player.tile, spike.tile));
});

test("shockwave rays stop at the first spike; the spike's tile is still hit", () => {
    const centre = tile(0, 0);
    const blocked = (t: Tile) => sameTile(t, tile(3, 0));
    const reached = shockwaveTiles(centre, blocked);
    assert.ok(reached.has(tileKey(tile(3, 0))));
    assert.ok(!reached.has(tileKey(tile(4, 0))), "the tile behind the spike is safe");
    assert.ok(reached.has(tileKey(tile(4, 3))));
    assert.ok(reached.has(tileKey(tile(-4, 0))));
    assert.ok(reached.has(tileKey(tile(20, 20))));
    const diag = rayTiles(centre, tile(2, 2));
    assert.deepEqual(
        diag.map(tileKey),
        [tile(0, 0), tile(0, 1), tile(1, 0), tile(1, 1), tile(1, 2), tile(2, 1), tile(2, 2)].map(tileKey),
        "diagonal steps include both side tiles, so two spikes touching at a corner block",
    );
});

test("below 127 it teleports home, releases the shockwave 3 ticks after arriving and raises the shield 2 later", () => {
    const behind = setup({ at: tile(31, 25) });
    behind.fight.slam([tile(31, 27)]);
    behind.run(3);
    behind.fight.hitBoss(MAX_HP - 120);
    assert.equal(behind.fight.finalTriggered, true);
    assert.equal(behind.fight.attack(false, 0), true);
    behind.run(4);
    assert.ok(sameTile(behind.fight.boss.tile, HOME));
    behind.run(3);
    assert.ok(behind.fight.shockwaveAt >= 0);
    assert.equal(behind.fight.corruptionLeft, 0, "safe behind the spike");
    behind.run(2);
    assert.equal(behind.fight.form, "shield");
    assert.equal(behind.fight.shield, SHIELD_POINTS);
    assert.ok(behind.messages.includes(MESSAGES.shield));

    const open = setup({ at: tile(31, 25) });
    open.run(3);
    open.fight.hitBoss(MAX_HP - 120);
    open.fight.attack(false, 0);
    open.run(7);
    assert.ok(open.fight.lastShockwave.some((r) => sameTile(r.tile, open.player.tile)));
    assert.equal(open.fight.corruptionLeft, 6 + 12 + 18, "the shockwave corrupts twice as hard");
});

test("spikes under the Muspah block the shockwave too", () => {
    const { fight, run } = setup({ at: tile(31, 25) });
    fight.slam([tile(31, 32)]);
    run(3);
    fight.hitBoss(MAX_HP - 120);
    fight.attack(false, 0);
    run(7);
    assert.ok(!fight.lastShockwave.some((r) => sameTile(r.tile, tile(31, 25))));
    assert.ok(under(HOME, tile(31, 32)));
});

test("with the shield up hits do nothing, Smite drains a quarter, each of its attacks drains 2 and Soul Split heals half", () => {
    let damage = 0;
    const { fight, run, player } = setup({ roll: () => damage });
    run(3);
    fight.hitBoss(MAX_HP - 120);
    fight.attack(false, 0);
    run(9);
    assert.equal(fight.form, "shield");
    const hp = fight.boss.hp;
    assert.equal(fight.hitBoss(40), 0);
    assert.equal(fight.shield, SHIELD_POINTS);
    assert.equal(fight.hitBoss(40, true), 0);
    assert.equal(fight.shield, SHIELD_POINTS - 10);
    assert.equal(fight.boss.hp, hp);

    run(2);
    damage = 0;
    player.overhead = "magic";
    (fight as unknown as { landed(d: number, delay: number): void }).landed(0, 0);
    assert.equal(fight.shield, SHIELD_POINTS - 12);
    (fight as unknown as { landed(d: number, delay: number): void }).landed(20, 0);
    assert.equal(fight.shield, SHIELD_POINTS - 14 + 10);

    fight.hitBoss(400, true);
    assert.equal(fight.form, "final", "Smite breaks it");
    assert.equal(fight.boss.hp, hp, "back to its hitpoints from before the shield");
    assert.ok(fight.spikes.size > 0, "the shield breaking grows spikes");
    fight.hitBoss(hp);
    assert.equal(fight.dead, true);
});

test("shield skip: at 0 hitpoints in the window and not hit again, it skips the shield on 1 hitpoint", () => {
    const skip = setup();
    skip.run(3);
    skip.fight.hitBoss(MAX_HP - 120);
    skip.fight.attack(false, 0);
    skip.run(2);
    skip.fight.hitBoss(500);
    assert.equal(skip.fight.boss.hp, 0);
    assert.equal(skip.fight.dead, false, "it can't die before the shield");
    skip.run(7);
    assert.equal(skip.fight.form, "final");
    assert.equal(skip.fight.boss.hp, 1);
    assert.ok(skip.messages.includes(MESSAGES.skip));

    const failed = setup();
    failed.run(3);
    failed.fight.hitBoss(MAX_HP - 120);
    failed.fight.attack(false, 0);
    failed.run(2);
    failed.fight.hitBoss(500);
    failed.fight.hitBoss(3);
    failed.run(7);
    assert.equal(failed.fight.form, "shield", "hitting it again at 0 brings the shield up anyway");
});

test("magic: Protect from Magic on the check tick blocks it, otherwise it corrupts prayer 3, 6 and 9", () => {
    const blocked = setup({ roll: (_s, max) => max });
    blocked.run(3);
    blocked.player.overhead = "magic";
    (blocked.fight as unknown as { magic(): void }).magic();
    blocked.run(5);
    assert.deepEqual(blocked.hits, [0]);
    assert.equal(blocked.fight.corruptionLeft, 0);

    const late = setup({ roll: (_s, max) => max });
    late.run(3);
    (late.fight as unknown as { magic(): void }).magic();
    late.run(3);
    late.player.overhead = "magic";
    late.run(1);
    assert.deepEqual(late.hits, [36], "praying after the check halves it");
    assert.equal(late.fight.corruptionLeft, 18);
    late.run(CORRUPTION_INTERVAL);
    assert.equal(late.player.stats.prayer, 99 - 3);
    late.run(CORRUPTION_INTERVAL * 2);
    assert.equal(late.player.stats.prayer, 99 - 18);
    assert.ok(late.messages.includes(MESSAGES.corrupted));
});

test("melee: every tick you stand still adds 1 max hit and 5% through Protect from Melee", () => {
    const { fight, run, player, hits } = setup({ spawn: "melee", roll: (_s, max) => max });
    run(3);
    player.overhead = "melee";
    (fight as unknown as { melee(still: number): void }).melee(0);
    run(1);
    (fight as unknown as { melee(still: number): void }).melee(10);
    run(1);
    (fight as unknown as { melee(still: number): void }).melee(40);
    run(1);
    player.overhead = null;
    (fight as unknown as { melee(still: number): void }).melee(4);
    run(1);
    assert.deepEqual(hits, [0, 22, 27, 38]);
});

test("lightning clouds drift one tile a tick and hit for up to 20", () => {
    const { fight, run } = setup({ spawn: "ranged" });
    run(3);
    fight.hitBoss(MAX_HP - 636);
    fight.attack(false, 0);
    run(4);
    const cloud = fight.clouds[0];
    assert.ok(cloud);
    const from = cloud.tile;
    run(1);
    if (fight.clouds.includes(cloud)) assert.equal(chebyshev(from, cloud.tile), 1);
    assert.ok(chebyshev(CENTRE, from) <= 8);
});

test("practice skipToShield: the next hit after it sends the shockwave, with no 75% or 50% special first", () => {
    const { fight, run } = setup({ spawn: "ranged" });
    run(3);
    fight.skipToShield();
    assert.equal(fight.boss.hp, FINAL_HP + 1);
    fight.hitBoss(5);
    for (let i = 0; i < 20 && !fight.shockwaveStarted; i++) {
        fight.attack(false, 0);
        run(1);
    }
    assert.equal(fight.shockwaveStarted, true);
});

test("its spit leaves from the front of its body a tile up, the orb from high over its middle", () => {
    assert.ok(sameTile(launchTile(HOME, tile(31, 25), 244), tile(31, 32)), "player due south: the south edge");
    assert.ok(sameTile(launchTile(HOME, tile(40, 45), 244), tile(32, 35)), "diagonal: inside the body, not its corner");
    assert.ok(sameTile(launchTile(HOME, CENTRE, 244), CENTRE));

    const { fx, fight, run, player } = setup({ at: tile(31, 25) });
    run(3);
    (fight as unknown as { ranged(): void }).ranged();
    const spit = fx.drain().find((e) => e.kind === "projectile");
    assert.ok(spit && spit.kind === "projectile");
    assert.ok(sameTile(spit.from as Tile, launchTile(fight.boss.tile, player.tile, 244)));
    assert.equal(spit.heights?.start, 128);

    (fight as unknown as { magic(): void }).magic();
    const events = [];
    for (let i = 0; i < 2; i++) {
        fx.tick();
        fight.tick();
        events.push(...fx.drain());
    }
    const orb = events.find((e) => e.kind === "projectile");
    assert.ok(orb && orb.kind === "projectile");
    assert.ok(sameTile(orb.from as Tile, CENTRE_OF(fight.boss.tile)));
    assert.equal(orb.heights?.start, 400);
});

test("no lightning cloud crosses the wiki's safe tile", () => {
    for (let seed = 1; seed <= 20; seed++) {
        const { fight, run } = setup({ spawn: "ranged", seed });
        run(3);
        fight.hitBoss(MAX_HP - 636);
        fight.attack(false, 0);
        for (let i = 0; i < 20; i++) {
            run(1);
            for (const cloud of fight.clouds) assert.ok(!CLOUD_SAFE_TILES.some((t) => sameTile(t, cloud.tile)));
        }
    }
});

test("enchanted sapphire bolts drain 33 from the shield 1 time in 4", () => {
    const { fight, run } = setup();
    run(3);
    fight.hitBoss(MAX_HP - 120);
    fight.attack(false, 0);
    run(9);
    assert.equal(fight.form, "shield");
    let procs = 0;
    for (let i = 0; i < 40 && fight.form === "shield"; i++) {
        const before = fight.shield;
        fight.hitBoss(0, false, true);
        assert.equal(fight.shield, before, "a miss never procs");
        fight.hitBoss(5, false, true);
        if (fight.shield < before) {
            procs++;
            assert.equal(fight.shield, Math.max(0, before - CLEAR_MIND_DRAIN));
        }
    }
    assert.ok(procs >= 1);
    assert.equal(fight.form as string, "final", "a few procs break the 75-point shield");
});
