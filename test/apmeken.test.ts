import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { chebyshev, tile, tileKey } from "../src/core/tile.js";
import { ApmekenPack, ApmekenPuzzle, BABOONS, ISSUE_WINDOW, MESSAGES, POTION_STACK, VENTS, WAVES, WEAK_TO } from "../src/toa/rooms/apmeken.js";
import { ToaScaling } from "../src/toa/scaling.js";

const HAMMER = "hammer";
const POTION = "potion";
const POTION_MAX = 2_147_483_647;

/** A 28-slot inventory holding plain hammers and one stack of potions. */
class FakePack implements ApmekenPack {
    slots: (string | null)[] = new Array(28).fill(null);
    potionCount = 0;
    warhammer = false;
    canRepair() {
        return this.warhammer || this.slots.includes(HAMMER);
    }
    addHammer() {
        const i = this.slots.indexOf(null);
        if (i < 0) return false;
        this.slots[i] = HAMMER;
        return true;
    }
    takeHammer() {
        const i = this.slots.indexOf(HAMMER);
        if (i < 0) return false;
        this.slots[i] = null;
        return true;
    }
    potions() {
        return this.potionCount;
    }
    addPotions(amount: number) {
        if (!this.slots.includes(POTION)) {
            const i = this.slots.indexOf(null);
            if (i < 0) return 0;
            this.slots[i] = POTION;
        }
        const fit = Math.min(amount, POTION_MAX - this.potionCount);
        this.potionCount += fit;
        return fit;
    }
    takePotion() {
        if (this.potionCount === 0) return false;
        this.potionCount--;
        if (this.potionCount === 0) this.slots[this.slots.indexOf(POTION)] = null;
        return true;
    }
    clearPotions() {
        const n = this.potionCount;
        this.potionCount = 0;
        const i = this.slots.indexOf(POTION);
        if (i >= 0) this.slots[i] = null;
        return n;
    }
    count(item: string) {
        return this.slots.filter((s) => s === item).length;
    }
}

const START = tile(32, 32);

function setup(opts: { seed?: number; team?: number; raid?: number } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 3));
    const player = new SimPlayer("p", START);
    const pack = new FakePack();
    const puzzle = new ApmekenPuzzle(fx, new ToaScaling(opts.raid ?? 0, 0), player, () => true, pack, opts.team ?? 1);
    const events: FxEvent[] = [];
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            puzzle.tick();
            events.push(...fx.drain());
        }
    };
    const messages = () => events.flatMap((e) => (e.kind === "message" ? [e.text] : []));
    const hits = () => events.flatMap((e) => (e.kind === "hit" ? [e.damage] : []));
    puzzle.start();
    return { fx, player, pack, puzzle, run, events, messages, hits };
}

const killAll = (puzzle: ApmekenPuzzle) => puzzle.live.forEach((b) => (b.npc.hp = 0));

test("brawlers, throwers and mages take max hits from the style that beats theirs; specialists from ranged", () => {
    assert.equal(WEAK_TO.brawler, "magic");
    assert.equal(WEAK_TO.thrower, "melee");
    assert.equal(WEAK_TO.mage, "ranged");
    assert.equal(WEAK_TO.shaman, "ranged");
    assert.equal(WEAK_TO.cursed, "ranged");
    assert.equal(WEAK_TO.thrall, null);
});

test("first wave 16 ticks in, the next only once two or fewer are left", () => {
    const { puzzle, run } = setup();
    run(15);
    assert.equal(puzzle.wave, 0);
    run(1);
    assert.equal(puzzle.wave, 1);
    assert.equal(puzzle.live.length, 3);
    run(10);
    assert.equal(puzzle.wave, 1, "three alive holds the next wave");
    puzzle.live[0].npc.hp = 0;
    run(2);
    assert.equal(puzzle.wave, 2);
});

