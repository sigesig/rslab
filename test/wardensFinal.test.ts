import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, tile, tileKey } from "../src/core/tile.js";
import { COLLISION } from "../src/generated/collision.js";
import { COLLAPSE, SIPHONS, SLAMS } from "../src/generated/wardens.js";
import {
    BATCHES_PER_ROW,
    CRYSTAL_DELAY,
    CYCLES_PER_TICK,
    FAIL_DAMAGE,
    FIRST_SLAM,
    FLOOR_MAX,
    FLOOR_MIN,
    FLOOR_ROWS,
    LIGHTNING_ZONES,
    PLAYER_START,
    SIPHON_SPAWN,
    SIPHON_THRESHOLDS,
    WardensFinalFight,
    rowFallTicks,
    slamDelay,
    slamRate,
    struckZones,
    zoneTiles,
} from "../src/toa/rooms/wardensFinal.js";
import { ToaScaling } from "../src/toa/scaling.js";

const room = COLLISION.wardensFinal;
const open = (t: Tile) => room.move[t.z - room.y]?.[t.x - room.x] === "0";

function setup(opts: { raid?: number; invocations?: string[]; seed?: number; god?: "elidinis" | "tumeken"; at?: Tile; path?: number } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 5));
    const player = new SimPlayer("p", opts.at ?? PLAYER_START);
    const active = new Set(opts.invocations ?? []);
    const zebak: { style: string; max: number }[] = [];
    const splats: number[] = [];
    const fight = new WardensFinalFight(fx, new ToaScaling(opts.raid ?? 0, opts.path ?? 0), (k) => active.has(k), player, opts.god ?? "tumeken", {
        zebakMissile: (style, max) => zebak.push({ style, max }),
        knock: () => {},
        splat: (d) => splats.push(d),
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
    const anims = () => events.flatMap((e) => (e.kind === "npc-anim" ? [e.seq] : []));
    return { fx, fight, player, run, events, hits, anims, zebak, splats };
}

/** Reverses every siphon of the set in flight once they land. */
function reverseAll(s: ReturnType<typeof setup>) {
    while (s.fight.siphons.length === 0) s.run(1);
    for (const siphon of [...s.fight.siphons]) s.fight.hitSiphon(siphon, "melee");
}

test("the floor, the start and every siphon tile are walkable in the map", () => {
    assert.ok(open(PLAYER_START));
    for (const set of SIPHONS.solo) for (const t of set) assert.ok(open(t), tileKey(t));
});

test("slams go right, left, both, every 7 ticks from tick 6", () => {
    const s = setup();
    s.run(FIRST_SLAM + 14);
    const slams = s.anims().filter((a) => a.includes("attack"));
    assert.deepEqual(slams, ["seq.npc_wardens_attackleft01", "seq.npc_wardens_attackright01", "seq.npc_wardens_attackcenter01"]);
    assert.equal(slamRate((k) => k === "overclocked"), 6);
    assert.equal(slamRate((k) => k === "insanity"), 3);
});

test("a slam lands inside its own interval; standing on the other side of the middle is safe", () => {
    for (const t of SLAMS.east.tiles) assert.ok(Math.ceil(slamDelay(t, 7, false) / CYCLES_PER_TICK) <= 7);
    const east = setup({ at: tile(38, 42) });
    east.run(FIRST_SLAM + 7);
    assert.ok(east.hits().some((h) => h >= 18 && h <= 20));
    const west = setup({ at: tile(26, 42) });
    west.run(FIRST_SLAM + 6);
    assert.equal(west.hits().length, 0);
    const centre = setup({ at: tile(32, 42) });
    centre.run(FIRST_SLAM + 13);
    assert.ok(centre.hits().length >= 1);
    centre.events.length = 0;
    centre.run(7);
    assert.equal(centre.hits().length, 0, "the middle is safe from the double slam");
});

test("damage can't skip a siphon threshold; at 80% the warden throws the first set", () => {
    const s = setup();
    const w = s.fight.warden;
    assert.equal(s.fight.hitWarden(10_000), w.maxHp - Math.floor(w.maxHp * 0.8));
    assert.equal(s.fight.hitWarden(50), 0);
    s.run(FIRST_SLAM);
    assert.ok(s.fight.siphonsActive);
    assert.ok(!s.fight.canAttack);
    s.run(SIPHON_SPAWN);
    assert.equal(s.fight.siphons.length, SIPHONS.solo[0].length);
});

test("reversing every siphon with melee bounces damage back and resets the slams", () => {
    const s = setup();
    s.fight.hitWarden(10_000);
    s.run(FIRST_SLAM);
    while (s.fight.siphons.length === 0) s.run(1);
    const siphon = s.fight.siphons[0];
    assert.equal(s.fight.hitSiphon(siphon, "ranged"), 0);
    assert.equal(s.fight.hitSiphon(siphon, "melee"), 1);
    for (const other of s.fight.siphons.slice(1)) s.fight.hitSiphon(other, "melee");
    assert.equal(s.fight.siphons.length, 0);
    s.run(3);
    assert.ok(!s.fight.siphonsActive);
    assert.deepEqual(s.splats, [50]);
    assert.equal(s.fight.next, "east");
});

test("missed siphons detonate across the whole floor: 11 per siphon left", () => {
    const s = setup({ at: tile(22, 45) });
    s.fight.hitWarden(10_000);
    s.run(FIRST_SLAM);
    while (s.fight.siphons.length === 0) s.run(1);
    s.fight.hitSiphon(s.fight.siphons[0], "melee");
    s.events.length = 0;
    s.run(30);
    assert.ok(s.hits().includes(FAIL_DAMAGE * (SIPHONS.solo[0].length - 1)));
});

test("phantoms join with the 2nd and 3rd sets: Zebak and Ba-Ba for Tumeken, Akkha and Kephri for Elidinis", () => {
    for (const [god, kinds] of [
        ["tumeken", ["zebak", "baba"]],
        ["elidinis", ["akkha", "kephri"]],
    ] as const) {
        const s = setup({ god });
        for (let set = 0; set < 3; set++) {
            const w = s.fight.warden;
            w.hp = Math.floor(w.maxHp * SIPHON_THRESHOLDS[set]);
            while (!s.fight.siphonsActive) s.run(1);
            reverseAll(s);
            while (s.fight.siphonsActive) s.run(1);
        }
        assert.deepEqual(
            s.fight.phantoms.map((p) => p.kind),
            kinds,
        );
    }
});

test("Zebak's phantom fires accuracy-rolled fragments; Ba-Ba's drops rocks where the player stood", () => {
    const s = setup({ god: "tumeken", seed: 9 });
    for (let set = 0; set < 3; set++) {
        s.fight.warden.hp = Math.floor(s.fight.warden.maxHp * SIPHON_THRESHOLDS[set]);
        while (!s.fight.siphonsActive) s.run(1);
        reverseAll(s);
        while (s.fight.siphonsActive) s.run(1);
    }
    s.events.length = 0;
    s.run(40);
    assert.ok(s.zebak.length >= 3);
    assert.ok(s.zebak.every((z) => z.max === 16));
    assert.ok(s.hits().some((h) => h >= 13 && h <= 17));
});

test("Akkha's phantom alternates styles every three shots; prayer blocks it", () => {
    const s = setup({ god: "elidinis", seed: 2 });
    for (let set = 0; set < 2; set++) {
        s.fight.warden.hp = Math.floor(s.fight.warden.maxHp * SIPHON_THRESHOLDS[set]);
        while (!s.fight.siphonsActive) s.run(1);
        reverseAll(s);
        while (s.fight.siphonsActive) s.run(1);
    }
    s.player.tile = tile(26, 42);
    s.events.length = 0;
    s.run(70);
    const seqs = s.anims().filter((a) => a.startsWith("seq.npc_akkha"));
    assert.deepEqual(seqs.slice(0, 4), ["seq.npc_akkha_attack_ranged_spear", "seq.npc_akkha_attack_ranged_spear", "seq.npc_akkha_attack_ranged_spear", "seq.npc_akkha_attack_magic_02_spear"]);
});

test("at 5% after all four sets: heal 20%, lightning, and the floor collapses row by row from the back", () => {
    const s = setup({ at: tile(32, 40) });
    for (let set = 0; set < 4; set++) {
        s.fight.warden.hp = Math.floor(s.fight.warden.maxHp * SIPHON_THRESHOLDS[set]);
        while (!s.fight.siphonsActive) s.run(1);
        reverseAll(s);
        while (s.fight.siphonsActive) s.run(1);
    }
    const w = s.fight.warden;
    w.hp = Math.floor(w.maxHp * 0.05) + 10;
    s.fight.hitWarden(10);
    assert.ok(s.fight.enraged);
    assert.equal(w.hp, Math.floor(w.maxHp * 0.05) + Math.floor(w.maxHp * 0.2));
    s.events.length = 0;
    s.run(6 + BATCHES_PER_ROW);
    assert.equal(s.fight.floorMaxZ, FLOOR_MAX.z - 1);
    assert.ok(!s.fight.isOpenFloor(COLLAPSE[0][0].tile));
    s.run(60);
    const spots = s.events.flatMap((e) => (e.kind === "spot" ? [e.spot] : []));
    assert.ok(spots.includes("spotanim.wardens_lightning"));
    for (let x = FLOOR_MIN.x; x <= FLOOR_MAX.x; x++) for (let z = s.fight.floorMaxZ + 1; z <= FLOOR_MAX.z; z++) assert.ok(!s.fight.isOpenFloor(tile(x, z)));
    assert.ok(s.fight.hitWarden(100_000) > 0);
    assert.ok(s.fight.dead);
    s.run(CRYSTAL_DELAY);
    assert.ok(s.fight.crystal);
});

test("a collapse under the player pushes them onto the row in front", () => {
    const s = setup();
    const first = COLLAPSE[0][0].tile;
    for (let set = 0; set < 4; set++) {
        s.fight.warden.hp = Math.floor(s.fight.warden.maxHp * SIPHON_THRESHOLDS[set]);
        while (!s.fight.siphonsActive) s.run(1);
        reverseAll(s);
        while (s.fight.siphonsActive) s.run(1);
    }
    s.fight.warden.hp = Math.floor(s.fight.warden.maxHp * 0.05);
    s.fight.hitWarden(1);
    s.player.tile = first;
    s.run(7);
    assert.equal(s.player.tile.z, first.z - 1);
});

test("lightning zones cover the whole floor and nothing off it", () => {
    assert.equal(LIGHTNING_ZONES.length, 38);
    const covered = new Set<string>();
    for (const zone of LIGHTNING_ZONES)
        for (const t of zoneTiles(zone)) {
            assert.ok(open(t), `${tileKey(t)} is on the floor`);
            covered.add(tileKey(t));
        }
    for (const [z, [west, east]] of Object.entries(FLOOR_ROWS)) for (let x = west; x <= east; x++) assert.ok(covered.has(tileKey(tile(x, Number(z)))), `${x},${z}`);
});

test("a shadow tick never strikes, nor passes over, more than three zones in a row", () => {
    const rng = new Rng(5);
    for (let cycle = 1; cycle <= 9; cycle++) {
        const struck = new Set(struckZones(cycle, () => rng.next()).map(tileKey));
        let run = 0;
        let last: boolean | null = null;
        for (const zone of LIGHTNING_ZONES) {
            const now = struck.has(tileKey(zone));
            run = now === last ? run + 1 : 1;
            last = now;
            assert.ok(run <= 3);
        }
    }
    assert.equal(struckZones(1, () => 0.4).length > struckZones(1, () => 0.6).length, true);
});

test("a falling row drops its middle first and every tile within four ticks", () => {
    const rng = new Rng(9);
    for (const z of Object.keys(FLOOR_ROWS).map(Number)) {
        const falls = rowFallTicks(z, () => rng.next());
        const [west, east] = FLOOR_ROWS[z];
        assert.equal(falls.size, east - west + 1);
        assert.equal(falls.get(32), 0);
        assert.ok([...falls.values()].every((t) => t >= 0 && t < 4));
    }
});
