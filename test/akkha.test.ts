import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, tile } from "../src/core/tile.js";
import { AKKHA_SPAWN, AkkhaFight, PLAYER_START, SHADOW_TILES, inChallenge, quadrantOf } from "../src/toa/rooms/akkha.js";
import { ToaScaling } from "../src/toa/scaling.js";

const open = (t: Tile) => inChallenge(t) && (t.x - 32.5) ** 2 + (t.z - 31.5) ** 2 <= 100;

function setup(opts: { raid?: number; path?: number; invocations?: string[]; seed?: number } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 7));
    const player = new SimPlayer("p", PLAYER_START);
    const active = new Set(opts.invocations ?? []);
    const fight = new AkkhaFight(fx, new ToaScaling(opts.raid ?? 0, opts.path ?? 0), (k) => active.has(k), open, player);
    fight.start();
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            fight.tick();
        }
    };
    return { fx, player, fight, run };
}

test("seven autos in one style, then a special that moves him to the next style", () => {
    const { fight, run } = setup();
    const seen: string[] = [];
    for (let i = 0; i < 8; i++) {
        seen.push(fight.nextAttack() ?? "hold");
        run(6);
    }
    assert.deepEqual(seen, ["melee", "melee", "melee", "melee", "melee", "melee", "melee", "special"]);
    assert.equal(fight.style, "ranged");
    assert.equal(new AkkhaFight(new Fx(new Rng(1)), new ToaScaling(0), (k) => k === "stay_vigilant", open, new SimPlayer("p", PLAYER_START)).cadence, 6);
});

test("he takes nothing from the style he attacks (and prays) with", () => {
    const { fight } = setup();
    assert.equal(fight.hitAkkha(30, "melee"), 0);
    assert.equal(fight.hitAkkha(30, "ranged"), 30);
    assert.equal(fight.akkha.hp, 370);
});

test("solo specials alternate memory and trail; Double Trouble repeats memory with trail", () => {
    const { fight, fx } = setup({ seed: 3 });
    const picks: string[] = [];
    for (let round = 0; round < 4; round++) {
        for (let i = 0; i < 7; i++) fight.nextAttack();
        fx.drain();
        fight.nextAttack();
        const seqs = fx.drain().filter((e) => e.kind === "npc-anim").map((e) => (e as { seq: string }).seq);
        picks.push(seqs.includes("seq.npc_akkha_attack_magic_02_spear") ? "memory" : "trail");
        for (let i = 0; i < 60; i++) {
            fx.tick();
            fight.tick();
        }
    }
    assert.notEqual(picks[0], picks[1]);
    assert.equal(picks[0], picks[2]);
    assert.equal(picks[1], picks[3]);
});

test("memory blast timings: lights two ticks apart, blasts four apart (two with Feeling Special)", () => {
    const { fight } = setup();
    assert.deepEqual(fight.memoryTimings(4, false), { lights: [4, 6, 8, 10], blasts: [12, 16, 20, 24], back: 26 });
    assert.deepEqual(fight.memoryTimings(5, true), { lights: [4, 6, 8, 10, 12], blasts: [12, 14, 16, 18, 20], back: 22 });
    const order = fight.memoryOrder(50);
    const ring = ["NE", "SE", "SW", "NW"];
    for (let i = 1; i < order.length; i++) {
        const step = (ring.indexOf(order[i]) - ring.indexOf(order[i - 1]) + 4) % 4;
        assert.ok(step === 1 || step === 3);
    }
});

test("memory blasts spread out from the centre; shadow slams sweep in from the walls", () => {
    assert.equal(AkkhaFight.landing(30, 3, 0), 1);
    assert.equal(AkkhaFight.landing(30, 3, 10), 2);
    assert.equal(AkkhaFight.landing(30, 3, 11), 3);
    assert.equal(AkkhaFight.landing(66, -3, 0), 3);
    assert.equal(AkkhaFight.landing(66, -3, 12), 1);
    assert.equal(quadrantOf(tile(33, 32)), "NE");
    assert.equal(quadrantOf(tile(32, 31)), "SW");
});

test("standing in the unlit quadrants during a memory blast hurts; the lit one is safe", () => {
    const { fight, fx, player, run } = setup({ seed: 11 });
    for (let i = 0; i < 7; i++) fight.nextAttack();
    let memory = false;
    for (let tries = 0; tries < 2 && !memory; tries++) {
        fx.drain();
        fight.nextAttack();
        memory = fx.drain().some((e) => e.kind === "npc-anim" && e.seq === "seq.npc_akkha_attack_magic_02_spear");
        if (!memory) {
            run(40);
            for (let i = 0; i < 7; i++) fight.nextAttack();
        }
    }
    assert.ok(memory);
    player.tile = tile(36, 35);
    const before = player.hp;
    run(30);
    assert.ok(player.hp < before, "the north-east got blasted at least once");
    assert.ok(!fight.hidden);
});

