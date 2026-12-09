import assert from "node:assert/strict";
import { test } from "node:test";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { OLM_ARENA, OlmFight } from "../src/cox/olm/olm.js";
import { CoxScaling } from "../src/cox/scaling.js";

function setup(seed: number) {
    const fx = new Fx(new Rng(seed));
    const player = new SimPlayer("Raider", { x: 33, z: OLM_ARENA.headZ }, 10_000);
    const olm = new OlmFight(fx, CoxScaling.SOLO_MAXED, () => [player]);
    return { fx, player, olm };
}

/** Kills the left claw, then the right, then the head, one big hit per tick. */
function runToDeath(seed: number, maxTicks = 5000): { ticks: number; phases: number; events: number } {
    const { fx, player, olm } = setup(seed);
    olm.rise();
    let events = 0;
    for (let tick = 0; tick < maxTicks; tick++) {
        fx.tick();
        if (olm.tick([player])) return { ticks: tick, phases: olm.phase, events };
        player.hp = player.maxHp;
        const target = olm.left?.alive ? olm.left : olm.right?.alive ? olm.right : olm.head;
        if (target) {
            const style = target === olm.left ? "melee" : target === olm.right ? "magic" : "ranged";
            olm.hit(target, 25, style);
        }
        events += fx.drain().length;
    }
    throw new Error("Olm never died");
}

test("solo Olm runs every phase and dies in the final one", () => {
    const result = runToDeath(7);
    assert.equal(result.phases, 3);
    assert.ok(result.events > 50);
});

test("a seed replays the same fight tick for tick", () => {
    assert.deepEqual(runToDeath(42), runToDeath(42));
});

test("head heals back up while the claws stand", () => {
    const { fx, player, olm } = setup(1);
    olm.rise();
    for (let i = 0; i < 6; i++) olm.tick([player]);
    const head = olm.head!;
    olm.hit(head, 200, "ranged");
    assert.ok(head.hp < head.maxHp);
    for (let i = 0; i < 9; i++) {
        fx.tick();
        olm.tick([player]);
    }
    assert.equal(olm.head?.hp, olm.head?.maxHp);
});

test("off-style hits on a claw deal a third", () => {
    const { player, olm } = setup(3);
    olm.rise();
    for (let i = 0; i < 6; i++) olm.tick([player]);
    assert.equal(olm.hit(olm.right!, 30, "ranged"), 10);
    assert.equal(olm.hit(olm.right!, 30, "magic"), 30);
});

test("Olm acts once every four ticks after rising", () => {
    const { fx, player, olm } = setup(9);
    olm.rise();
    fx.drain();
    const actionTicks: number[] = [];
    for (let tick = 0; tick < 40; tick++) {
        fx.tick();
        olm.tick([player]);
        const evs = fx.drain();
        if (evs.some((e) => e.kind === "loc-anim" && /attack|cast|turn/.test(e.seq))) actionTicks.push(tick);
    }
    for (let i = 1; i < actionTicks.length; i++) assert.equal((actionTicks[i] - actionTicks[0]) % 4, 0);
});

test("after the penultimate claws die Olm stays on its wall with no claws and a killable head", () => {
    const { fx, player, olm } = setup(11);
    olm.rise();
    let side = olm.side;
    for (let tick = 0; tick < 5000 && !olm.penultimate; tick++) {
        fx.tick();
        olm.tick([player]);
        player.hp = player.maxHp;
        const claw = olm.left?.alive ? olm.left : olm.right;
        if (claw?.alive) olm.hit(claw, 600, claw === olm.left ? "melee" : "magic");
        side = olm.side;
        fx.drain();
    }
    assert.ok(olm.penultimate);
    for (let i = 0; i < 8; i++) olm.tick([player]);
    olm.hit(olm.left!, 600, "melee");
    olm.hit(olm.right!, 600, "magic");
    olm.tick([player]);
    assert.ok(olm.finalPhase);
    assert.equal(olm.side, side);
    assert.ok(!olm.sinking);
    assert.equal(olm.left?.alive ?? false, false);
    assert.equal(olm.right?.alive ?? false, false);
    assert.ok(olm.headVulnerable);
    assert.ok(olm.hit(olm.head!, 30, "ranged") > 0);
});
