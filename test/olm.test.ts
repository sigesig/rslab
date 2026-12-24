import assert from "node:assert/strict";
import { test } from "node:test";
import { SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile } from "../src/core/tile.js";
import { HeadAttacks, PowerAttack } from "../src/cox/olm/headAttacks.js";
import { autoTicks } from "../src/cox/olm/hazards.js";
import { OlmFight } from "../src/cox/olm/olm.js";
import { fireWallFits, inView, isOlmFloor, spreadTiles } from "../src/cox/olm/view.js";
import { CoxScaling } from "../src/cox/scaling.js";

function setup(seed: number, at: Tile = { x: 33, z: 44 }) {
    const fx = new Fx(new Rng(seed));
    const player = new SimPlayer("Raider", at, 10_000);
    const olm = new OlmFight(fx, CoxScaling.SOLO_MAXED, () => [player]);
    olm.rise();
    fx.drain();
    let now = 0;
    /** Runs [ticks] ticks and returns what each showed, with its tick. */
    const run = (ticks: number, each: (tick: number) => void = () => undefined) => {
        const seen: { tick: number; e: FxEvent }[] = [];
        for (let i = 0; i < ticks; i++) {
            now++;
            fx.tick();
            olm.tick([player]);
            player.hp = player.maxHp;
            for (const e of fx.drain()) seen.push({ tick: now, e });
            each(now);
        }
        return seen;
    };
    return { fx, player, olm, run, now: () => now };
}

const anims = (seen: { tick: number; e: FxEvent }[], pattern: RegExp) =>
    seen.flatMap(({ tick, e }) => (e.kind === "loc-anim" && pattern.test(e.seq) ? [{ tick, seq: e.seq }] : []));

const messages = (seen: { tick: number; e: FxEvent }[], pattern: RegExp) =>
    seen.flatMap(({ tick, e }) => (e.kind === "message" && pattern.test(e.text) ? [tick] : []));

/** Kills the claws as soon as they can be hurt, then waits for [until]. */
function killClaws(s: ReturnType<typeof setup>) {
    while (!s.olm.sinking && s.olm.left?.alive) {
        s.run(1);
        for (const claw of [s.olm.left, s.olm.right]) if (claw?.alive) s.olm.hit(claw, 600, claw === s.olm.left ? "melee" : "magic");
    }
}

function toPenultimate(s: ReturnType<typeof setup>) {
    while (!s.olm.penultimate) {
        killClaws(s);
        const phase = s.olm.phase;
        while (s.olm.phase === phase) s.run(1);
    }
}

function runToDeath(seed: number) {
    const s = setup(seed);
    let events = 0;
    for (let tick = 0; tick < 5000 && !s.olm.dead; tick++) {
        events += s.run(1).length;
        const target = [s.olm.left, s.olm.right, s.olm.head].find((n) => n?.alive);
        if (target) s.olm.hit(target, 25, target === s.olm.left ? "melee" : target === s.olm.right ? "magic" : "ranged");
    }
    assert.ok(s.olm.dead);
    return { ticks: s.now(), phase: s.olm.phase, events };
}

test("solo Olm runs every phase, dies in the final one, and a seed replays it tick for tick", () => {
    const result = runToDeath(7);
    assert.equal(result.phase, 3);
    assert.deepEqual(runToDeath(7), result);
});

test("the first action comes 7 ticks after the rise, then one every 4 ticks", () => {
    const seen = setup(9).run(60);
    const actions = anims(seen, /head_attack|cast|turn/).map((a) => a.tick);
    assert.equal(actions[0], 7);
    for (const tick of actions) assert.equal((tick - 7) % 4, 0);
});

test("the rotation is attack, nothing, attack, claw special in turn", () => {
    const seen = setup(9).run(7 + 12 * 4 - 1);
    assert.deepEqual(anims(seen, /head_attack/).map((a) => a.tick), [7, 15, 23, 31, 39, 47]);
    assert.deepEqual(anims(seen, /hand_left_cast/), [
        { tick: 19, seq: "seq.olm_hand_left_cast_stun" },
        { tick: 35, seq: "seq.olm_hand_left_cast_earthshock" },
        { tick: 51, seq: "seq.olm_hand_left_cast_earthquake" },
    ]);
});

test("an auto lands sooner the closer the player stands", () => {
    assert.deepEqual([1, 2, 3, 8, 9, 10].map(autoTicks), [1, 1, 2, 2, 3, 3]);
});

test("the head's views overlap: five rows either way ahead, everything from the middle row on to a side", () => {
    const rows = (zone: "left" | "front" | "right", side: "east" | "west") => {
        const seen = Array.from({ length: 17 }, (_, i) => i + 35).filter((z) => inView(zone, side, { x: 30, z }));
        return [seen[0], seen[seen.length - 1]];
    };
    assert.deepEqual(rows("front", "east"), [39, 49]);
    assert.deepEqual(rows("left", "east"), [35, 44]);
    assert.deepEqual(rows("right", "east"), [44, 51]);
    assert.deepEqual(rows("left", "west"), [44, 51]);
});

