import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, chebyshev, tile, tileKey } from "../src/core/tile.js";
import {
    BOMB_FLIGHT,
    ACID_PHASE_TICKS,
    ACID_POOLS,
    BACK_ROW,
    DragonfireProtection,
    PLAYER_START,
    RAPID_FIRE_SHOTS,
    SPAWN_DISTANCE,
    Standard,
    Venom,
    VorkathFight,
    WAKE_TICKS,
    dragonfireMax,
    spawnExplosion,
} from "../src/bosses/vorkath/fight.js";

interface Calls {
    attacks: { style: string; max: number; delay: number }[];
    frozen: boolean[];
    prayersOff: number;
    venom: number;
}

function setup(seed = 7, protection: DragonfireProtection = { shield: "anti", potion: "super", prayer: false }) {
    const fx = new Fx(new Rng(seed));
    const player = new SimPlayer("p", PLAYER_START, 10_000);
    const calls: Calls = { attacks: [], frozen: [], prayersOff: 0, venom: 0 };
    const fight = new VorkathFight(
        fx,
        player,
        {
            attack: (style, max, delay) => {
                calls.attacks.push({ style, max, delay });
                return 0;
            },
            magicAccurate: () => true,
            protection: () => protection,
            disablePrayers: () => calls.prayersOff++,
            envenom: () => {
                calls.venom++;
                return true;
            },
            freeze: (on) => calls.frozen.push(on),
        },
        () => true,
    );
    const run = (n: number, move?: (tick: number) => Tile) => {
        for (let i = 0; i < n; i++) {
            if (move) player.tile = move(fight.ticks);
            fx.tick();
            fight.tick([player.tile]);
        }
    };
    const wake = () => {
        fight.poke();
        run(WAKE_TICKS);
    };
    return { fx, player, fight, calls, run, wake };
}

/** Runs until the next special starts and returns which one. */
function untilSpecial(s: ReturnType<typeof setup>): "acid" | "spawn" {
    for (let i = 0; i < 100; i++) {
        s.run(1);
        if (s.fight.acid) return "acid";
        if (s.fight.spawnPhase) return "spawn";
    }
    throw new Error("no special");
}

test("dragonfire max hits follow the wiki's Vorkath protection table", () => {
    const max = (shield: DragonfireProtection["shield"], potion: DragonfireProtection["potion"], prayer: boolean, burnt = true) =>
        dragonfireMax({ shield, potion, prayer }, burnt);
    assert.equal(max("none", "none", false), 80);
    assert.equal(max("none", "none", false, false), 50);
    assert.equal(max("none", "antifire", false), 70);
    assert.equal(max("none", "super", false, false), 30);
    assert.equal(max("none", "none", true), 30);
    assert.equal(max("anti", "none", true), 20);
    assert.equal(max("wyvern", "none", false), 25);
    assert.equal(max("none", "antifire", true), 20);
    assert.equal(max("anti", "antifire", false), 10);
    assert.equal(max("none", "super", true), 10);
    assert.equal(max("wyvern", "super", true), 5);
    assert.equal(max("anti", "super", false), 0);
});

test("six standard attacks, then a special; the specials alternate", () => {
    const s = setup(3);
    s.wake();
    const seen: string[] = [];
    let standards = 0;
    let inSpecial = false;
    for (let i = 0; i < 400; i++) {
        const before = s.fight.standardsDone;
        s.run(1, (t) => tile(PLAYER_START.x + (t % 2), PLAYER_START.z));
        if (s.fight.standardsDone > before) standards++;
        const special = s.fight.acid ? "acid" : s.fight.spawnPhase ? "spawn" : null;
        if (special && !inSpecial) {
            seen.push(`${standards} ${special}`);
            standards = 0;
            s.fight.hitSpawn(0, true);
        }
        inSpecial = special !== null;
    }
    assert.ok(seen.length >= 4, seen.join());
    for (const [i, entry] of seen.entries()) {
        assert.equal(entry.split(" ")[0], "6");
        if (i > 0) assert.notEqual(entry.split(" ")[1], seen[i - 1].split(" ")[1]);
    }
    const firsts = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => setup(seed).fight.nextSpecial));
    assert.deepEqual([...firsts].sort(), ["acid", "spawn"]);
});

