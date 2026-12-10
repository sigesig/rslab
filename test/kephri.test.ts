import { test } from "node:test";
import assert from "node:assert/strict";
import { SimNpc, SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { chebyshev, tile, tileKey } from "../src/core/tile.js";
import {
    ARCANE_TILES,
    CHARGE_TICKS,
    KEPHRI_CENTRE,
    KEPHRI_FINAL_HP,
    KEPHRI_SHIELD_HP,
    KephriFight,
    PLAYER_START,
    SWARM_ANCHORS,
    THROWN_TEXT,
} from "../src/toa/rooms/kephri.js";
import { ToaScaling } from "../src/toa/scaling.js";

function setup(opts: { raid?: number; path?: number; invocations?: string[]; seed?: number } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 7));
    const player = new SimPlayer("p", PLAYER_START);
    const active = new Set(opts.invocations ?? []);
    const blasts: { tick: number; max: number }[] = [];
    const fight = new KephriFight(fx, new ToaScaling(opts.raid ?? 0, opts.path ?? 0), (k) => active.has(k), () => true, player, {
        blast: (max) => blasts.push({ tick: fight.ticks, max }),
    });
    const events: FxEvent[] = [];
    fight.start();
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            fight.tick();
            events.push(...fx.drain());
        }
    };
    return { fx, player, fight, run, blasts, events };
}

/** Breaks her current shield with one big hit. */
const breakShield = (fight: KephriFight) => fight.hitKephri(fight.kephri.hp + 50);

test("her fireball lands where the player stood three ticks after the throw", () => {
    const { fight, run, blasts, player, events } = setup();
    run(4);
    assert.equal(events.filter((e) => e.kind === "npc-anim").length, 0, "first attack waits 5 ticks");
    run(1);
    const anims = events.filter((e) => e.kind === "npc-anim" && e.seq === "seq.npc_kephri_attack_magic_radial");
    assert.equal(anims.length, 1);
    run(3);
    const shadow = events.find((e) => e.kind === "spot" && e.spot === "spotanim.gargboss_debris_shadow_120");
    assert.ok(shadow && shadow.kind === "spot");
    assert.deepEqual(shadow.at, PLAYER_START);
    run(3);
    assert.deepEqual(blasts, [{ tick: 10, max: 24 }]);

    player.tile = tile(25, 32);
    run(3);
    player.tile = tile(26, 32);
    run(6);
    assert.equal(blasts.length, 1, "stepping off the shadow dodges it");
    assert.ok(fight.ticks >= 20);
});

test("higher path levels drop the fireball faster", () => {
    const { fight, run, blasts } = setup({ path: 6 });
    assert.equal(fight.flightSteps, 3);
    run(5 + 3 + 1);
    assert.deepEqual(blasts.map((b) => b.tick), [8]);
    assert.equal(blasts[0].max, new ToaScaling(0, 6).maxHit(24));
});

test("three autos, then a dung strike that throws the player away from her and lays dung behind", () => {
    const { fight, run, player, events } = setup();
    run(5 + 6 * 3);
    assert.ok(events.some((e) => e.kind === "spot" && e.spot === "spotanim.kephri_indicate_player_for_dung"));
    run(5);
    assert.ok(events.some((e) => e.kind === "message" && e.text === THROWN_TEXT));
    assert.deepEqual(player.tile, tile(23, 32), "thrown west to the arena edge");
    run(6);
    assert.ok(fight.dung.has(tileKey(tile(24, 32))));
    assert.ok(fight.dung.has(tileKey(tile(23, 32))), "the landing tile gets a pile too");
    assert.ok(player.hp < 99 && !fight.dung.has(tileKey(player.tile)), "a pile under the player shoves them off");
});

test("a throw goes away from her centre, diagonal unless one axis clearly dominates", () => {
    const { fight } = setup();
    assert.deepEqual(fight.throwPath(tile(36, 37)), { landing: tile(39, 40), sx: 1, sz: 1 });
    assert.deepEqual(fight.throwPath(tile(31, 36)), { landing: tile(31, 40), sx: 0, sz: 1 });
    assert.deepEqual(fight.throwPath(tile(35, 32)).landing, tile(39, 32));
    assert.equal(fight.linePath(tile(35, 32), tile(39, 32), 1, 0).length, 5);
});

test("standing on dung hurts and shoves the player to an open tile", () => {
    const { fight, run, player } = setup();
    fight.dung.set(tileKey(player.tile), { id: 99, type: "loc.kephri_dung", tile: player.tile });
    run(1);
    assert.equal(player.hp, 99 - 3);
    assert.equal(chebyshev(player.tile, PLAYER_START), 1);
    assert.ok(fight.open(player.tile));
});

