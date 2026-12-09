import assert from "node:assert/strict";
import { test } from "node:test";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { BLOSSOM, VespulaFight } from "../src/cox/rooms/vespula.js";
import { CoxScaling } from "../src/cox/scaling.js";

function setup() {
    const fx = new Fx(new Rng(3));
    const fight = new VespulaFight(
        fx,
        CoxScaling.SOLO_MAXED,
        {
            portal: { x: 17, z: 21 },
            vespula: { x: 16, z: 8 },
            grubs: [
                { x: 13, z: 13 },
                { x: 20, z: 13 },
                { x: 12, z: 5 },
                { x: 22, z: 8 },
            ],
        },
        { freeNear: (t) => ({ x: t.x + 1, z: t.z }) },
    );
    const player = new SimPlayer("Raider", { x: 2, z: 2 }, 99);
    return { fx, fight, player };
}

const run = (fight: VespulaFight, player: SimPlayer, ticks: number) => {
    for (let i = 0; i < ticks; i++) fight.tick([player]);
};

test("she stings one grub every 20 ticks and an unfed grub hatches a soldier 125 ticks later", () => {
    const { fight, player } = setup();
    run(fight, player, 20);
    const stung = fight.grubs.filter((g) => g.stung);
    assert.equal(stung.length, 1);
    assert.equal(stung[0].state, "sickly");
    run(fight, player, 80);
    assert.equal(stung[0].state, "infected");
    run(fight, player, 45);
    assert.ok(stung[0].soldier, "hatched");
    assert.equal(stung[0].state, "dead");
});

test("blossoms refill the meter and a full meter cures the grub", () => {
    const { fight, player } = setup();
    run(fight, player, 30);
    const grub = fight.grubs.find((g) => g.stung)!;
    assert.ok(fight.feed(grub));
    assert.equal(grub.meter, 125);
    assert.equal(grub.state, "healthy");
    run(fight, player, 30);
    const next = fight.grubs.find((g) => g.stung)!;
    for (let i = 0; i < 3; i++) fight.feed(next);
    assert.ok(next.meter <= 125 && next.meter >= 125 - 40 + BLOSSOM);
});

test("flying she ignores melee without a halberd and can't drop below one hitpoint", () => {
    const { fight } = setup();
    const v = fight.vespula;
    assert.equal(fight.hit(v, 30, "melee"), 0);
    assert.equal(fight.hit(v, 30, "melee", true), 30);
    fight.hit(v, 999, "ranged");
    assert.equal(v.hp, 1);
    assert.equal(fight.mode, "grounded");
});

test("grounded for 33 ticks, then she flies again at full health", () => {
    const { fight, player } = setup();
    fight.hit(fight.vespula, 999, "ranged");
    run(fight, player, 32);
    assert.equal(fight.mode, "grounded");
    run(fight, player, 1);
    assert.equal(fight.mode, "flying");
    assert.equal(fight.vespula.hp, fight.vespula.maxHp);
});

test("hitting the portal while she flies enrages her; breaking it clears the room", () => {
    const { fight, player } = setup();
    fight.hit(fight.portal, 10, "ranged");
    assert.equal(fight.mode, "enraged");
    assert.ok(fight.moveGoal);
    run(fight, player, 6);
    assert.equal(fight.mode, "flying");
    fight.hit(fight.vespula, 999, "ranged");
    fight.hit(fight.portal, 999, "ranged");
    assert.equal(fight.mode, "grounded");
    assert.equal(fight.tick([player]), true);
    assert.equal(fight.mode, "cleared");
});

test("the portal drains prayer every two ticks within seven tiles, then hurts", () => {
    const { fx, fight, player } = setup();
    player.tile = { x: 17, z: 14 };
    player.stats.prayer = 4;
    run(fight, player, 2);
    assert.equal(player.stats.prayer, 1);
    run(fight, player, 2);
    assert.equal(player.stats.prayer, 0);
    fx.drain();
    run(fight, player, 2);
    fx.tick();
    fx.tick();
    assert.ok(player.hp < 99);
});

test("a soldier heals her and the portal, flies until low, then explodes 33 ticks after it lands", () => {
    const { fight, player } = setup();
    run(fight, player, 20 + 125);
    const grub = fight.grubs.find((g) => g.soldier)!;
    const soldier = grub.soldier!;
    fight.portal.hp = 100;
    run(fight, player, 4);
    assert.equal(fight.portal.hp, 105);
    run(fight, player, 40);
    assert.equal(grub.soldier, soldier, "a flying soldier never explodes");
    assert.equal(fight.hit(soldier, 30, "melee"), 0, "no melee while it flies");
    fight.hit(soldier, soldier.maxHp, "ranged");
    assert.equal(soldier.hp, 1, "flying, it can't be killed outright");
    assert.ok(fight.soldierGrounded(soldier));
    soldier.hp = 10;
    assert.equal(fight.hit(soldier, 5, "ranged"), 0, "grounded: immune to ranged");
    run(fight, player, 34);
    assert.equal(grub.soldier, null);
});