test("a player out of view turns the head, and the attack is caught up on the next step", () => {
    const s = setup(9, { x: 33, z: 36 });
    const seen = s.run(12);
    assert.deepEqual(anims(seen, /head_(turn|attack)/).map((a) => [a.tick, a.seq]), [
        [7, "seq.olm_head_turn_left"],
        [11, "seq.olm_head_attack_acid_left"],
    ]);
});

test("stepping out of view on a claw special's tick stops the special for good", () => {
    const s = setup(9);
    s.run(18);
    s.player.tile = { x: 33, z: 36 };
    assert.deepEqual(anims(s.run(1), /cast|turn/).map((a) => a.seq), ["seq.olm_head_turn_left"]);
    s.player.tile = { x: 33, z: 40 };
    assert.deepEqual(anims(s.run(16), /cast/).map((a) => a.seq), ["seq.olm_hand_left_cast_earthshock"]);
});

test("hitting a claw draws the head to its side on the next step without an attack", () => {
    const s = setup(9);
    s.run(8);
    s.olm.launched(s.olm.right!, 30, "magic");
    assert.deepEqual(anims(s.run(3), /turn/), [{ tick: 11, seq: "seq.olm_head_turn_right" }]);
});

test("power attacks wait out a phase's first three head attacks, each other and their own cooldowns", () => {
    const own: Record<PowerAttack, number> = { "acid-drip": 10, "acid-spray": 6, "fire-wall": 10, "deep-burn": 10, "target-crystals": 10, "crystal-bombs": 6 };
    for (let seed = 1; seed < 30; seed++) {
        const attacks = new HeadAttacks();
        const random = new Rng(seed);
        const last = new Map<PowerAttack, number>();
        let any = -3;
        for (let i = 0; i < 200; i++) {
            const next = attacks.next({ power: null, finalStand: false, sphereReady: false }, random);
            if (next?.kind !== "power") continue;
            assert.ok(i >= 3 && i - any >= 3, `${i} after ${any}`);
            assert.ok(i - (last.get(next.attack) ?? -10) >= own[next.attack]);
            last.set(next.attack, i);
            any = i;
        }
        assert.equal(last.size, 6);
    }
});

test("a fire wall that has no room, or a row outside the head's view, is wasted", () => {
    assert.ok(fireWallFits("front", "east", { x: 30, z: 40 }));
    assert.ok(!fireWallFits("front", "east", { x: 30, z: 39 }));
    assert.ok(!fireWallFits("left", "east", { x: 30, z: 44 }));
    assert.ok(!fireWallFits("left", "east", { x: 30, z: 35 }));
    assert.ok(!fireWallFits("right", "east", { x: 30, z: 51 }));
});

test("floor targets are spread out, one in each stretch", () => {
    const random = new Rng(3);
    for (let i = 0; i < 100; i++) {
        const tiles = spreadTiles([0, 100], 8, (bound) => random.nextInt(bound));
        assert.equal(tiles.length, 8);
        assert.ok(tiles.every(isOlmFloor));
        assert.equal(new Set(tiles.map((t) => `${t.x},${t.z}`)).size, 8);
    }
});

test("parts can't be hurt for their first six ticks", () => {
    const s = setup(3);
    s.run(5);
    assert.equal(s.olm.hit(s.olm.right!, 30, "magic"), 0);
    s.run(1);
    assert.equal(s.olm.hit(s.olm.right!, 30, "magic"), 30);
});

test("the wrong style deals a third, rounded down", () => {
    const s = setup(3);
    s.run(6);
    assert.equal(s.olm.hit(s.olm.right!, 29, "ranged"), 9);
    assert.equal(s.olm.hit(s.olm.left!, 30, "magic"), 10);
    assert.equal(s.olm.hit(s.olm.head!, 31, "magic"), 10);
});

test("the head is topped up on a ten tick clock while the claws stand", () => {
    const s = setup(1);
    s.run(7);
    s.olm.hit(s.olm.head!, 200, "ranged");
    s.run(8);
    assert.equal(s.olm.head!.hp, 600);
    s.run(1);
    assert.equal(s.olm.head!.hp, 800);
});

test("the left claw clenches for 44 ticks on its next step after 30 melee damage in one window", () => {
    const s = setup(9);
    s.run(8);
    s.olm.hit(s.olm.left!, 15, "melee");
    s.olm.hit(s.olm.left!, 15, "melee");
    s.run(2);
    assert.ok(!s.olm.clenched);
    s.run(1);
    assert.ok(s.olm.clenched);
    assert.equal(s.olm.hit(s.olm.left!, 30, "melee"), 0);
    const seen = s.run(44, (tick) => assert.equal(s.olm.clenched, tick < 11 + 44));
    assert.deepEqual(anims(seen, /cast/), []);
});

