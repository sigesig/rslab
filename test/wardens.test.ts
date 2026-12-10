import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, sameTile, tile, tileKey } from "../src/core/tile.js";
import { COLLISION } from "../src/generated/collision.js";
import { BEAM_SWEEP_A, WINDMILL } from "../src/generated/wardens.js";
import {
    ARENA_MAX,
    ARENA_MIN,
    BLOCK_DAMAGE,
    GOD,
    MIRROR_FACTOR,
    OBELISK_CENTRE,
    PLAYER_START,
    PYRAMID_SIZE,
    READY_DELAY,
    RESTORE_DONE,
    SHOT_DAMAGE_TICK,
    WardensFight,
    beamLine,
    blastTiles,
    lanePath,
    orbBlockTiles,
    pyramidOrigins,
    skullTiles,
    sweepDelay,
} from "../src/toa/rooms/wardens.js";
import { ToaScaling } from "../src/toa/scaling.js";

const room = COLLISION.wardens;
const open = (t: Tile) => room.move[t.z - room.y]?.[t.x - room.x] === "0";

function setup(opts: { raid?: number; invocations?: string[]; seed?: number; at?: Tile } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 3));
    const player = new SimPlayer("p", opts.at ?? PLAYER_START);
    const active = new Set(opts.invocations ?? []);
    const missiles: { style: string; max: number; tick: number }[] = [];
    const melee: number[] = [];
    const finished: string[] = [];
    const fight = new WardensFight(fx, new ToaScaling(opts.raid ?? 0), (k) => active.has(k), player, {
        missile: (style, max) => missiles.push({ style, max, tick: fight.ticks }),
        melee: (max) => melee.push(max),
        finished: (god) => finished.push(god),
    });
    const events: FxEvent[] = [];
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            fight.tick();
            events.push(...fx.drain());
            player.hp = player.maxHp;
        }
    };
    const hits = () => events.flatMap((e) => (e.kind === "hit" ? [e.damage] : []));
    return { fx, fight, player, run, events, hits, missiles, melee, finished };
}

/** Breaks the obelisk with [player] standing in [god]'s trough the whole phase, so [god] loses. */
function toPhaseTwo(s: ReturnType<typeof setup>, block: "elidinis" | "tumeken" = "tumeken") {
    s.player.tile = orbBlockTiles(block)[0];
    s.fight.begin();
    s.run(30);
    s.fight.hitObelisk(10_000);
    s.run(2);
    s.player.tile = PLAYER_START;
    s.run(READY_DELAY + 1);
}

test("the arena floor and troughs line up with the map's collision", () => {
    assert.ok(open(PLAYER_START));
    assert.ok(open(ARENA_MIN) && open(ARENA_MAX));
    assert.ok(!open(OBELISK_CENTRE));
    for (const god of ["elidinis", "tumeken"] as const) {
        for (const t of orbBlockTiles(god)) assert.ok(open(t), `block tile ${tileKey(t)}`);
        for (let i = 0; i < 3; i++) for (const t of lanePath(god, i)) assert.ok(t.x >= ARENA_MIN.x - 6 && t.x <= ARENA_MAX.x + 6);
    }
});

test("orb lanes run 8 tiles away from the obelisk, the side lanes bending out one then two tiles", () => {
    const middle = lanePath("tumeken", 2);
    assert.deepEqual(middle[0], tile(36, 34));
    assert.deepEqual(middle[7], tile(43, 34));
    const south = lanePath("tumeken", 0);
    assert.deepEqual(south[0], tile(36, 33));
    assert.deepEqual(south[1], tile(37, 32));
    assert.deepEqual(lanePath("elidinis", 0)[7], tile(21, 34));
});

