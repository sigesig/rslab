import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, tile, tileKey, translate } from "../src/core/tile.js";
import {
    BOSS_SW,
    CENTRE,
    DELVES,
    DoomFight,
    PLAYER_START,
    SHIELD_POOL,
    carDestination,
    combatLevelOf,
    delveOf,
    edgeDistance,
    linePath,
    onFloor,
} from "../src/bosses/doom/doom.js";

function setup(opts: { level?: number; seed?: number; at?: Tile; str?: number } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 3));
    const player = new SimPlayer("p", opts.at ?? PLAYER_START);
    let restored = 0;
    let envenomed = 0;
    const fight = new DoomFight(
        fx,
        player,
        {
            walkable: onFloor,
            roll: (_style, max) => max,
            envenom: () => envenomed++,
            strengthBonus: () => opts.str ?? 0,
            restore: (hp) => (restored += hp),
            bossSpot: () => {},
            playOn: () => {},
        },
        opts.level ?? 1,
    );
    const events: FxEvent[] = [];
    let hits = 0;
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            fight.tick();
            for (const e of fx.drain()) {
                events.push(e);
                if (e.kind === "hit") hits += e.damage;
                if (e.kind === "teleport") player.tile = e.to;
            }
        }
    };
    return { fx, player, fight, run, events, hits: () => hits, restored: () => restored, envenomed: () => envenomed };
}

const until = (s: ReturnType<typeof setup>, done: () => boolean, max = 400) => {
    for (let i = 0; i < max && !done(); i++) s.run(1);
    assert.ok(done(), "condition never came true");
};

test("wiki numbers: combat levels, hitpoints and attack speeds by delve", () => {
    assert.deepEqual(
        [1, 2, 3, 4, 5, 6, 7, 8].map(combatLevelOf),
        [558, 608, 658, 708, 758, 808, 858, 908],
    );
    assert.deepEqual(
        DELVES.map((d) => d.hitpoints),
        [525, 550, 575, 600, 625, 650, 650, 675],
    );
    assert.deepEqual(
        DELVES.map((d) => d.attackSpeed),
        [6, 6, 5, 5, 5, 5, 4, 4],
    );
    assert.equal(delveOf(12).hitpoints, 625);
    assert.equal(delveOf(12).doubleRock, true);
});

test("it digs out a few ticks in, then attacks; an orb prayed against does nothing", () => {
    const s = setup();
    assert.equal(s.fight.present, false);
    s.run(4);
    assert.equal(s.fight.present, true);
    assert.equal(s.fight.boss.hp, 525);
    s.player.overhead = "magic";
    let prayedAll = true;
    for (let i = 0; i < 40; i++) {
        const before = s.fight.orbsPrayed + s.fight.orbsLanded;
        const style = s.events.filter((e) => e.kind === "projectile" && e.spot.includes("standard_projectile")).pop();
        if (style && style.kind === "projectile") s.player.overhead = style.spot.endsWith("magic") ? "magic" : style.spot.endsWith("range") ? "missiles" : "melee";
        s.run(1);
        if (s.fight.orbsLanded > 0 && s.fight.orbsPrayed + s.fight.orbsLanded > before) prayedAll = false;
    }
    assert.ok(s.fight.orbsPrayed > 0, "no orb landed in 40 ticks");
    assert.ok(prayedAll);
    assert.equal(s.fight.taken.orb, 0);
});

test("an orb hits on the tick it is drawn landing", () => {
    const s = setup({ seed: 9 });
    s.player.overhead = null;
    until(s, () => s.events.some((e) => e.kind === "projectile" && e.spot.includes("standard_projectile")));
    const shot = s.events.find((e) => e.kind === "projectile" && e.spot.includes("standard_projectile"))!;
    assert.equal(shot.kind, "projectile");
    const ticks = (shot as { ticks: number }).ticks;
    const before = s.fight.orbsLanded;
    s.run(ticks - 1);
    assert.equal(s.fight.orbsLanded, before);
    s.run(1);
    assert.equal(s.fight.orbsLanded, before + 1);
});

