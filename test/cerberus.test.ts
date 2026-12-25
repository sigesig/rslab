import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, tile } from "../src/core/tile.js";
import {
    ARENA,
    ATTACK_SPEED,
    Attack,
    CerberusFight,
    HOWL_SPEED,
    SIT_TICKS,
    FLAME_DAMAGE,
    HITPOINTS,
    LAVA_LANDING,
    LAVA_TICK,
    PLAYER_START,
    SOUL_DAMAGE,
    SOUL_DRAIN,
    SOUL_FIRST,
    SOUL_GAP,
    STAND_TICKS,
    TRIPLE_GAP,
    besideBox,
    inArena,
    scheduled,
} from "../src/bosses/cerberus/cerberus.js";

function setup(opts: { seed?: number; at?: Tile; spectral?: boolean } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 5));
    const player = new SimPlayer("p", opts.at ?? PLAYER_START);
    const fight = new CerberusFight(fx, player, {
        walkable: inArena,
        soulDrain: () => (opts.spectral ? 15 : SOUL_DRAIN),
        soulDamage: () => SOUL_DAMAGE,
        lavaDamage: () => LAVA_TICK,
    });
    const attacks: { at: number; attack: Attack }[] = [];
    const hits: { at: number; damage: number; source?: string }[] = [];
    const run = (n: number, each?: () => void) => {
        for (let i = 0; i < n; i++) {
            each?.();
            fx.tick();
            for (const attack of fight.tick()) attacks.push({ at: fight.ticks, attack });
            for (const e of fx.drain()) if (e.kind === "hit") hits.push({ at: fight.ticks, damage: e.damage, source: e.source });
        }
    };
    return { fx, player, fight, attacks, hits, run };
}

/** Into the chamber, a few tiles south of her. */
const IN_ARENA = tile(24, 30);

test("the wiki's attack pattern: triple every 10, souls every 7th under 400, lava every 5th under 200, triple first", () => {
    assert.equal(scheduled(1, 600), "triple");
    assert.equal(scheduled(11, 600), "triple");
    assert.equal(scheduled(21, 100), "triple");
    assert.equal(scheduled(7, 600), "auto");
    assert.equal(scheduled(7, 399), "souls");
    assert.equal(scheduled(5, 399), "auto");
    assert.equal(scheduled(5, 199), "lava");
    assert.equal(scheduled(14, 199), "souls");
    assert.equal(scheduled(15, 199), "lava");
    assert.equal(scheduled(35, 150), "souls", "souls beat lava on the same attack");
    assert.equal(scheduled(28, 399), "souls");
});

test("she sits until you step into her chamber, stands up and opens with the triple attack", () => {
    const s = setup();
    s.run(5);
    assert.equal(s.fight.state, "sitting");
    assert.equal(s.attacks.length, 0);
    s.player.tile = IN_ARENA;
    s.run(SIT_TICKS);
    assert.equal(s.fight.state, "sitting");
    assert.ok(!s.fight.attackable);
    assert.ok(s.fight.flamesUp);
    s.run(1);
    assert.equal(s.fight.state, "standing");
    assert.ok(s.fight.attackable);
    s.run(STAND_TICKS);
    const first = s.attacks.filter((a) => a.attack.kind === "standard");
    assert.equal(first.length, 1);
    assert.deepEqual(first[0].attack, { ...first[0].attack, style: "magic", triple: true });
    s.run(TRIPLE_GAP * 2);
    const triple = s.attacks.filter((a) => a.attack.kind === "standard" && a.attack.triple);
    assert.deepEqual(
        triple.map((a) => (a.attack as { style: string }).style),
        ["magic", "ranged", "melee"],
    );
    assert.equal(triple[1].at - triple[0].at, TRIPLE_GAP);
    assert.equal(triple[2].at - triple[1].at, TRIPLE_GAP);
    assert.equal((triple[2].attack as { ticks: number }).ticks, 0, "the bite lands at once, whatever the distance");
});

test("standard attacks come every 6 ticks; away from her only ranged and magic", () => {
    const s = setup();
    s.player.tile = IN_ARENA;
    s.run(80);
    const standard = s.attacks.filter((a) => a.attack.kind === "standard" && !a.attack.triple);
    assert.ok(standard.length > 5);
    for (const a of standard) assert.notEqual((a.attack as { style: string }).style, "melee");
    // Each attack starts a cycle (the triple's magic starts its own, and the next comes 6 ticks after its bite).
    const starts = s.attacks.filter((a) => a.attack.kind === "standard" && (!a.attack.triple || a.attack.style === "magic"));
    for (let i = 1; i < starts.length; i++) {
        const gap = starts[i].at - starts[i - 1].at;
        const afterTriple = starts[i - 1].attack.kind === "standard" && (starts[i - 1].attack as { triple: boolean }).triple;
        assert.equal(gap, afterTriple ? ATTACK_SPEED + TRIPLE_GAP * 2 : ATTACK_SPEED);
    }
});

