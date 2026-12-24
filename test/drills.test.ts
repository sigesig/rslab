import { test } from "node:test";
import assert from "node:assert/strict";
import { Protection, SimPlayer } from "../src/core/actors.js";
import { DrillRun, DrillTally, Round, beats } from "../src/core/drills.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, tile } from "../src/core/tile.js";
import { Souls, TripleAttack } from "../src/bosses/cerberus/drillRuns.js";
import { CerberusFight, PROTECTION, SOULS_BELOW, inArena } from "../src/bosses/cerberus/cerberus.js";
import { SolSlams } from "../src/bosses/colosseum/drillRuns.js";
import { TornadoRun, hunllefPrayers } from "../src/bosses/hunllef/drillRuns.js";
import { ATTACK_RATE, HunllefFight, PLAYER_START as HUNLLEF_START } from "../src/bosses/hunllef/hunllef.js";
import { Volleys } from "../src/bosses/leviathan/drillRuns.js";
import { BOSS_SW, LeviathanFight, PLAYER_START as LEVIATHAN_START, SIZE, VOLLEYS } from "../src/bosses/leviathan/leviathan.js";
import { AcidWalk, SpawnKill } from "../src/bosses/vorkath/drillRuns.js";
import { PLAYER_START as VORKATH_START, VorkathFight } from "../src/bosses/vorkath/fight.js";
import { JadPhase } from "../src/bosses/zulrah/drillRuns.js";
import { ZulrahFight } from "../src/bosses/zulrah/logic/fight.js";
import { PLAYER_START as ZULRAH_START } from "../src/bosses/zulrah/logic/rotations.js";

type Check = { protection: Protection; prayed: boolean };

/** A fight, its player and a drill on it, stepped the way the engine does; [prays] answers every prayer check. */
function rig(start: Tile, prays: (n: number) => boolean) {
    const fx = new Fx(new Rng(4));
    const player = new SimPlayer("p", start, 100_000);
    let checks: Check[] = [];
    let asked = 0;
    player.protects = (protection) => {
        const prayed = prays(asked++);
        checks.push({ protection, prayed });
        return prayed;
    };
    const check = (protection: Protection) => player.protects(protection);
    const rounds: Round[] = [];
    const run = (drill: DrillRun, tick: () => void, until: number, limit: number, each: () => void = () => {}) => {
        let ticks = 0;
        for (; rounds.length < until && ticks < limit; ticks++) {
            each();
            fx.tick();
            tick();
            const hits = fx.drain().flatMap((e) => (e.kind === "hit" ? [{ source: e.source ?? "", damage: e.damage }] : []));
            rounds.push(...drill.tick({ checks: checks.splice(0), hits }));
        }
        checks = [];
        assert.ok(rounds.length >= until, `${rounds.length} of ${until} rounds in ${limit} ticks`);
        return ticks;
    };
    return { fx, player, check, rounds, run };
}

test("a tally counts clean rounds, points and the streak, and stops at its length", () => {
    const tally = new DrillTally(4);
    for (const [ok, points] of [[true, 3], [false, 1], [true, 2], [true, 0], [true, 9]] as const) tally.add({ ok, note: "", points });
    assert.equal(tally.rounds.length, 4);
    assert.equal(tally.ok, 3);
    assert.equal(tally.points, 6);
    assert.equal(tally.streak, 2);
    assert.ok(tally.done);
});

test("a best is beaten by more clean rounds, then more points, or when the drill's length changed", () => {
    const best = { ok: 5, total: 8, points: 20, at: 0 };
    assert.ok(beats(best, undefined));
    assert.ok(!beats(best, best));
    assert.ok(beats({ ...best, ok: 6, points: 0 }, best));
    assert.ok(beats({ ...best, points: 21 }, best));
    assert.ok(!beats({ ...best, ok: 4, points: 99 }, best));
    assert.ok(beats({ ...best, ok: 1, total: 10 }, best));
});

function vorkath() {
    const s = rig(VORKATH_START, () => false);
    const fight = new VorkathFight(
        s.fx,
        s.player,
        { attack: () => 0, magicAccurate: () => true, protection: () => ({ shield: "anti", potion: "super", prayer: false }), disablePrayers: () => {}, envenom: () => true, freeze: () => {} },
        () => true,
    );
    return { ...s, fight, tick: () => fight.tick([s.player.tile]) };
}

test("Vorkath's acid drill repeats only acid phases; standing still is never clean", () => {
    const s = vorkath();
    s.run(new AcidWalk(s.fight), s.tick, 3, 200, () => assert.equal(s.fight.spawnPhase, null));
    assert.ok(s.rounds.every((round) => !round.ok));
    assert.equal(s.fight.current.acidPhases, 3);
});

test("Vorkath's acid drill counts a phase walked on clean tiles, with the hits on him", () => {
    const s = vorkath();
    let side = 0;
    s.run(new AcidWalk(s.fight), s.tick, 2, 200, () => {
        side = 1 - side;
        // The back row only gets acid under you, so step off it and rock between two tiles there.
        s.player.tile = s.fight.acid ? tile(30 + side, 22) : tile(25, 22);
        if (s.fight.acid) s.fight.hitVorkath(1);
    });
    assert.deepEqual(s.rounds.map((round) => round.ok), [true, true]);
    assert.ok(s.rounds.every((round) => round.points! > 20));
});

test("Vorkath's spawn drill: a killed spawn is clean, an explosion isn't", () => {
    const s = vorkath();
    const drill = new SpawnKill(s.fight);
    s.run(drill, s.tick, 2, 200, () => s.fight.hitSpawn(38, true));
    assert.deepEqual(s.rounds.map((round) => round.ok), [true, true]);
    s.run(drill, s.tick, 3, 200);
    assert.equal(s.rounds[2].ok, false);
});