test("all eight waves, then the room is complete once nothing is left", () => {
    const { puzzle, run, messages, pack } = setup();
    puzzle.takeHammer();
    puzzle.takePotions();
    run(16);
    for (let w = 1; w < WAVES.length; w++) {
        killAll(puzzle);
        run(2);
        assert.equal(puzzle.wave, w + 1);
    }
    assert.equal(puzzle.complete, false);
    killAll(puzzle);
    run(4);
    assert.equal(puzzle.complete, true);
    assert.ok(messages().includes("Challenge complete: Path of Apmeken"));
    assert.equal(pack.count(HAMMER), 0, "crate hammer taken back");
    assert.equal(pack.potions(), 0, "potions cleared");
});

test("groups get one extra baboon a wave", () => {
    const { puzzle, run } = setup({ team: 2 });
    run(16);
    assert.equal(puzzle.live.length, 4);
});

test("a shaman summons thralls up to its cap and its hits drain prayer", () => {
    const { puzzle, run, player } = setup();
    run(16);
    const shaman = puzzle.live.find((b) => b.type.kind === "shaman")!;
    let summoned = 0;
    for (let i = 0; i < 10; i++) {
        if (puzzle.shamanSummons(shaman)) summoned++;
        run(1);
    }
    assert.equal(summoned, shaman.thrallCap);
    assert.ok(shaman.thrallCap >= 4 && shaman.thrallCap <= 5);
    const thralls = puzzle.live.filter((b) => b.type.kind === "thrall");
    assert.equal(thralls.length, shaman.thrallCap);
    for (const t of thralls) assert.ok(chebyshev(t.npc.tile, shaman.npc.tile) <= 3);
    thralls[0].npc.hp = 0;
    run(1);
    assert.equal(shaman.thralls, shaman.thrallCap - 1, "a dead thrall frees a summon");
    const prayer = player.stats.prayer;
    puzzle.drainOnHit(shaman, 6);
    puzzle.drainOnHit(thralls[1], 4);
    assert.equal(player.stats.prayer, prayer - 6 - 2);
});

test("thralls don't count toward the wave threshold", () => {
    const { puzzle, run } = setup();
    run(16);
    const shaman = puzzle.live.find((b) => b.type.kind === "shaman")!;
    for (let i = 0; i < 4; i++) {
        puzzle.shamanSummons(shaman);
        run(1);
    }
    puzzle.live.filter((b) => b.type.kind === "brawler")[0].npc.hp = 0;
    run(2);
    assert.equal(puzzle.wave, 2);
});

test("a volatile baboon next to the player blows up four ticks later, killing baboons beside it", () => {
    const { puzzle, run, player, hits, events } = setup();
    run(16);
    killAll(puzzle);
    run(2);
    const volatile = puzzle.live.find((b) => b.type.kind === "volatile")!;
    const buddy = puzzle.live.find((b) => b !== volatile)!;
    buddy.npc.tile = tile(volatile.npc.tile.x + 1, volatile.npc.tile.z);
    player.tile = tile(volatile.npc.tile.x - 1, volatile.npc.tile.z);
    run(2);
    run(2);
    assert.ok(events.some((e) => e.kind === "npc-anim" && e.seq === "seq.npc_mandrill_explode"));
    assert.equal(volatile.npc.alive, true);
    run(2);
    assert.equal(volatile.npc.alive, false);
    assert.equal(buddy.npc.alive, false);
    const dmg = hits();
    assert.equal(dmg.length, 1);
    assert.ok(dmg[0] >= 14 && dmg[0] <= 16, `full-health explosion ${dmg[0]}`);
});

test("a cursed baboon trails venom pools that hurt and fade after 30 ticks", () => {
    const { puzzle, run, player, messages, events } = setup();
    run(16);
    killAll(puzzle);
    run(2);
    killAll(puzzle);
    run(2);
    const cursed = puzzle.live.find((b) => b.type.kind === "cursed")!;
    assert.ok(cursed);
    player.tile = tile(22, 44);
    run(12);
    assert.ok(puzzle.pools.size > 0);
    for (const key of puzzle.pools.keys()) assert.ok(!VENTS.map(tileKey).includes(key));
    const [key] = puzzle.pools.keys();
    const [x, z] = key.split(",").map(Number);
    player.tile = tile(x, z);
    run(1);
    assert.ok(messages().includes(MESSAGES.venom));
    const first = events.find((e) => e.kind === "loc-add")!;
    run(30);
    assert.ok(events.some((e) => e.kind === "loc-del" && first.kind === "loc-add" && e.loc === first.loc));
});