test("shadows rise at 80%; he is immune in a quadrant with a live shadow until it is dispelled", () => {
    const { fight, run } = setup();
    fight.hitAkkha(90, "ranged");
    run(1);
    assert.ok(fight.shadows.every((s) => s.alive && !s.immune));
    assert.ok(fight.shielded());
    assert.equal(fight.hitAkkha(20, "magic"), 0);
    const ne = fight.shadows.find((s) => s.quadrant === "NE")!;
    fight.hitShadow(ne.npc!, 70);
    assert.ok(!ne.alive);
    assert.ok(fight.shadows.filter((s) => s.alive).every((s) => s.immune));
    assert.ok(fight.akkha.tile.x === AKKHA_SPAWN.x && !fight.shielded(), "his centre tile is the arena centre, in the north-east");
    assert.equal(fight.hitAkkha(20, "magic"), 20);
    const sw = fight.shadows.find((s) => s.quadrant === "SW")!;
    assert.equal(fight.hitShadow(sw.npc!, 70), 0);
    fight.akkha.tile = { x: 25, z: 24 };
    assert.ok(fight.shielded());
});

test("the next threshold restores all four, the dispelled quadrant's one immune", () => {
    const { fight, run } = setup();
    fight.hitAkkha(90, "ranged");
    run(1);
    fight.hitShadow(fight.shadows[0].npc!, 70);
    fight.hitAkkha(80, "magic");
    run(1);
    assert.ok(fight.shadows.every((s) => s.alive));
    assert.deepEqual(fight.shadows.map((s) => s.immune), [true, false, false, false]);
});

test("the killing blow leaves 1 hp; the final stand heals 20% and takes only melee", () => {
    const { fight, run } = setup();
    fight.akkha.hp = 30;
    assert.equal(fight.hitAkkha(50, "ranged"), 29);
    assert.equal(fight.akkha.hp, 1);
    assert.equal(fight.finalPhase, "pending");
    assert.ok(!fight.attackable);
    run(6);
    assert.equal(fight.finalPhase, "active");
    assert.equal(fight.akkha.hp, 80);
    assert.equal(fight.fakes.length, 3);
    assert.ok(Object.values(SHADOW_TILES).some((t) => t.x === fight.akkha.tile.x && t.z === fight.akkha.tile.z));
    assert.equal(fight.hitAkkha(30, "ranged"), 0);
    assert.equal(fight.hitFinal(fight.fakes[0], 30, "melee"), 0);
    const at = fight.akkha.tile;
    fight.hitAkkha(5, "melee");
    run(2);
    fight.hitAkkha(5, "melee");
    run(2);
    fight.hitAkkha(5, "melee");
    run(2);
    assert.notDeepEqual(fight.akkha.tile, at, "three hits make him swap corners");
    fight.hitAkkha(100, "melee");
    assert.ok(fight.dead);
});

test("unstable orbs: 13 scaled +0..2, Protect from Magic cuts a quarter below raid level 300, cap 25", () => {
    assert.equal(setup().fight.unstableDamage(2, false), 15);
    assert.equal(setup().fight.unstableDamage(2, true), 11);
    assert.equal(setup({ raid: 300 }).fight.unstableDamage(2, true), 25);
    assert.equal(setup({ raid: 100 }).fight.unstableDamage(0, false), 18);
});

test("trailing orbs drop behind a moving player and burst when stepped on", () => {
    const { fight, player, run } = setup({ seed: 5 });
    for (let i = 0; i < 7; i++) fight.nextAttack();
    let trail = false;
    for (let tries = 0; tries < 2 && !trail; tries++) {
        fight.nextAttack();
        run(2);
        trail = (fight as unknown as { trailRunning: boolean }).trailRunning;
        if (!trail) {
            run(40);
            for (let i = 0; i < 7; i++) fight.nextAttack();
        }
    }
    assert.ok(trail);
    player.tile = tile(36, 32);
    run(2);
    player.tile = tile(37, 32);
    run(1);
    assert.equal(fight.trailOrbs.length, 2, "one where the player started, one at 36,32");
    const hp = player.hp;
    player.tile = tile(36, 32);
    run(1);
    assert.ok(player.hp < hp);
    assert.equal(fight.trailOrbs.length, 2, "stepping back dropped a new orb behind and burst the old one");
});

test("the hourglasses stop filling while a memory blast plays, then carry on", () => {
    const { fight, run } = setup();
    fight.hitAkkha(90, "ranged");
    run(10);
    assert.equal(fight.slamFill, 20);
    (fight as unknown as { startMemory(): void }).startMemory();
    run(20);
    assert.equal(fight.slamFill, 20, "no charge while the lights and blasts play");
    run(10);
    assert.ok(fight.slamFill > 20, "charging again once Akkha is back");
});