test("after a dung strike the next special lays eggs: two dark eggs hatch agile scarabs, the rest explode", () => {
    const { fight, run, player, events } = setup();
    player.tile = tile(24, 24);
    run(5 + 6 * 3 + 13 + 6 * 3);
    run(1);
    run(4);
    assert.equal(fight.eggs.length, 12);
    assert.equal(fight.eggs.filter((e) => e.dark).length, 2);
    const small = fight.eggs.find((e) => !e.dark)!;
    assert.equal(fight.hitEgg(small.npc), 35);
    assert.equal(fight.eggs.length, 11);
    run(15);
    assert.equal(fight.eggs.length, 0);
    assert.equal(fight.agile.length, 2);
    assert.ok(events.some((e) => e.kind === "spot" && e.spot.startsWith("spotanim.vfx_scarab_explosion")));
});

test("a hit that would empty the shield leaves her on 1 and stuns her; she can't be hurt while stunned", () => {
    const { fight, run } = setup();
    assert.equal(fight.kephri.hp, KEPHRI_SHIELD_HP);
    assert.equal(fight.hitKephri(200), KEPHRI_SHIELD_HP - 1);
    assert.equal(fight.phase, "stun_1");
    assert.equal(fight.form, "npc.toa_kephri_boss_weak");
    assert.equal(fight.hitKephri(50), 0);
    assert.equal(fight.guardians.map((g) => g.kind).join(), "spitting");
    run(54);
    assert.equal(fight.phase, "shield_2");
    assert.ok(fight.kephri.hp > 1, "leaked swarms recharged her shield");
});

test("swarms crawl in two tiles a tick and recharge about 10% each, overcharging up to 115%", () => {
    const { fight, run } = setup({ seed: 11 });
    breakShield(fight);
    run(5);
    assert.equal(fight.swarms.length, 1);
    const swarm = fight.swarms[0];
    assert.ok(SWARM_ANCHORS.some((span) => span.some((t) => t.x === swarm.npc.tile.x && t.z === swarm.npc.tile.z)));
    assert.equal(fight.swarmTargetable(swarm), false);
    assert.equal(fight.hitSwarm(swarm.npc), 0, "untargetable for 4 ticks");
    run(4);
    assert.equal(fight.swarmTargetable(swarm), true);
    const before = chebyshev(swarm.npc.tile, KEPHRI_CENTRE);
    run(1);
    assert.equal(chebyshev(swarm.npc.tile, KEPHRI_CENTRE), Math.max(3, before - 2));
    for (let i = 0; i < 30 && !swarm.arrived; i++) run(1);
    assert.ok(fight.kephri.hp >= 1 + 14 && fight.kephri.hp <= 1 + 15);
    fight.healKephri(1000);
    assert.equal(fight.kephri.hp, Math.floor(KEPHRI_SHIELD_HP * 1.15));
});

test("killing every swarm as it comes leaves her shield at 1; stun one sends 28, the last ones fade", () => {
    const { fight, run } = setup();
    breakShield(fight);
    const seen = new Set<unknown>();
    for (let i = 0; i < 54; i++) {
        run(1);
        for (const s of [...fight.swarms]) {
            seen.add(s.npc);
            if (fight.swarmTargetable(s)) fight.hitSwarm(s.npc);
        }
    }
    assert.equal(seen.size, 28);
    assert.equal(fight.phase, "shield_2");
    assert.equal(fight.kephri.hp, 1);
});

test("path level 2+ sends trios", () => {
    assert.equal(setup({ path: 1 }).fight.tripleEvery(), 0);
    assert.equal(setup({ path: 3 }).fight.tripleEvery(), 8);
    assert.equal(setup({ path: 6 }).fight.tripleEvery(), 4);
});

test("bomber scarabs fly every 12 ticks while she is stunned", () => {
    const { fight, run, events } = setup();
    run(2);
    breakShield(fight);
    run(30);
    const bombs = events.filter((e) => e.kind === "projectile" && e.spot === "spotanim.kephri_kamikaze_scarab");
    assert.ok(bombs.length >= 2 && bombs.length <= 3);
    const first = bombs[0];
    assert.ok(first.kind === "projectile" && !("hp" in first.from));
});

