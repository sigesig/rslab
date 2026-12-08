import { test } from "node:test";
import assert from "node:assert/strict";
import { Rng } from "../src/core/rng.js";
import { BAG_SIZE, Held, SupplyBag, SupplyBody, SupplyEffects, SupplyKind, SupplyStack, rollBundles } from "../src/toa/supplies.js";

type Slot = { bag: true } | { held: Held } | { other: string };
const adapter = {
    supply: (item: Slot | null) => (item && "held" in item ? item.held : null),
    isBag: (item: Slot | null) => !!item && "bag" in item,
    make: (held: Held): Slot => ({ held: { ...held } }),
    makeBag: (): Slot => ({ bag: true }),
};

function inventory(others: number): (Slot | null)[] {
    return Array.from({ length: 28 }, (_, i) => (i < others ? { other: `item${i}` } : null));
}

/** Every dose of every supply kind across the inventory and the bag. */
function doses(inv: (Slot | null)[], bag: SupplyBag<Slot>): Record<string, number> {
    const out: Record<string, number> = {};
    for (const item of inv) if (item && "held" in item) out[item.held.kind] = (out[item.held.kind] ?? 0) + item.held.doses;
    for (const held of bag.slots) if (held) out[held.kind] = (out[held.kind] ?? 0) + held.doses;
    return out;
}

const others = (inv: (Slot | null)[]) => inv.filter((i) => i && "other" in i).length;
const bags = (inv: (Slot | null)[]) => inv.filter((i) => i && "bag" in i).length;

function body(): SupplyBody & { cured: number } {
    const base = { hitpoint: 99, prayer: 99, attack: 99, strength: 99, defence: 99, range: 99, magic: 99 };
    const b = { base, current: { ...base }, energy: 5000, cured: 0, curePoison: (t: number) => (b.cured = t) };
    return b;
}

test("bundles: life, chaos and power, cut by the help invocations", () => {
    const [life, chaos, power] = rollBundles(new Rng(1), () => false);
    assert.deepEqual(life, [
        { kind: "nectar", count: 5 },
        { kind: "tears", count: 5 },
        { kind: "silk", count: 3 },
        { kind: "scarab", count: 3 },
        { kind: "ambrosia", count: 2 },
    ]);
    assert.ok(chaos.find((s) => s.kind === "nectar")!.count >= 1);
    assert.deepEqual(power, [
        { kind: "salts", count: 2 },
        { kind: "adrenaline", count: 1 },
    ]);
    const lean = rollBundles(new Rng(1), (k) => k === "no_help_needed")[0];
    assert.deepEqual(lean.map((s) => [s.kind, s.count]), [["nectar", 1], ["tears", 1], ["scarab", 1], ["ambrosia", 1]]);
    const diet = rollBundles(new Rng(1), (k) => k === "on_a_diet")[0];
    assert.equal(diet.find((s) => s.kind === "silk"), undefined);
    assert.equal(diet.find((s) => s.kind === "scarab")!.count, 5);
});

test("nectar overheals by 15% + 3 and drains combat stats by 5% + 5", () => {
    const b = body();
    const fx = new SupplyEffects();
    fx.use("nectar", b);
    assert.equal(b.current.hitpoint, 99 + 17);
    assert.equal(b.current.attack, 99 - 9);
    fx.use("nectar", b);
    assert.equal(b.current.hitpoint, 116, "no higher than base + boost");
    assert.equal(b.current.attack, 90 - 9);
});

test("ambrosia restores and boosts hitpoints and prayer, fills run energy and cures poison", () => {
    const b = body();
    b.current.hitpoint = 10;
    b.current.prayer = 0;
    new SupplyEffects().use("ambrosia", b);
    assert.equal(b.current.hitpoint, 99 + 26);
    assert.equal(b.current.prayer, 99 + 24);
    assert.equal(b.energy, 10000);
    assert.equal(b.cured, 1200);
});

test("tears restore drained stats and prayer, not above base", () => {
    const b = body();
    b.current.attack = 50;
    b.current.prayer = 90;
    b.current.strength = 110;
    new SupplyEffects().use("tears", b);
    assert.equal(b.current.attack, 50 + 27);
    assert.equal(b.current.prayer, 99);
    assert.equal(b.current.strength, 110);
});