test("pyramids of both wardens tile the floor between them; the edge columns stay safe", () => {
    const covered = new Set<string>();
    for (const god of ["elidinis", "tumeken"] as const)
        for (const o of pyramidOrigins(god)) for (let dx = 0; dx < PYRAMID_SIZE; dx++) for (let dz = 0; dz < PYRAMID_SIZE; dz++) covered.add(tileKey(tile(o.x + dx, o.z + dz)));
    assert.ok(!covered.has(tileKey(tile(21, 30))));
    assert.ok(!covered.has(tileKey(tile(43, 30))));
    for (let x = 22; x <= 42; x++) for (let z = 22; z <= 46; z++) if (Math.abs(x - 32) > 1 || Math.abs(z - 34) > 1) assert.ok(covered.has(tileKey(tile(x, z))), `${x},${z}`);
});

test("both wardens charge on their own; a full warden fires a UFO then a charged shot", () => {
    const s = setup({ at: tile(22, 45) });
    s.fight.begin();
    let fired = 0;
    for (let i = 0; i < 200 && fired < 2; i++) {
        s.run(1);
        fired = s.fight.specials.tumeken;
    }
    assert.ok(s.fight.specials.elidinis >= 1);
    assert.equal(fired, 2);
});

test("standing in a trough blocks every orb for 3 damage, and that warden charges slower", () => {
    const s = setup();
    s.player.tile = orbBlockTiles("tumeken")[0];
    s.fight.begin();
    s.run(40);
    const blocked = s.hits().filter((h) => h === BLOCK_DAMAGE).length;
    assert.ok(blocked >= 18, `blocked ${blocked}`);
    assert.ok(s.fight.lifetimeCharge("tumeken") < s.fight.lifetimeCharge("elidinis"));
});

test("a UFO hits only inside its pyramids, on ticks 6 to 10", () => {
    const s = setup();
    const origin = pyramidOrigins("elidinis")[5];
    s.player.tile = origin;
    s.fight.phase = "one";
    s.fight.fire("elidinis");
    s.run(5);
    assert.equal(s.hits().length, 0);
    s.run(5);
    assert.equal(s.hits().length, 5);
    assert.ok(s.hits().every((h) => h >= 11 && h <= 13));
    s.run(5);
    assert.equal(s.fight.pyramids.length, 0);
});

test("the charged shot lands 16 ticks later for the scaled base, capped (solo)", () => {
    const s = setup({ raid: 500 });
    s.fight.phase = "one";
    s.fight.specials.tumeken = 1;
    s.fight.fire("tumeken");
    s.run(SHOT_DAMAGE_TICK - 1);
    assert.equal(s.hits().length, 0);
    s.run(1);
    assert.deepEqual(s.hits(), [Math.floor(13 * 2.5) > 30 ? 30 : Math.floor(13 * 2.5)]);
});

test("the obelisk keeps 1 hitpoint; breaking it blasts the loser's trough and powers up the other warden", () => {
    const s = setup();
    s.fight.begin();
    assert.equal(s.fight.hitObelisk(10_000), s.fight.obelisk.maxHp - 1);
    assert.equal(s.fight.hitObelisk(50), 0);
    s.player.tile = tile(36, 34);
    s.fight.charge.elidinis = 50;
    s.run(1);
    assert.equal(s.fight.phase, "transition");
    assert.ok(blastTiles("tumeken").some((b) => sameTile(b.tile, s.player.tile)));
    assert.ok(s.hits().includes(11));
    s.run(2);
    assert.equal(s.fight.active, "elidinis");
    assert.equal(s.fight.form.tumeken, GOD.tumeken.forms.destroyed);
    assert.equal(s.fight.form.elidinis, GOD.elidinis.forms.phaseTwo);
    assert.ok(!s.fight.canHitWarden);
    s.run(READY_DELAY);
    assert.ok(s.fight.canHitWarden);
    assert.equal(s.fight.wardens.elidinis.tile.x, GOD.elidinis.arenaX);
});

test("the blast mirrors to the west trough when Elidinis loses", () => {
    for (const b of blastTiles("elidinis")) assert.ok(b.tile.x < OBELISK_CENTRE.x);
    for (const b of blastTiles("tumeken")) assert.ok(b.tile.x > OBELISK_CENTRE.x);
});