test("melee only when the player stands beside him (diagonals count)", () => {
    const s = setup(11);
    const picks = (at: Tile) => {
        s.player.tile = at;
        const seen = new Set<Standard>();
        for (let i = 0; i < 400; i++) seen.add(s.fight.pickStandard());
        return seen;
    };
    assert.ok(!picks(tile(32, 24)).has("melee"));
    assert.ok(picks(tile(32, 29)).has("melee"));
    assert.ok(picks(tile(28, 29)).has("melee"));
    assert.ok(picks(tile(32, 29)).has("bomb"));
});

test("acid pools land on the player's tile, never elsewhere on the back row, and clear after the phase", () => {
    for (let seed = 1; seed < 40; seed++) {
        const s = setup(seed);
        s.fight.nextSpecial = "acid";
        s.wake();
        s.player.tile = tile(26, BACK_ROW);
        untilSpecial(s);
        s.run(2, () => tile(27, BACK_ROW));
        const pools = [...s.fight.acid!.pools.values()];
        assert.equal(pools.length, ACID_POOLS);
        assert.ok(s.fight.acid!.pools.has(tileKey(tile(26, BACK_ROW))));
        for (const t of pools) {
            assert.ok(!s.fight.underVorkath(t));
            if (t.z === BACK_ROW) assert.equal(t.x, 26);
        }
        if (seed > 3) continue;
        s.run(ACID_PHASE_TICKS);
        assert.equal(s.fight.acid, null);
        assert.equal(s.fx.liveLocs.length, 0);
    }
});

test("standing in acid burns up to 10 a tick and heals Vorkath by as much", () => {
    const s = setup(5);
    s.fight.nextSpecial = "acid";
    s.wake();
    untilSpecial(s);
    s.fight.vorkath.hp = 500;
    const before = s.player.hp;
    s.run(1);
    assert.equal(s.player.hp, before);
    s.run(1);
    const burnt = before - s.player.hp;
    assert.ok(burnt >= 1 && burnt <= 10, `burnt ${burnt}`);
    assert.equal(s.fight.vorkath.hp, 500 + burnt);
    assert.equal(s.fight.current.taken.acid, burnt);
});

test("25 rapid fireballs: walking clean tiles dodges them all, standing still eats them", () => {
    const walker = setup(9);
    walker.fight.nextSpecial = "acid";
    walker.wake();
    walker.player.tile = tile(26, BACK_ROW);
    untilSpecial(walker);
    walker.run(ACID_PHASE_TICKS + 2, (t) => tile(24 + (t % 6 < 3 ? t % 3 : 3 - (t % 3)), BACK_ROW));
    const w = walker.fight.current;
    assert.equal(w.fireballsDodged + w.fireballsTaken, RAPID_FIRE_SHOTS);
    assert.equal(w.fireballsTaken, 0);

    const stander = setup(9);
    stander.fight.nextSpecial = "acid";
    stander.wake();
    stander.player.tile = tile(26, BACK_ROW);
    untilSpecial(stander);
    stander.run(4, () => tile(40, BACK_ROW));
    stander.run(4);
    assert.ok(stander.fight.current.fireballsTaken >= 3);
    assert.ok(stander.fight.current.taken.rapid >= 75);
});

test("Vorkath takes half damage during the acid phase and nothing while a spawn is out", () => {
    const s = setup(2);
    s.fight.nextSpecial = "acid";
    assert.equal(s.fight.hitVorkath(40), 0);
    s.wake();
    assert.equal(s.fight.hitVorkath(40), 40);
    untilSpecial(s);
    assert.equal(s.fight.hitVorkath(41), 20);
    s.run(ACID_PHASE_TICKS + 1, (t) => tile(22 + (t % 2), BACK_ROW));
    assert.equal(s.fight.acid, null);
    untilSpecial(s);
    assert.ok(s.fight.spawnPhase);
    assert.equal(s.fight.hitVorkath(40), 0);
});

test("the freezing breath freezes the player; the spawn lands ten tiles away and explodes for 60 at full health", () => {
    const s = setup(4);
    s.fight.nextSpecial = "spawn";
    s.wake();
    s.player.tile = tile(32, 24);
    untilSpecial(s);
    s.run(5);
    assert.deepEqual(s.calls.frozen, [true]);
    const spawn = s.fight.spawn!;
    assert.ok(spawn);
    assert.equal(chebyshev(spawn.tile, s.player.tile), SPAWN_DISTANCE);
    const before = s.player.hp;
    s.run(SPAWN_DISTANCE + 2);
    assert.equal(spawn.alive, false);
    assert.equal(before - s.player.hp, 60);
    assert.deepEqual(s.calls.frozen, [true, false]);
    assert.equal(s.fight.spawnPhase, null);
    assert.equal(s.fight.current.spawnExplosions, 1);
    assert.deepEqual(s.fight.current.spawnTicks, []);
    assert.equal(spawnExplosion(19), 30);
    assert.equal(spawnExplosion(0), 0);
});

