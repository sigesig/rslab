import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, tile } from "../src/core/tile.js";
import { CONTAINER_FULL, CROC_ATTACK_RATE, CrondisPack, CrondisPuzzle, FINAL_STAGE, MESSAGES, PALM, PALM_SIZE } from "../src/toa/rooms/crondis.js";
import { ToaScaling } from "../src/toa/scaling.js";

const CONTAINER = "container";

/** A 28-slot inventory; the container's water rides on the item like the server's obj vars. */
class FakePack implements CrondisPack {
    slots: ({ name: string; water: number } | null)[] = new Array(28).fill(null);
    hasContainer() {
        return this.slots.some((s) => s?.name === CONTAINER);
    }
    addContainer() {
        const i = this.slots.indexOf(null);
        if (i < 0) return false;
        this.slots[i] = { name: CONTAINER, water: 0 };
        return true;
    }
    water() {
        return this.slots.find((s) => s?.name === CONTAINER)?.water ?? 0;
    }
    setWater(amount: number) {
        const item = this.slots.find((s) => s?.name === CONTAINER);
        if (item) item.water = amount;
    }
    removeContainers() {
        let n = 0;
        this.slots.forEach((s, i) => {
            if (s?.name !== CONTAINER) return;
            this.slots[i] = null;
            n++;
        });
        return n;
    }
    count(name: string) {
        return this.slots.filter((s) => s?.name === name).length;
    }
}

function setup(opts: { seed?: number; team?: number; at?: Tile; protects?: boolean } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 5));
    const player = new SimPlayer("p", opts.at ?? tile(40, 32));
    if (opts.protects) player.overhead = "melee";
    const pack = new FakePack();
    const bites: number[] = [];
    let agility = 0;
    let drinks = 0;
    const hooks = {
        bite: (_: unknown, damage: number) => {
            bites.push(damage);
            return true;
        },
        agility: (n: number) => (agility += n),
        drink: () => drinks++,
    };
    const puzzle = new CrondisPuzzle(fx, new ToaScaling(0, 0), player, () => true, pack, hooks, opts.team ?? 1);
    const events: FxEvent[] = [];
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            puzzle.tick();
            events.push(...fx.drain());
        }
    };
    const messages = () => {
        events.push(...fx.drain());
        return events.flatMap((e) => (e.kind === "message" ? [e.text] : []));
    };
    const hits = () => events.flatMap((e) => (e.kind === "hit" ? [e.damage] : []));
    return { fx, player, pack, puzzle, run, events, messages, hits, bites, agility: () => agility, drinks: () => drinks };
}

/** Takes a container and fills it at waterfall [i]. */
function fetch(puzzle: CrondisPuzzle, i = 0) {
    puzzle.takeContainer();
    assert.ok(puzzle.fill(i));
}

test("the palm needs 175 water solo and 125 more per extra raider", () => {
    assert.equal(setup().puzzle.goal, 175);
    assert.equal(setup({ team: 3 }).puzzle.goal, 425);
});

test("two full trips grow the palm through its stages and finish the room", () => {
    const { puzzle, pack, messages } = setup();
    puzzle.start();
    fetch(puzzle, 0);
    assert.ok(puzzle.waterPalm());
    assert.equal(puzzle.water, 100);
    assert.equal(pack.water(), 0, "container emptied onto the palm");
    assert.equal(puzzle.palmStage, 2);
    assert.ok(messages().includes(MESSAGES.waterLots));
    assert.ok(puzzle.fill(1));
    puzzle.waterPalm();
    assert.equal(puzzle.water, 175);
    assert.equal(puzzle.palmStage, FINAL_STAGE);
    assert.equal(puzzle.complete, true);
    assert.equal(pack.count(CONTAINER), 0, "containers taken when the room is done");
    assert.ok(messages().includes(MESSAGES.complete));
});

test("water poured is never more than the palm needs, and the container ends empty", () => {
    const { puzzle, pack } = setup({ team: 2 });
    puzzle.start();
    for (let i = 0; i < 3; i++) {
        if (!pack.hasContainer()) puzzle.takeContainer();
        assert.ok(puzzle.fill(i));
        puzzle.waterPalm();
        assert.equal(pack.water(), 0);
    }
    assert.equal(puzzle.water, 300);
    assert.equal(puzzle.complete, true);
});