test("a kill leaves a burrow hole; descending starts the next delve at the south wall", () => {
    const s = setup();
    s.run(5);
    s.fight.boss.hp = 0;
    s.run(1);
    assert.equal(s.fight.dead, true);
    assert.equal(s.fight.hole, null);
    s.run(5);
    assert.deepEqual(s.fight.hole, BOSS_SW);
    s.player.tile = tile(26, 33);
    s.fight.descend();
    s.run(1);
    assert.equal(s.fight.level, 2);
    assert.deepEqual(s.player.tile, PLAYER_START);
    s.run(4);
    assert.equal(s.fight.present, true);
    assert.equal(s.fight.boss.hp, 550);
    assert.equal(s.fight.delveTimes.length, 1);
});

test("the shield (delve 3+) only takes demonbane, and its charge restarts on every demonbane hit", () => {
    const s = setup({ level: 3 });
    s.run(5);
    s.fight.boss.hp = 300;
    until(s, () => s.fight.form === "shielded");
    assert.equal(s.fight.shownHp.now, SHIELD_POOL);
    assert.equal(s.fight.bossHit(40, "ranged", false), 0);
    assert.equal(s.fight.shownHp.now, SHIELD_POOL);
    const charge = s.fight.charge!;
    s.run(3);
    assert.equal(s.fight.bossHit(40, "melee", true), 40);
    assert.equal(s.fight.shownHp.now, SHIELD_POOL - 40);
    assert.ok(s.fight.charge!.endsAt > charge.endsAt);
    assert.ok(s.fight.boss.hp >= 300);
});

test("from delve 5 a broken shield sends it underground: rocks fall, it zooms twice and surfaces", () => {
    const s = setup({ level: 5 });
    s.run(5);
    s.fight.boss.hp = 400;
    until(s, () => s.fight.form === "shielded");
    s.fight.bossHit(SHIELD_POOL, "melee", true);
    until(s, () => s.fight.form === "burrowed", 20);
    assert.ok(s.fight.boss.hp >= 400);
    until(s, () => s.fight.rocks.size > 5, 40);
    until(s, () => s.fight.form === "fight", 200);
    assert.ok(s.events.some((e) => e.kind === "spot" && e.spot === "spotanim.dt2_guardian_rock_fall"));
});

test("a melee hit during the beam charge punishes it; ranged and magic are prayed against", () => {
    const s = setup({ str: 100 });
    s.run(5);
    let charged = false;
    for (let i = 0; i < 600 && !charged; i++) {
        s.run(1);
        charged = s.fight.charge?.kind === "melee";
    }
    assert.ok(charged, "no melee charge");
    const hp = s.fight.boss.hp;
    assert.equal(s.fight.bossHit(30, "ranged", false), 0);
    assert.equal(s.fight.bossHit(30, "melee", false), 30);
    assert.equal(s.fight.charge, null);
    s.run(1);
    assert.equal(s.fight.boss.hp, hp - 30 - 20);
    assert.equal(s.fight.punishes, 1);
});

test("larvae: a plain hit does 1, demonbane 2; prayed styles do nothing", () => {
    const s = setup({ level: 4 });
    s.run(5);
    for (let i = 0; i < 400 && s.fight.larvae.length === 0; i++) s.run(1);
    const larva = s.fight.larvae[0];
    assert.ok(larva, "no larva dropped");
    const prayed = larva.kind === "magic" ? "melee" : "magic";
    assert.equal(s.fight.larvaHit(larva, prayed, true), 0);
    const open = larva.kind === "magic" ? "magic" : "ranged";
    assert.equal(s.fight.larvaHit(larva, open, false), 1);
    assert.equal(s.fight.larvaHit(larva, open, true), 1);
    assert.equal(larva.alive, false);
});

test("from delve 3 a damaging hit sprays acid that burns and envenoms", () => {
    const s = setup({ level: 3 });
    s.run(5);
    s.fight.bossHit(10, "ranged", false);
    s.run(2);
    assert.ok(s.fight.acid.size > 0);
    const acid = [...s.fight.acid.values()][0];
    s.player.tile = acid.tile;
    const before = s.hits();
    s.run(2);
    assert.ok(s.hits() > before);
    assert.ok(s.envenomed() > 0);
});