test("a spawn thrown while the player stands against Vorkath lands where its walk reaches them", () => {
    for (let seed = 1; seed <= 40; seed++) {
        const s = setup(seed);
        s.fight.nextSpecial = "spawn";
        s.wake();
        s.player.tile = tile(32, 29);
        untilSpecial(s);
        s.run(5);
        const spawn = s.fight.spawn!;
        assert.ok(spawn, `seed ${seed}: no spawn`);
        s.run(SPAWN_DISTANCE * 2 + 2);
        assert.equal(spawn.alive, false, `seed ${seed}: spawn from ${tileKey(spawn.tile)} never reached the player`);
    }
});

test("Crumble Undead kills the spawn outright, which unfreezes the player and ends his immunity", () => {
    const s = setup(4);
    s.fight.nextSpecial = "spawn";
    s.wake();
    untilSpecial(s);
    s.run(6);
    assert.ok(s.fight.immune);
    assert.equal(s.fight.hitSpawn(3, false), 3);
    assert.equal(s.fight.hitSpawn(15, true), 35);
    assert.equal(s.fight.spawn!.alive, false);
    assert.equal(s.fight.immune, false);
    assert.deepEqual(s.calls.frozen, [true, false]);
    assert.equal(s.fight.current.spawnTicks.length, 1);
    assert.equal(s.fight.standardsDone, 0);
    s.run(3);
    assert.equal(s.fight.standardsDone, 1);
});

test("firebomb: full damage on its tile, half one tile away, nothing two away", () => {
    for (const [away, expect] of [
        [0, [80, 120]],
        [1, [40, 60]],
        [2, [0, 0]],
    ] as const) {
        const s = setup(13);
        s.wake();
        s.player.tile = tile(32, 24);
        s.fight.standard("bomb");
        s.run(1, () => tile(32 + away, 24));
        const before = s.player.hp;
        s.run(BOMB_FLIGHT, () => tile(32 + away, 24));
        const taken = before - s.player.hp;
        assert.ok(taken >= expect[0] && taken <= expect[1], `away ${away}: ${taken}`);
    }
});

test("venom dragonfire envenoms; corrupting dragonfire turns prayers off on impact", () => {
    const s = setup(1, { shield: "none", potion: "super", prayer: true });
    s.wake();
    s.fight.standard("venom");
    s.fight.standard("corrupt");
    s.run(6, () => tile(32, 24));
    assert.equal(s.calls.venom, 1);
    assert.equal(s.calls.prayersOff, 1);
    assert.ok(s.fight.current.taken.dragonfire <= 20);
});

test("venom: 6 after 30 ticks, then 2 more a hit up to 20; anti-venom cures and blocks it", () => {
    const venom = new Venom();
    assert.ok(venom.apply());
    const hits: number[] = [];
    for (let i = 0; i < 30 * 10; i++) {
        const hit = venom.tick();
        if (hit > 0) hits.push(hit);
    }
    assert.deepEqual(hits, [6, 8, 10, 12, 14, 16, 18, 20, 20, 20]);
    venom.cure(300);
    assert.equal(venom.active, false);
    assert.equal(venom.apply(), false);
});

test("a kill puts him back to sleep and records the kill; a spawn thrown before his death does no damage", () => {
    const s = setup(4);
    s.fight.nextSpecial = "spawn";
    s.wake();
    s.player.tile = tile(32, 24);
    untilSpecial(s);
    s.run(6);
    assert.ok(s.fight.spawn?.alive);
    s.fight.vorkath.hp = 1;
    s.fight.spawnPhase = null;
    s.fight.hitVorkath(5);
    assert.equal(s.fight.phase, "dying");
    const hp = s.player.hp;
    s.run(20);
    assert.equal(s.player.hp, hp);
    assert.equal(s.fight.phase, "asleep");
    assert.equal(s.fight.record.length, 1);
    assert.equal(s.fight.vorkath.hp, 750);
});
