import assert from "node:assert/strict";
import { test } from "node:test";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { MysticsFight, mysticCount } from "../src/cox/rooms/mystics.js";
import { ShamanFight, shamanCount, SPAWN_FUSE } from "../src/cox/rooms/shamans.js";
import { CoxScaling } from "../src/cox/scaling.js";

const run = (fx: Fx, ticks: number) => {
    for (let i = 0; i < ticks; i++) fx.tick();
    return fx.drain();
};

test("mystic and shaman counts follow party size", () => {
    assert.deepEqual([1, 2, 3, 6, 30, 100].map(mysticCount), [3, 3, 4, 5, 12, 12]);
    assert.deepEqual([1, 4, 5, 10, 100].map(shamanCount), [2, 2, 3, 4, 5]);
});

test("mystics punch a raider beside them praying magic, and never punch from a distance", () => {
    const fight = new MysticsFight(new Fx(new Rng(1)), CoxScaling.SOLO_MAXED, [{ x: 1, z: 1 }]);
    assert.equal(fight.mystics.length, 3);
    for (let i = 0; i < 200; i++) assert.equal(fight.chooseAttack(true, true), "punch");
    const far = new Set(Array.from({ length: 300 }, () => fight.chooseAttack(false, false)));
    assert.deepEqual([...far].sort(), ["fire", "vulnerability"]);
    const near = Array.from({ length: 4000 }, () => fight.chooseAttack(true, false));
    const punches = near.filter((a) => a === "punch").length;
    assert.ok(punches > 850 && punches < 1150, `${punches}`);
});

function shamans(free = true) {
    const fx = new Fx(new Rng(5));
    const fight = new ShamanFight(fx, CoxScaling.SOLO_MAXED, [{ x: 9, z: 21 }, { x: 12, z: 8 }], {
        free: () => free,
        freeNear: (t, _r, taken) => ({ x: t.x + 1 + taken.length, z: t.z }),
    });
    const player = new SimPlayer("Raider", { x: 15, z: 15 }, 99);
    return { fx, fight, player };
}

test("tail swipes only in melee range", () => {
    const { fight } = shamans();
    for (let i = 0; i < 300; i++) assert.notEqual(fight.chooseAttack(false), "tail");
    assert.ok(Array.from({ length: 300 }, () => fight.chooseAttack(true)).includes("tail"));
});

test("an acid blob splashes and poisons only if the target stays near the tile", () => {
    const { fx, fight, player } = shamans();
    fight.blob(fight.shamans[0], { ...player.tile }, player);
    player.tile = { x: 17, z: 15 };
    assert.equal(run(fx, 4).filter((e) => e.kind === "hit").length, 0);
    fight.blob(fight.shamans[0], { ...player.tile }, player);
    const hits = run(fx, 4).filter((e) => e.kind === "hit");
    assert.equal(hits.length, 1);
    assert.equal(player.poison, 12);
});

test("a leap lands centred on the old tile; a blocked landing gets a blob", () => {
    const { fx, fight, player } = shamans();
    const shaman = fight.shamans[0];
    assert.equal(fight.jump(shaman, { x: 15, z: 15 }, player), true);
    run(fx, 4);
    assert.deepEqual(shaman.tile, { x: 14, z: 14 });
    const blocked = shamans(false);
    assert.equal(blocked.fight.jump(blocked.fight.shamans[0], { x: 15, z: 15 }, blocked.player), false);
});

test("spawn explode after their fuse, hurting less further away", () => {
    const { fx, fight, player } = shamans();
    fight.summon(fight.shamans[0], player);
    assert.equal(fight.spawns.length, 3);
    fight.spawns[1].tile = { x: 17, z: 15 };
    fight.spawns[2].tile = { x: 25, z: 15 };
    const hits = run(fx, SPAWN_FUSE + 1).filter((e) => e.kind === "hit").map((e) => (e as { damage: number }).damage);
    assert.deepEqual(hits.sort(), [5, 7]);
    assert.equal(fight.spawns.length, 0);
});