test("silk dressing heals 5 every 5 ticks, 20 times, up to 5 over max", () => {
    const b = body();
    b.current.hitpoint = 1;
    const fx = new SupplyEffects();
    fx.use("silk", b);
    assert.equal(b.current.hitpoint, 6);
    const messages: string[] = [];
    for (let i = 0; i < 200; i++) messages.push(...fx.tick(b));
    assert.equal(b.current.hitpoint, 101, "100 healed in all");
    assert.deepEqual(messages, ["The effects of the silk dressing have worn off."]);
    const full = body();
    const fx2 = new SupplyEffects();
    fx2.use("silk", full);
    for (let i = 0; i < 20; i++) fx2.tick(full);
    assert.equal(full.current.hitpoint, 104);
});

test("blessed crystal scarab restores 8 prayer every 4 ticks, 9 times", () => {
    const b = body();
    b.current.prayer = 0;
    const fx = new SupplyEffects();
    fx.use("scarab", b);
    for (let i = 0; i < 100; i++) fx.tick(b);
    assert.equal(b.current.prayer, 72);
});

test("smelling salts boost every 15 seconds for 8 minutes, then stats fall back to base", () => {
    const b = body();
    const fx = new SupplyEffects();
    fx.use("salts", b);
    assert.equal(b.current.attack, 99 + 26);
    assert.equal(b.energy, 7500);
    b.current.attack = 100;
    for (let i = 0; i < 25; i++) fx.tick(b);
    assert.equal(b.current.attack, 125, "re-boosted at the next 25-tick pulse");
    const messages: string[] = [];
    for (let i = 0; i < 800; i++) messages.push(...fx.tick(b));
    assert.equal(b.current.attack, 99);
    assert.deepEqual(messages, ["The effects of the smelling salts will wear off in 10 seconds.", "The effects of the smelling salts have worn off."]);
});

test("liquid adrenaline halves special attack costs for 250 ticks", () => {
    const b = body();
    const fx = new SupplyEffects();
    fx.use("adrenaline", b);
    assert.equal(fx.specialCostDivisor, 2);
    for (let i = 0; i < 249; i++) fx.tick(b);
    assert.equal(fx.specialCostDivisor, 2);
    fx.tick(b);
    assert.equal(fx.specialCostDivisor, 1);
});

const LIFE: SupplyStack[] = [
    { kind: "nectar", count: 5 },
    { kind: "tears", count: 5 },
    { kind: "ambrosia", count: 2 },
];

test("bag: claiming needs a free slot for the bag, then room inside it", () => {
    const full = inventory(28);
    const bag = new SupplyBag(() => full, adapter);
    assert.equal(bag.claim(LIFE), "no-inventory-space");
    assert.equal(bag.count, 0);
    assert.equal(others(full), 28);

    const inv = inventory(27);
    const b2 = new SupplyBag(() => inv, adapter);
    assert.equal(b2.claim(LIFE), "ok");
    assert.equal(bags(inv), 1);
    assert.equal(b2.count, 12);
    assert.deepEqual(doses(inv, b2), { nectar: 20, tears: 20, ambrosia: 4 });
    const big: SupplyStack[] = [{ kind: "nectar", count: BAG_SIZE - 12 + 1 }];
    assert.equal(b2.claim(big), "no-bag-space");
    assert.equal(b2.count, 12, "a refused claim adds nothing");
});

test("bag: withdrawing into a full inventory takes nothing, except the last item which takes the bag's slot", () => {
    const inv = inventory(27);
    const bag = new SupplyBag(() => inv, adapter);
    bag.claim([{ kind: "nectar", count: 2 }]);
    assert.equal(bag.withdraw(0), "no-inventory-space");
    assert.equal(bag.count, 2);
    assert.equal(others(inv), 27);
    inv[0] = null;
    assert.equal(bag.withdraw(0), "ok");
    assert.equal(bag.withdraw(0), "ok", "a repeated click on an emptied slot is a no-op");
    assert.deepEqual(doses(inv, bag), { nectar: 8 });
    assert.equal(bag.withdraw(1), "empty");
    assert.equal(bags(inv), 0, "the bag disintegrates");
    assert.deepEqual(doses(inv, bag), { nectar: 8 });
    assert.equal(inv.filter(Boolean).length, 28);
});

test("bag: withdraw-all stops at a full inventory without losing anything", () => {
    const inv = inventory(20);
    const bag = new SupplyBag(() => inv, adapter);
    bag.claim(LIFE);
    const before = doses(inv, bag);
    assert.equal(bag.withdrawAll(), "no-inventory-space");
    assert.deepEqual(doses(inv, bag), before);
    assert.equal(inv.filter(Boolean).length, 28);
    assert.equal(bag.count, 12 - 7);
});