test("one container at most; a full inventory takes none", () => {
    const { puzzle, pack, messages } = setup();
    puzzle.start();
    puzzle.takeContainer();
    puzzle.takeContainer();
    assert.equal(pack.count(CONTAINER), 1);
    assert.ok(messages().includes(MESSAGES.alreadyHave));

    const full = setup();
    full.pack.slots.fill({ name: "shark", water: 0 });
    full.puzzle.takeContainer();
    assert.equal(full.pack.count(CONTAINER), 0);
    assert.equal(full.pack.count("shark"), 28, "nothing dropped to make room");
    assert.ok(full.messages().includes(MESSAGES.noSpace));
});

test("no container to take once the room is done, and pouring without water changes nothing", () => {
    const { puzzle, pack, messages } = setup();
    puzzle.start();
    puzzle.takeContainer();
    assert.equal(puzzle.waterPalm(), false);
    assert.ok(messages().includes(MESSAGES.nothingToWater));
    assert.equal(puzzle.water, 0);
    puzzle.fill(0);
    puzzle.waterPalm();
    puzzle.fill(1);
    puzzle.waterPalm();
    assert.equal(puzzle.complete, true);
    puzzle.takeContainer();
    assert.equal(pack.count(CONTAINER), 0);
    assert.ok(messages().includes(MESSAGES.noNeed));
});

test("a waterfall runs dry for 128 ticks after filling (less in groups); others still flow", () => {
    const { puzzle, run, messages, drinks } = setup();
    puzzle.takeContainer();
    assert.equal(puzzle.fill(0), true);
    assert.equal(drinks(), 1);
    assert.equal(puzzle.fill(0), false, "already full, and dry anyway");
    puzzle.emptyContainer();
    assert.equal(puzzle.fill(0), false);
    assert.ok(messages().includes(MESSAGES.dry));
    assert.equal(puzzle.fill(2), true);
    puzzle.emptyContainer();
    run(127);
    assert.equal(puzzle.waterfallDry(0), true);
    run(1);
    assert.equal(puzzle.waterfallDry(0), false);
    assert.equal(puzzle.fill(0), true);

    const trio = setup({ team: 3 });
    trio.puzzle.takeContainer();
    trio.puzzle.fill(0);
    trio.run(92);
    assert.equal(trio.puzzle.waterfallDry(0), false, "128 - 2 x 18 ticks");
});

test("a full container is 'full', and filling needs a container", () => {
    const { puzzle, messages } = setup();
    assert.equal(puzzle.fill(0), false);
    assert.ok(messages().includes(MESSAGES.nothingToFill));
    puzzle.takeContainer();
    puzzle.fill(0);
    assert.equal(puzzle.fill(1), false);
    assert.ok(messages().includes(MESSAGES.full));
});

test("spears fire on their own clock and stay out for phases 4 to 6", () => {
    // South-west row, west wall, first slot: spear (23,10) reaching x 23..25, first fire at clock 4.
    const { puzzle, run } = setup();
    puzzle.start();
    assert.deepEqual(CrondisPuzzle.spearTile(2, false, 0), tile(23, 10));
    assert.deepEqual(CrondisPuzzle.mouthTile(2, true, 0), tile(28, 11));
    const danger: number[] = [];
    for (let clock = 0; clock < 30; clock++) {
        run(1);
        if (puzzle.activeSpears().some((t) => t.x === 23 && t.z === 10)) danger.push(clock);
        if (clock === 6) assert.equal(puzzle.spearPose(2, false, 0), "idle");
        if (clock === 7) assert.equal(puzzle.spearPose(2, false, 0), "active");
        if (clock === 4) assert.equal(puzzle.mouthPose(2, false, 0), "active");
    }
    assert.deepEqual(danger, [8, 9, 10, 18, 19, 20, 28, 29]);
});

test("a hazard hit spills water and drains defence, prayer and agility", () => {
    const { puzzle, pack, run, player, agility } = setup({ at: tile(24, 10) });
    fetch(puzzle, 0);
    puzzle.start();
    run(10);
    const hazards = (99 - player.stats.defence) / 6;
    assert.ok(hazards >= 1);
    assert.equal(player.stats.prayer, 99 - 2 * hazards);
    assert.equal(agility(), 3 * hazards);
    assert.ok(pack.water() < CONTAINER_FULL && pack.water() >= 1, `spilt, got ${pack.water()}`);
    if (hazards === 1) assert.ok([50, 84].includes(pack.water()), `half or a small 16% spill, got ${pack.water()}`);
});

test("acid trails burn near tiles first and the far end last", () => {
    const { puzzle, run } = setup({ at: tile(40, 32) });
    puzzle.start();
    run(3);
    assert.equal(puzzle.acidTiles().length, 0, "orbs first, trails two ticks later");
    run(1);
    const near = puzzle.acidTiles();
    assert.ok(near.length > 0);
    for (const t of near) assert.ok((t.z >= 10 && t.z <= 12) || (t.z >= 52 && t.z <= 54), `near tile ${t.z}`);
    run(3);
    const far = puzzle.acidTiles();
    assert.ok(far.some((t) => t.z === 19 || t.z === 45), "the tenth tile burns last");
});