test("souls: three in a row, west to east, 2 ticks apart; prayed drains 30 (15 spectral), unprayed hits 30", () => {
    for (const spectral of [false, true]) {
        const s = setup({ spectral });
        s.player.tile = IN_ARENA;
        s.player.stats.prayer = 99;
        s.run(1 + SIT_TICKS + STAND_TICKS);
        s.fight.attacks = 6;
        s.fight.boss.hp = 399;
        let howl = -1;
        // Pray what the next soul throws, except the last one.
        s.run(40, () => {
            const next = s.fight.souls.find((x) => !x.attacked && x.style !== s.fight.souls[2]?.style);
            s.player.overhead = next ? (next.style === "ranged" ? "missiles" : next.style) : null;
        });
        const howls = s.attacks.filter((a) => a.attack.kind === "howl");
        const souls = s.attacks.filter((a) => a.attack.kind === "soul");
        if (howls.length === 0) continue; // the 10% skip
        howl = howls[0].at;
        assert.equal(souls.length, 3);
        assert.equal(s.attacks.find((a) => a.at > howl && a.attack.kind === "standard")!.at - howl, HOWL_SPEED);
        assert.equal(souls[0].at - howl, SOUL_FIRST);
        assert.equal(souls[1].at - souls[0].at, SOUL_GAP);
        assert.deepEqual(
            souls.map((a) => (a.attack as { soul: { row: Tile } }).soul.row.x),
            [23, 24, 25],
        );
        const soulHits = s.hits.filter((h) => h.source === "Summoned soul");
        assert.equal(soulHits.length, 1);
        assert.equal(soulHits[0].damage, SOUL_DAMAGE);
        assert.equal(s.player.stats.prayer, 99 - 2 * (spectral ? 15 : SOUL_DRAIN));
    }
});

test("lava: a pool lands on your tile; 10 on landing, 15 every 2 ticks while you stay", () => {
    const s = setup({ seed: 2 });
    s.player.tile = IN_ARENA;
    s.run(1 + SIT_TICKS + STAND_TICKS);
    s.fight.attacks = 4;
    s.fight.boss.hp = 150;
    s.run(30);
    const lava = s.attacks.find((a) => a.attack.kind === "lava");
    if (!lava) return; // the 10% skip
    const tiles = (lava.attack as { tiles: Tile[] }).tiles;
    assert.equal(tiles.length, 3);
    assert.deepEqual(tiles[0], IN_ARENA);
    const lavaHits = s.hits.filter((h) => h.source === "Lava");
    assert.equal(lavaHits[0].damage, LAVA_LANDING);
    assert.ok(lavaHits.slice(1).every((h) => h.damage === LAVA_TICK));
    for (let i = 2; i < lavaHits.length; i++) assert.equal(lavaHits[i].at - lavaHits[i - 1].at, 2);
});

test("walking back over the flames resets her: full hitpoints, the count from the start", () => {
    const s = setup();
    s.player.tile = IN_ARENA;
    s.run(20);
    s.fight.boss.hp = 300;
    assert.ok(s.fight.attacks > 0);
    s.player.tile = tile(24, 27);
    s.run(1);
    s.player.tile = tile(24, 26);
    s.run(1);
    assert.equal(s.fight.state, "sitting");
    assert.equal(s.fight.boss.hp, HITPOINTS);
    assert.equal(s.fight.attacks, 0);
    assert.equal(s.hits.filter((h) => h.source === "Flames").length, 1);
    assert.ok(s.hits.filter((h) => h.source === "Flames").every((h) => h.damage === FLAME_DAMAGE));
});

test("standing under her she holds her attacks; beside her she bites too", () => {
    const s = setup();
    s.player.tile = tile(24, 36);
    s.run(1 + SIT_TICKS + STAND_TICKS + TRIPLE_GAP * 2 + 30);
    assert.equal(s.attacks.filter((a) => a.attack.kind === "standard" && !a.attack.triple).length, 0);
    assert.ok(besideBox(tile(22, 34), 5, tile(24, 33)));
    assert.ok(!besideBox(tile(22, 34), 5, tile(21, 33)), "not diagonally");
    const b = setup({ seed: 9 });
    b.player.tile = tile(24, 33);
    b.run(200);
    const styles = new Set(b.attacks.filter((a) => a.attack.kind === "standard" && !a.attack.triple).map((a) => (a.attack as { style: string }).style));
    assert.ok(styles.has("melee"));
});

test("once she dies, the souls and lava stop", () => {
    const s = setup({ seed: 2 });
    s.player.tile = IN_ARENA;
    s.run(1 + SIT_TICKS + STAND_TICKS);
    s.fight.attacks = 13;
    s.fight.boss.hp = 150;
    s.run(8);
    s.fight.boss.hp = 0;
    s.run(1);
    assert.ok(s.fight.dead);
    const before = s.hits.length;
    s.run(30);
    assert.equal(s.hits.length, before);
    assert.equal(s.fight.pools.size, 0);
    assert.ok(ARENA.minZ > 27);
});

test("her death takes the flames down, but a soul that already threw still hits", () => {
    const s = setup({ seed: 2 });
    s.player.tile = IN_ARENA;
    s.run(1 + SIT_TICKS + STAND_TICKS);
    s.fight.attacks = 13;
    s.fight.boss.hp = 300;
    let thrownAt = -1;
    for (let i = 0; i < 40 && thrownAt < 0; i++) {
        s.run(1);
        if (s.attacks.some((a) => a.attack.kind === "soul")) thrownAt = s.fight.ticks;
    }
    assert.ok(thrownAt > 0, "a soul threw");
    s.fight.boss.hp = 0;
    s.run(1);
    assert.ok(s.fight.dead);
    assert.ok(!s.fight.flamesUp);
    assert.ok(s.hits.some((h) => h.source === "Summoned soul" && h.at === thrownAt));
    const before = s.hits.length;
    s.run(30);
    assert.equal(s.hits.length, before, "the souls that hadn't thrown are gone");
});