test("geometry: edge distance, car destinations stay in the arena, lines are Bresenham", () => {
    assert.equal(edgeDistance(BOSS_SW, 5, translate(BOSS_SW, -1, 0)), 1);
    assert.equal(edgeDistance(BOSS_SW, 5, translate(BOSS_SW, 2, 2)), 0);
    assert.equal(edgeDistance(BOSS_SW, 5, tile(BOSS_SW.x + 9, BOSS_SW.z)), 5);
    for (const p of [tile(20, 24), tile(43, 49), tile(31, 26), tile(42, 37)]) {
        const d = carDestination(CENTRE, p);
        assert.ok(onFloor(d), `destination ${tileKey(d)} off the floor`);
    }
    const line = linePath(tile(0, 0), tile(4, 2));
    assert.deepEqual(line[line.length - 1], tile(4, 2));
    assert.equal(line.length, 4);
});

/** The ticks (from [from]) an animation or spot of [name] was played on. */
function ticksOf(s: ReturnType<typeof setup>, name: string, ticks: number): number[] {
    const out: number[] = [];
    for (let i = 1; i <= ticks; i++) {
        const seen = s.events.length;
        s.run(1);
        if (s.events.slice(seen).some((e) => (e.kind === "npc-anim" && e.seq === name) || ((e.kind === "spot" || e.kind === "projectile") && e.spot === name))) out.push(i);
    }
    return out;
}

function shielded(level: number, seed = 3) {
    const s = setup({ level, seed });
    s.run(5);
    s.fight.boss.hp = 400;
    until(s, () => s.fight.form === "shielded");
    return s;
}

test("captures: a broken shield digs in at once, is underground 5 ticks later and pays 4 + 1 per 2 ticks it stood", () => {
    const s = shielded(8);
    s.run(10);
    const before = s.fight.boss.hp;
    s.fight.bossHit(SHIELD_POOL, "ranged", true);
    assert.equal(s.fight.shieldBroken, true);
    assert.equal(s.fight.bossHit(50, "ranged", true), 0);
    s.run(4);
    assert.equal(s.fight.form, "shielded");
    s.run(1);
    assert.equal(s.fight.form, "burrowed");
    assert.equal(s.fight.boss.hp, before);
    s.run(2);
    assert.equal(before - s.fight.boss.hp, 4 + 5);
});

test("captures: its own beam lands a tick after it fires and the shield ends 2 ticks after, at no cost", () => {
    const s = shielded(8);
    const fired = ticksOf(s, "seq.dom_beam_fire", 17);
    assert.deepEqual(fired, [17]);
    const beam = s.fight.taken.beam;
    s.run(1);
    assert.equal(s.fight.taken.beam - beam, 99);
    const dug = ticksOf(s, "seq.dom_burrow", 3);
    assert.deepEqual(dug, [1]);
});

test("captures: larvae reaching a shielded Doom heal the shield, not its hitpoints", () => {
    const s = shielded(8);
    s.fight.bossHit(200, "ranged", true);
    const hp = s.fight.boss.hp;
    let guard = 0;
    while (s.fight.charges === 0 && guard++ < 60) {
        if (s.fight.charge && s.fight.charge.endsAt - s.fight.ticks < 3) s.fight.bossHit(1, "ranged", true);
        s.run(1);
    }
    assert.ok(s.fight.charges > 0);
    assert.equal(s.fight.boss.hp, hp);
    assert.ok(s.fight.bossHeals.length > 0);
});