test("the second stun brings a soldier that heals her and an arcane scarab that charges, blasts and moves", () => {
    const { fight, run, player, events } = setup();
    breakShield(fight);
    run(54);
    breakShield(fight);
    assert.equal(fight.phase, "stun_2");
    run(1);
    const kinds = fight.guardians.map((g) => g.kind);
    assert.ok(kinds.includes("soldier") && kinds.includes("arcane"));
    const arcane = fight.guardians.find((g) => g.kind === "arcane")!;
    const hp = player.hp;
    player.overhead = "magic";
    for (let i = 0; i < 40 && fight.arcaneCountdown(arcane) !== 0; i++) run(1);
    run(3);
    const taken = hp - player.hp;
    assert.ok(taken <= Math.floor(65 * 0.33) + 20, `prayer cut the arcane blast (took ${taken})`);
    assert.deepEqual(arcane.npc.tile, ARCANE_TILES[1]);
    assert.ok(events.some((e) => e.kind === "projectile" && e.spot === "spotanim.toa_kephri_melee_heal"));
});

test("the arcane scarab moves off after 2 + team hits or one hit of 39+", () => {
    const { fight, run } = setup();
    const arcane = fight.spawnGuardian("arcane");
    fight.hitGuardian(arcane.npc, 5);
    fight.hitGuardian(arcane.npc, 5);
    assert.equal(arcane.relocating, false);
    fight.hitGuardian(arcane.npc, 0);
    assert.equal(arcane.relocating, true, "a third hit, even a miss, moves it");
    run(2);
    assert.deepEqual(arcane.npc.tile, ARCANE_TILES[1]);
    arcane.npc.hp = arcane.npc.maxHp;
    fight.hitGuardian(arcane.npc, 39);
    assert.equal(arcane.relocating, true);
    assert.ok(CHARGE_TICKS > 0);
});

test("More Overlords adds a soldier to the first stun", () => {
    const { fight, run } = setup({ invocations: ["more_overlords"] });
    breakShield(fight);
    run(1);
    assert.deepEqual(fight.guardians.map((g) => g.kind), ["spitting", "soldier"]);
});

test("the third shield gives way to her final phase on her real health, and she dies to it", () => {
    const { fight, run, player, events } = setup({ raid: 300 });
    breakShield(fight);
    run(54);
    breakShield(fight);
    run(51);
    assert.equal(fight.phase, "shield_3");
    const restores = fight.defenceRestores;
    player.tile = tile(35, 32);
    player.hp = 99;
    breakShield(fight);
    assert.equal(fight.phase, "final");
    assert.equal(fight.defenceRestores, restores + 1);
    assert.equal(fight.kephri.hp, new ToaScaling(300).hitpoints(KEPHRI_FINAL_HP));
    assert.deepEqual(player.tile, tile(39, 32), "the final dung strike throws everyone");
    run(1);
    assert.ok(events.filter((e) => e.kind === "message" && e.text === THROWN_TEXT).length >= 1);
    assert.equal(fight.hitKephri(5000), new ToaScaling(300).hitpoints(KEPHRI_FINAL_HP));
    assert.equal(fight.dead, true);
    assert.equal(fight.guardians.length + fight.swarms.length + fight.eggs.length + fight.agile.length, 0);
});

test("agile scarabs run from a close player and die on a dung pile", () => {
    const { fight, run, player } = setup();
    player.tile = tile(26, 36);
    fight.agile.push({ npc: new SimNpc("npc.toa_kephri_scarab_rangekite", tile(27, 37), 30), path: [] });
    run(1);
    const scarab = fight.agile[0];
    assert.deepEqual(scarab.npc.tile, tile(29, 39));
    fight.dung.set(tileKey(scarab.npc.tile), { id: 1, type: "loc.kephri_dung", tile: scarab.npc.tile });
    run(1);
    assert.equal(fight.agile.length, 0);
});

test("Lively Larvae: four dark eggs a raider instead of two (wiki)", () => {
    assert.equal(setup()["fight"]["darkCount"](), 2);
    assert.equal(setup({ invocations: ["lively_larvae"] })["fight"]["darkCount"](), 4);
});

test("Medic!: its swarms crawl one tile a tick, half a shield swarm's speed", () => {
    const { fight, run } = setup({ invocations: ["medic"] });
    const swarms = () => fight["swarms"] as { npc: { tile: { x: number; z: number } }; medic: boolean; path: unknown[] }[];
    fight["spawnSwarm"](false, true);
    const medic = swarms().find((s) => s.medic)!;
    assert.ok(medic);
    run(5);
    const moving = swarms().filter((s) => s.medic && s.path.length > 0);
    assert.ok(moving.length > 0);
    for (const s of moving) assert.equal(s.path.length, 1);
});