function hunllef(prays: (n: number) => boolean) {
    const s = rig(HUNLLEF_START, prays);
    const fight = new HunllefFight(s.fx, "corrupted", s.player, () => 6, () => 0);
    return {
        ...s,
        fight,
        tick: () => {
            fight.tick();
            fight.attack();
        },
    };
}

test("the Hunllef prayer drill scores every attack at its real speed, four of each style, with nothing else going on", () => {
    const s = hunllef((n) => n !== 5);
    const ticks = s.run(hunllefPrayers(s.fight), s.tick, 24, 200, () => {
        assert.equal(s.fight.floor, null);
        assert.equal(s.fight.tornadoes.length, 0);
    });
    assert.equal(ticks, 24 * ATTACK_RATE);
    assert.deepEqual(s.rounds.flatMap((round, i) => (round.ok ? [] : [i])), [5]);
    const styles = s.rounds.map((round) => round.note.split(" ")[0]);
    assert.deepEqual(styles.slice(0, 8), [...Array(4).fill("Ranged"), ...Array(4).fill("Magic")]);
});

test("the tornado drill sends the last stage's count every wave; standing still gets hit", () => {
    const s = hunllef(() => true);
    let most = 0;
    s.run(new TornadoRun(s.fight), s.tick, 3, 300, () => (most = Math.max(most, s.fight.tornadoes.length)));
    assert.equal(most, 4);
    assert.ok(s.rounds.every((round) => !round.ok && round.note.startsWith("Hit")));
});

function cerberus(prays: (n: number) => boolean) {
    const s = rig(tile(24, 30), prays);
    const fight = new CerberusFight(s.fx, s.player, { walkable: inArena, soulDrain: () => 0, soulDamage: () => 30, lavaDamage: () => 15 });
    const kinds: string[] = [];
    const tick = () => {
        for (const attack of fight.tick()) {
            kinds.push(attack.kind === "standard" ? (attack.triple ? "triple" : "auto") : attack.kind);
            if (attack.kind === "standard") s.check(PROTECTION[attack.style]);
        }
    };
    return { ...s, fight, tick, kinds };
}

test("the triple drill is triple after triple, one round for its three attacks", () => {
    const s = cerberus((n) => n !== 4);
    s.run(new TripleAttack(s.fight), s.tick, 4, 100);
    assert.ok(s.kinds.every((kind) => kind === "triple"));
    assert.deepEqual(s.rounds.map((round) => round.ok), [true, false, true, true]);
    assert.equal(s.rounds[1].note, "Missed ranged");
});

test("the souls drill howls again and again below 400 hitpoints, never the triple or lava", () => {
    const s = cerberus(() => true);
    s.run(new Souls(s.fight), s.tick, 6, 300, () => assert.ok(s.fight.state !== "fighting" || s.fight.boss.hp === SOULS_BELOW - 1 || s.fight.soulsTotal === 0));
    assert.ok(s.rounds.every((round) => round.ok));
    assert.ok(!s.kinds.includes("triple") && !s.kinds.includes("lava"));
});

test("the volley drill plays the seven volleys in order, each orb counted once", () => {
    const s = rig(LEVIATHAN_START, (n) => n !== 0);
    const pool = (t: Tile) => t.x >= BOSS_SW.x - 2 && t.x <= BOSS_SW.x + SIZE + 1 && t.z >= BOSS_SW.z - 2 && t.z <= BOSS_SW.z + SIZE + 1;
    const fight = new LeviathanFight(s.fx, "normal", (t) => !pool(t), pool, s.player, { roll: () => 0 });
    s.run(new Volleys(fight), () => fight.tick(), 7, 400);
    const orbs = s.rounds.map((round) => Number(round.note.split(" ")[2]));
    assert.deepEqual(orbs, VOLLEYS.map((volley) => volley.shots));
    assert.deepEqual(s.rounds.map((round) => round.ok), [false, true, true, true, true, true, true]);
});

test("Zulrah's drill is Jad phases only: styles alternate, no clouds, whips or snakelings after the first tick", () => {
    const s = rig(ZULRAH_START, () => true);
    const fight = new ZulrahFight(s.fx, s.player, { attack: () => ({ hit: false, damage: 0 }), canSee: () => true, whip: () => {}, cloud: () => {}, envenom: () => {} });
    fight.start();
    s.run(new JadPhase(fight), () => fight.tick(), 20, 300, () => assert.ok(fight.snakelings.length === 0));
    const styles = s.rounds.map((round) => round.note.split(" ")[0]);
    assert.deepEqual(styles.slice(0, 4), ["Ranged", "Magic", "Ranged", "Magic"]);
    assert.deepEqual(styles.slice(10, 14), ["Magic", "Ranged", "Magic", "Ranged"]);
});

test("Sol's drill closes a round when his next attack starts, and holds him at full hitpoints", () => {
    const sol = { attackDelay: 1, stats: { hitpoint: 1500 }, currentStats: { hitpoint: 1400 } };
    const drill = new SolSlams(() => sol);
    const at = (attackDelay: number, damage = 0) => {
        sol.attackDelay = attackDelay;
        return drill.tick({ checks: [], hits: damage ? [{ source: "Ground slam", damage }] : [] });
    };
    assert.deepEqual([at(1), at(0), at(7), at(5), at(1)].flat(), [], "the first attack only opens a round");
    assert.equal(sol.currentStats.hitpoint, 1500);
    assert.deepEqual(at(6), [{ ok: true, note: "Dodged" }]);
    at(3, 20);
    assert.deepEqual(at(7), [{ ok: false, note: "A slam hit you" }]);
});