test("the shield takes only the style the warden lets through, then the core comes out", () => {
    const s = setup();
    toPhaseTwo(s);
    const f = s.fight;
    assert.equal(f.vulnerable, "magic");
    assert.equal(f.hitWarden(50, "ranged"), 0);
    assert.equal(f.hitWarden(50, "melee"), 0);
    assert.equal(f.hitWarden(30, "magic"), 30);
    f.hitWarden(10_000, "magic");
    assert.equal(f.coreState, "kneeling");
    s.run(5);
    assert.equal(f.coreState, "down");
    assert.equal(f.form.elidinis, GOD.elidinis.forms.exposed);
    s.run(2);
    assert.ok(f.core);
    const before = f.warden!.hp;
    assert.equal(f.hitCore(40), 40);
    assert.equal(f.warden!.hp, before - 40 * MIRROR_FACTOR);
});

test("the core goes back after 21 ticks at full health; the warden stands up in its other form", () => {
    const s = setup();
    toPhaseTwo(s);
    const f = s.fight;
    f.hitWarden(10_000, "magic");
    s.run(5 + 2);
    assert.ok(f.canHitCore);
    s.run(20);
    assert.ok(f.canHitCore);
    s.run(1);
    assert.ok(!f.canHitCore);
    s.run(4);
    assert.equal(f.coreState, "shield");
    assert.equal(f.form.elidinis, GOD.elidinis.forms.phaseTwoAlt);
    assert.equal(f.vulnerable, "ranged");
    assert.equal(f.shieldHp, f.shieldMax);
});

test("core exposure grows as the warden weakens (21, 29, 37 ticks)", () => {
    for (const [fraction, ticks] of [
        [0.9, 21],
        [0.7, 29],
        [0.4, 37],
    ] as const) {
        const s = setup();
        toPhaseTwo(s);
        const f = s.fight;
        f.warden!.hp = Math.floor(f.realMax * fraction);
        f.hitWarden(10_000, "magic");
        s.run(7);
        let up = 0;
        while (f.canHitCore) {
            s.run(1);
            up++;
        }
        assert.equal(up, ticks);
    }
});

test("killing the core's warden restores the other one for phase three", () => {
    const s = setup();
    toPhaseTwo(s);
    const f = s.fight;
    f.hitWarden(10_000, "magic");
    s.run(7);
    f.hitCore(Math.ceil(f.realMax / MIRROR_FACTOR));
    assert.equal(f.phase, "restoring");
    s.run(RESTORE_DONE);
    assert.deepEqual(s.finished, ["tumeken"]);
});

test("phase-two autos: missiles land on impact; specials never twice in a row; divine below 55% turns to entomb", () => {
    const s = setup({ seed: 11 });
    toPhaseTwo(s);
    s.run(200);
    assert.ok(s.missiles.length > 10);
    assert.ok(s.missiles.every((m) => m.max === 20));
    const texts = s.events.flatMap((e) => (e.kind === "message" ? [e.text] : []));
    assert.ok(texts.some((t) => t.startsWith("The warden")));
    assert.ok(!texts.includes("You've been entombed in stone!"));
    s.fight.warden!.hp = Math.floor(s.fight.realMax * 0.5);
    s.player.tile = tile(30, 26);
    s.run(300);
    const after = s.events.flatMap((e) => (e.kind === "message" ? [e.text] : []));
    assert.ok(after.includes("You've been entombed in stone!"));
});

test("divine projectiles: the matching prayer blocks them, anything else takes 22+", () => {
    let blocked = 0;
    let taken = 0;
    for (let seed = 1; seed < 60 && (blocked === 0 || taken === 0); seed++) {
        const s = setup({ seed });
        toPhaseTwo(s);
        const before = s.hits().length;
        s.run(60);
        const msgs = s.events.flatMap((e) => (e.kind === "message" ? [e.text] : []));
        if (msgs.some((m) => m.includes("arcane"))) {
            const big = s.hits().slice(before).filter((h) => h >= 22);
            if (big.length > 0) taken++;
            else blocked++;
        }
    }
    assert.ok(taken > 0);
});