test("captures: after surfacing it attacks 5 ticks on, the earth rises 6 on, 5 waves from 27 on, 2 apart, and it attacks the tick after", () => {
    for (let seed = 1; seed <= 12; seed++) {
        const s = shielded(8, seed);
        s.player.tile = tile(41, 47);
        s.fight.bossHit(SHIELD_POOL, "ranged", true);
        until(s, () => s.fight.form === "burrowed", 10);
        until(s, () => s.fight.form === "fight", 120);
        s.player.tile = s.fight.centre.x > 31 ? tile(20, 48) : tile(42, 48);
        const surfaced = s.fight.ticks;
        const attacks: number[] = [];
        let rocks = 0;
        const waves: number[] = [];
        let nodes = -1;
        for (let i = 1; i <= 36; i++) {
            const seen = s.events.length;
            const wave = s.fight.taken.shockwave;
            s.player.hp = 99;
            s.run(1);
            const names = s.events.slice(seen).flatMap((e) => (e.kind === "npc-anim" ? [e.seq] : []));
            if (names.some((n) => n === "seq.dom_standard_range_attack" || n === "seq.dom_rock_throw_attack")) attacks.push(s.fight.ticks - surfaced);
            if (names.includes("seq.dom_rock_throw_attack") && i <= 27) rocks++;
            if (s.fight.taken.shockwave > wave) waves.push(s.fight.ticks - surfaced);
            if (nodes < 0 && s.fight.nodes.some((n) => !n.gone)) nodes = s.fight.ticks - surfaced;
        }
        assert.equal(attacks[0], 5, `seed ${seed}`);
        assert.equal(nodes, 6);
        assert.ok(s.fight.nodes.length >= 14 && s.fight.nodes.length <= 27);
        assert.ok(rocks >= 1, `seed ${seed}: no rock throw before the waves`);
        assert.deepEqual(waves, [27, 29, 31, 33, 35]);
        assert.ok(attacks.filter((t) => t < 36).every((t) => t <= 17), `seed ${seed}: ${attacks}`);
        assert.ok(attacks.includes(36), `seed ${seed}: ${attacks}`);
    }
});

test("captures: standing diagonally beside it draws the tongue; two tiles off it never does", () => {
    for (const [at, tongue] of [[tile(28, 34), true], [tile(27, 33), false]] as const) {
        const s = setup({ at });
        const seen = ticksOf(s, "seq.dom_melee_attack", 30);
        assert.equal(seen.length > 0, tongue);
    }
});

test("captures: larvae go straight until level then diagonally, and are gone after 30 ticks", () => {
    const s = setup({ level: 4 });
    s.run(5);
    until(s, () => s.fight.larvae.length > 0);
    const larva = s.fight.larvae[0];
    larva.npc.tile = tile(CENTRE.x - 9, CENTRE.z - 4);
    const born = larva.bornAt;
    const trail: string[] = [];
    while (larva.alive && s.fight.ticks < born + 40) {
        const at = tileKey(larva.npc.tile);
        if (trail[trail.length - 1] !== at) trail.push(at);
        s.run(1);
    }
    assert.deepEqual(trail.slice(0, 7), [22, 23, 24, 25, 26, 27, 28].map((x, i) => tileKey(tile(x, i < 6 ? 33 : 34))));
    const stuck = setup({ level: 4 });
    stuck.run(5);
    until(stuck, () => stuck.fight.larvae.length > 0);
    const walled = stuck.fight.larvae[0];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (dx || dz) stuck.fight.rocks.set(tileKey(translate(walled.npc.tile, dx, dz)), translate(walled.npc.tile, dx, dz));
    until(stuck, () => walled.gone, 31);
    assert.equal(stuck.fight.ticks - walled.bornAt, 30);
});

test("captures: a spray of acid is a chain from 3 tiles out, never on the player's tile", () => {
    const s = setup({ level: 8 });
    s.run(5);
    for (let i = 0; i < 40; i++) {
        s.player.hp = 99;
        if (s.fight.charge) {
            s.run(1);
            continue;
        }
        s.fight.acid.clear();
        s.player.tile = translate(CENTRE, 6, 0);
        s.fight.bossHit(1, "ranged", false);
        s.run(1);
        const tiles = [...s.fight.acid.values()].map((a) => a.tile);
        assert.ok(tiles.length >= 1 && tiles.length <= 4);
        assert.ok(tiles.some((t) => [translate(CENTRE, 3, 0), translate(CENTRE, -3, 0), translate(CENTRE, 0, 3), translate(CENTRE, 0, -3)].some((f) => tileKey(f) === tileKey(t))));
        assert.ok(!tiles.some((t) => tileKey(t) === tileKey(s.player.tile)));
        s.fight.boss.hp = 675;
        s.player.hp = 99;
    }
});