test("Apmeken's Sight raises an issue 30 ticks in; missing it hurts, fixing it doesn't", () => {
    const { puzzle, run, messages, hits, pack } = setup();
    run(2);
    assert.equal(puzzle.sight, true);
    run(28);
    assert.ok(puzzle.issue);
    run(ISSUE_WINDOW);
    assert.equal(puzzle.issue, null);
    assert.equal(hits().filter((d) => d >= 22).length, 1, "missed issue: 22 damage");

    pack.addHammer();
    pack.addPotions(10);
    puzzle.raise("roof");
    assert.ok(puzzle.repair(2));
    puzzle.raise("vents");
    const before = hits().length;
    puzzle.issue = null;
    puzzle.raise("vents");
    puzzle["player"].tile = VENTS[1];
    assert.ok(puzzle.pour());
    run(ISSUE_WINDOW);
    assert.ok(messages().includes(MESSAGES.ventSuccess));
    assert.equal(hits().length, before);
});

test("repairing without an issue or pouring on a quiet vent backfires", () => {
    const { puzzle, pack, player } = setup();
    assert.equal(puzzle.repair(0), false);
    pack.warhammer = true;
    assert.ok(puzzle.repair(0), "a dragon warhammer repairs too");
    pack.addPotions(3);
    player.tile = VENTS[0];
    assert.ok(puzzle.pour());
    player.tile = tile(30, 30);
    assert.ok(puzzle.pour());
    assert.equal(pack.potions(), 1);
    const fxEvents = puzzle["fx"].drain();
    const texts = fxEvents.flatMap((e) => (e.kind === "message" ? [e.text] : []));
    assert.ok(texts.includes(MESSAGES.needHammer));
    assert.ok(texts.includes(MESSAGES.roofWrong));
    assert.ok(texts.includes(MESSAGES.ventWrong));
    assert.ok(texts.includes(MESSAGES.nothingHappens));
});

test("crates never dupe or lose items", () => {
    const { puzzle, pack, run } = setup();
    for (let i = 0; i < 27; i++) pack.slots[i] = "junk";
    puzzle.takeHammer();
    assert.equal(pack.count(HAMMER), 1);
    puzzle.takeHammer();
    assert.equal(pack.count(HAMMER), 1, "full inventory: no hammer");
    assert.equal(puzzle.crateHammers, 1);
    puzzle.takePotions();
    assert.equal(pack.potions(), 0, "full inventory: no potions");
    pack.slots[0] = null;
    puzzle.takePotions();
    puzzle.takePotions();
    assert.equal(pack.potions(), 2 * POTION_STACK);
    assert.equal(pack.count(POTION), 1, "potions stack in one slot");
    pack.potionCount = POTION_MAX - 5;
    puzzle.takePotions();
    assert.equal(pack.potions(), POTION_MAX, "stack caps at Int.MAX");

    // A player's own hammer stays when the room takes the crate one back.
    pack.slots[1] = null;
    pack.addHammer();
    assert.equal(pack.count(HAMMER), 2);
    run(16);
    for (let w = 0; w < WAVES.length + 1; w++) {
        killAll(puzzle);
        run(2);
    }
    run(4);
    assert.equal(puzzle.complete, true);
    assert.equal(pack.count(HAMMER), 1);
    assert.equal(pack.potions(), 0);
    assert.equal(pack.count("junk"), 25);
});

test("cache hitpoints for the baboons", () => {
    assert.equal(BABOONS.shaman.hitpoints, 40);
    assert.equal(BABOONS.volatile.hitpoints, 8);
});