test("less than 30 in a window doesn't clench the claw, and windows don't add up", () => {
    const s = setup(9);
    s.run(8);
    s.olm.hit(s.olm.left!, 29, "melee");
    s.run(3);
    s.olm.hit(s.olm.left!, 29, "melee");
    s.run(8);
    assert.ok(!s.olm.clenched);
});

test("with the right claw dead the left one digs in and never clenches", () => {
    const s = setup(9);
    s.run(8);
    s.olm.hit(s.olm.right!, 600, "magic");
    assert.equal(anims(s.run(6), /gripping_spawn1/).length, 1);
    s.olm.hit(s.olm.left!, 60, "melee");
    s.run(12);
    assert.ok(!s.olm.clenched);
});

test("the head falls 3 or 4 ticks after the last claw and rises on the other wall 34 later", () => {
    const s = setup(11);
    const side = s.olm.side;
    s.run(8);
    s.olm.hit(s.olm.left!, 600, "melee");
    s.olm.hit(s.olm.right!, 600, "magic");
    const seen = s.run(60);
    const fall = anims(seen, /head_death/)[0].tick;
    const rise = messages(seen, /rises with the power/)[0];
    assert.ok(fall >= 12 && fall <= 13, `${fall}`);
    assert.equal(rise - fall, 34);
    assert.notEqual(s.olm.side, side);
    const waves = seen.filter(({ e }) => e.kind === "sound" && e.name === "synth.godwars_avatar_footsteps").map(({ tick }) => tick - fall);
    assert.deepEqual(waves, Array.from({ length: 15 }, (_, i) => 6 + 2 * i));
    assert.equal(anims(seen, /head_attack/).filter((a) => a.tick > fall)[0].tick, rise + 10);
});

test("a lone penultimate claw comes back at full health 33 ticks after it went down", () => {
    const s = setup(5);
    toPenultimate(s);
    s.run(6);
    s.olm.hit(s.olm.right!, 600, "magic");
    const down = s.now() + 1;
    const back = messages(s.run(40), /regains control of its right claw/)[0];
    assert.equal(back - down, 33);
    assert.equal(s.olm.right!.hp, 600);
});

test("the penultimate left claw's fourth special heals it for sixteen ticks", () => {
    const s = setup(5);
    toPenultimate(s);
    let cast = 0;
    while (!cast) cast = anims(s.run(1), /cast_heal/)[0]?.tick ?? 0;
    const left = s.olm.left!;
    assert.equal(s.olm.hit(left, 50, "melee"), 50);
    s.run(1);
    assert.equal(s.olm.hit(left, 40, "melee"), 0);
    assert.equal(left.hp, 590);
    s.run(15);
    assert.equal(s.olm.hit(left, 5, "melee"), 0);
    s.run(1);
    assert.equal(s.olm.hit(left, 5, "melee"), 5);
});

test("after the penultimate claws die Olm stays on its wall with no claws, a killable head and a wave every two ticks", () => {
    const s = setup(11);
    toPenultimate(s);
    const side = s.olm.side;
    s.run(8);
    s.olm.hit(s.olm.left!, 600, "melee");
    s.olm.hit(s.olm.right!, 600, "magic");
    s.run(5);
    assert.ok(s.olm.finalPhase && s.olm.headVulnerable && !s.olm.sinking);
    assert.equal(s.olm.side, side);
    const head = s.olm.head!;
    assert.equal(s.olm.hit(head, 30, "ranged"), 30);
    const crystals = s.run(16).filter(({ e }) => e.kind === "projectile" && e.spot === "spotanim.olm_crystalrock_falling" && (e.heights?.start ?? 0) === 1000);
    const perTick = [...new Set(crystals.map((c) => c.tick))].map((t) => crystals.filter((c) => c.tick === t).length);
    assert.equal(perTick.length, 8);
    for (let i = 1; i < perTick.length; i++) assert.deepEqual([perTick[i - 1], perTick[i]].sort(), [1, 3]);
    assert.ok(head.hp <= 770);
});

test("a prayer sphere saps the prayer it finds, and lands 6 ticks later with the damage a tick after", () => {
    const s = setup(1);
    for (let i = 0; i < 4000; i++) {
        s.player.overhead = "magic";
        const before = s.player.stats.prayer;
        s.player.stats.prayer = 87;
        const seen = s.run(1);
        if (!messages(seen, /sphere.*sapped/).length) {
            s.player.stats.prayer = before;
            continue;
        }
        assert.equal(s.player.stats.prayer, 44);
        assert.equal(s.player.overhead, null);
        const after = s.run(7);
        const impact = after.find(({ e }) => e.kind === "spot" && /olm_weak_.*impact/.test(e.spot))!;
        assert.equal(impact.tick - seen[0].tick, 6);
        assert.ok(after.some(({ tick, e }) => tick === impact.tick + 1 && e.kind === "hit" && e.damage >= 4900));
        return;
    }
    assert.fail("no sphere");
});