test("bag: resupply tops part-used supplies up from the smallest bag doses, conserving every dose", () => {
    const inv = inventory(10);
    const bag = new SupplyBag(() => inv, adapter);
    bag.claim([{ kind: "nectar", count: 2 }, { kind: "salts", count: 1 }]);
    inv[20] = { held: { kind: "nectar", doses: 1 } };
    inv[21] = { held: { kind: "nectar", doses: 2 } };
    inv[22] = { held: { kind: "tears", doses: 1 } };
    bag.slots[0] = { kind: "nectar", doses: 3 };
    const before = doses(inv, bag);
    assert.equal(bag.resupply(), "ok");
    assert.deepEqual(doses(inv, bag), before);
    assert.deepEqual(inv[20], { held: { kind: "nectar", doses: 4 } });
    assert.deepEqual(inv[21], { held: { kind: "nectar", doses: 4 } });
    assert.deepEqual(inv[22], { held: { kind: "tears", doses: 1 } }, "nothing to top tears up from");
    assert.deepEqual(bag.slots.filter(Boolean), [{ kind: "nectar", doses: 2 }, { kind: "salts", doses: 2 }]);
});

test("bag: resupply that empties the bag destroys it", () => {
    const inv = inventory(10);
    const bag = new SupplyBag(() => inv, adapter);
    bag.claim([{ kind: "ambrosia", count: 1 }]);
    inv[20] = { held: { kind: "ambrosia", doses: 1 } };
    bag.slots[0] = { kind: "ambrosia", doses: 1 };
    assert.equal(bag.resupply(), "empty");
    assert.equal(bags(inv), 0);
    assert.deepEqual(doses(inv, bag), { ambrosia: 2 });
});

test("bag: storing moves a supply back in, and only into a held bag with room", () => {
    const inv = inventory(10);
    const bag = new SupplyBag(() => inv, adapter);
    inv[15] = { held: { kind: "tears", doses: 3 } };
    assert.equal(bag.store(15), "ok");
    assert.deepEqual(inv[15], { held: { kind: "tears", doses: 3 } }, "no bag, nothing moves");
    bag.claim([{ kind: "nectar", count: BAG_SIZE }]);
    assert.equal(bag.store(15), "no-bag-space");
    assert.deepEqual(inv[15], { held: { kind: "tears", doses: 3 } });
    bag.drop(0);
    assert.equal(bag.store(15), "ok");
    assert.equal(inv[15], null);
    assert.deepEqual(bag.slots[0], { kind: "tears", doses: 3 });
    assert.equal(bag.store(15), "ok", "a second store of the emptied slot is a no-op");
    assert.equal(bag.count, BAG_SIZE);
});

const ALL: SupplyKind[] = ["nectar", "silk", "tears", "scarab", "adrenaline", "salts", "ambrosia"];
test("bag: random sequences of every move never create or lose a dose", () => {
    const rng = new Rng(42);
    for (let round = 0; round < 200; round++) {
        const inv = inventory(rng.nextInt(28));
        const bag = new SupplyBag(() => inv, adapter);
        let claimed = 0;
        for (let step = 0; step < 40; step++) {
            const before = doses(inv, bag);
            const otherBefore = others(inv);
            const op = rng.nextInt(6);
            let expectGain = 0;
            if (op === 0) {
                const kind = rng.pick(ALL);
                const count = 1 + rng.nextInt(6);
                const max = kind === "nectar" || kind === "tears" ? 4 : 2;
                if (bag.claim([{ kind, count }]) === "ok") {
                    expectGain = count * max;
                    claimed++;
                    const after = doses(inv, bag);
                    assert.equal((after[kind] ?? 0) - (before[kind] ?? 0), expectGain);
                    continue;
                }
            } else if (op === 1) bag.withdraw(rng.nextInt(BAG_SIZE));
            else if (op === 2) bag.withdrawAll();
            else if (op === 3) bag.resupply();
            else if (op === 4) bag.store(rng.nextInt(28));
            else {
                const free = inv.findIndex((i) => !i);
                if (free >= 0) inv[free] = { held: { kind: rng.pick(ALL), doses: 1 } };
                continue;
            }
            assert.deepEqual(doses(inv, bag), before, `round ${round} step ${step} op ${op}`);
            assert.equal(others(inv), otherBefore);
            assert.ok(bags(inv) <= 1);
            if (bag.count === 0) assert.equal(bags(inv), 0);
        }
        assert.ok(claimed >= 0);
    }
});