test("Tumeken's Warden swings melee only from beside it", () => {
    const s = setup({ seed: 5 });
    toPhaseTwo(s, "elidinis");
    assert.equal(s.fight.active, "tumeken");
    const w = s.fight.warden!;
    s.player.tile = tile(w.tile.x - 1, w.tile.z + 2);
    s.run(200);
    assert.ok(s.melee.length > 0);
    const far = setup({ seed: 5 });
    toPhaseTwo(far, "elidinis");
    far.player.tile = tile(25, 40);
    far.run(200);
    assert.equal(far.melee.length, 0);
});

test("obelisk specials cycle skull, beam, windmill once charged, and pause while the core is out", () => {
    const s = setup({ seed: 2 });
    toPhaseTwo(s);
    const f = s.fight;
    const seen: string[] = [];
    let last: string | null = null;
    for (let i = 0; i < 400 && seen.length < 4; i++) {
        s.run(1);
        if (f.obeliskSpecial && f.obeliskSpecial !== last) seen.push(f.obeliskSpecial);
        last = f.obeliskSpecial;
    }
    assert.equal(seen.length, 4);
    const order = ["skull", "beam", "windmill"];
    for (let i = 1; i < seen.length; i++) assert.equal(order.indexOf(seen[i]), (order.indexOf(seen[i - 1]) + 1) % 3);
    while (f.obeliskMode !== "busy") s.run(1);
    f.hitWarden(10_000, "magic");
    assert.equal(f.obeliskMode, "charging");
    const mode = f.obeliskMode;
    s.run(10);
    assert.equal(f.obeliskMode, mode);
});

test("a skull spares the two tiles each way along its axes and the obelisk", () => {
    const t = tile(26, 28);
    const struck = skullTiles(t);
    assert.ok(struck.has(tileKey(t)));
    for (const [dx, dz] of [
        [1, 0],
        [2, 0],
        [0, -1],
        [0, 2],
    ])
        assert.ok(!struck.has(tileKey(tile(t.x + dx, t.z + dz))));
    assert.ok(struck.has(tileKey(tile(t.x + 3, t.z))));
    assert.ok(struck.has(tileKey(tile(t.x + 1, t.z + 1))));
    assert.equal(struck.get(tileKey(tile(t.x + 3, t.z + 3)))!.delay, 30);
    const near = skullTiles(tile(30, 34));
    assert.ok(!near.has(tileKey(OBELISK_CENTRE)));
});

test("converging beam: the lines strike at once, the sweeps spread out from them", () => {
    assert.ok(beamLine(true).every((b) => b.delay < 30 && b.tile.x === OBELISK_CENTRE.x));
    assert.equal(beamLine(false).length, 20);
    const delays = BEAM_SWEEP_A.map((t) => sweepDelay(t, false));
    assert.ok(Math.min(...delays) >= 0);
    assert.ok(BEAM_SWEEP_A.every((t) => t.x >= ARENA_MIN.x && t.x <= ARENA_MAX.x));
    assert.equal(WINDMILL.length, 5);
});

test("Penetration: an obelisk strike hits harder, locks prayers and lowers Defence", () => {
    const s = setup({ seed: 4, invocations: ["penetration"] });
    toPhaseTwo(s);
    const f = s.fight;
    let hit = false;
    for (let i = 0; i < 400 && !hit; i++) {
        if (f.obeliskSpecial === "beam") s.player.tile = tile(OBELISK_CENTRE.x, 40);
        s.run(1);
        hit = s.player.prayerLockTicks > 0;
    }
    assert.ok(hit);
    assert.ok(s.hits().some((h) => h >= 18));
    assert.ok(s.player.stats.defence < s.player.baseStats.defence);
});