test("standing in the acid column takes a hit", () => {
    let hit = false;
    for (let seed = 1; seed < 20 && !hit; seed++) {
        const { puzzle, run, player } = setup({ seed, at: tile(23, 11) });
        puzzle.start();
        run(12);
        hit = player.stats.defence < 99;
    }
    assert.ok(hit);
});

test("crocodiles come every 46-50 ticks, one at a time solo, and crawl to a watered palm", () => {
    const { puzzle, run } = setup();
    puzzle.start();
    run(45);
    assert.equal(puzzle.crocodiles.length, 0);
    run(5);
    assert.equal(puzzle.crocodiles.length, 1);
    const croc = puzzle.crocodiles[0];
    const spawn = croc.npc.tile;
    run(10);
    assert.deepEqual(croc.npc.tile, spawn, "an unwatered palm draws nothing");
    puzzle.takeContainer();
    puzzle.fill(0);
    puzzle.waterPalm();
    const water = puzzle.water;
    run(4);
    const moved = Math.max(Math.abs(croc.npc.tile.x - spawn.x), Math.abs(croc.npc.tile.z - spawn.z));
    assert.ok(moved >= 1 && moved <= 2, `crawls a tile every other tick, moved ${moved}`);
    run(40);
    assert.ok(CrondisPuzzle.besides(croc.npc.tile, PALM, PALM_SIZE));
    assert.ok(puzzle.water < water, "bites drain the palm");
    const after = puzzle.water;
    run(CROC_ATTACK_RATE);
    assert.ok(after - puzzle.water >= 2 && after - puzzle.water <= 5);
});

test("a raider carrying water near a crocodile gets bitten; bites grow with recent hazard hits", () => {
    const { puzzle, pack, run, bites } = setup({ at: tile(40, 28) });
    puzzle.start();
    fetch(puzzle, 0);
    puzzle.spawnWave();
    const croc = puzzle.crocodiles[0];
    croc.npc.tile = tile(42, 26);
    run(20);
    assert.ok(bites.length >= 1);
    assert.equal(bites[0], 18);
    assert.ok(pack.water() <= 50, "a bite halves the water");
    assert.equal(puzzle.biteDamage(), 18);
});

test("bite damage: +3 per hazard hit in the last 30 s, capped at 36, a third through prayer", () => {
    const { puzzle, run } = setup({ at: tile(24, 10) });
    puzzle.start();
    run(40);
    const hazards = Math.round((99 - (puzzle as unknown as { player: SimPlayer }).player.stats.defence) / 6);
    assert.equal(puzzle.biteDamage(), Math.min(36, 18 + 3 * hazards));
    const prayed = setup({ protects: true });
    assert.equal(prayed.puzzle.biteDamage(), 6);
});

test("a landed bite through Protect from Melee drains 12 prayer; low water loses 10", () => {
    const { puzzle, pack, run, player } = setup({ at: tile(40, 28), protects: true });
    puzzle.start();
    puzzle.takeContainer();
    pack.setWater(12);
    puzzle.spawnWave();
    puzzle.crocodiles[0].npc.tile = tile(41, 26);
    run(10);
    assert.equal(player.stats.prayer, 87);
    assert.equal(pack.water(), 2);
});

test("crocodiles ignore a raider with an empty container, even one who hit them", () => {
    const { puzzle, run, bites } = setup({ at: tile(40, 28) });
    puzzle.start();
    puzzle.takeContainer();
    puzzle.spawnWave();
    const croc = puzzle.crocodiles[0];
    croc.npc.tile = tile(41, 26);
    puzzle.provoke(croc.npc);
    run(15);
    assert.equal(bites.length, 0);
    const bare = setup({ at: tile(40, 28) });
    bare.puzzle.start();
    bare.puzzle.spawnWave();
    bare.puzzle.crocodiles[0].npc.tile = tile(41, 26);
    bare.puzzle.provoke(bare.puzzle.crocodiles[0].npc);
    bare.run(15);
    assert.ok(bare.bites.length >= 1, "no container: it fights back");
});

test("at most eight crocodiles at once", () => {
    const { puzzle } = setup({ team: 8 });
    puzzle.start();
    for (let i = 0; i < 5; i++) puzzle.spawnWave();
    assert.equal(puzzle.crocodiles.length, 8);
});
