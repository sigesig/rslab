import { test } from "node:test";
import assert from "node:assert/strict";
import { Rng } from "../src/core/rng.js";
import {
    BOSS_INDEX,
    DEMI,
    GRID,
    MAX_NODES,
    MAX_WEAK,
    STRONG,
    WEAK,
    ROOM_TILES,
    RESOURCE_SIZE,
    edgeOf,
    generateContents,
    generateLayout,
    index,
    mazeTile,
    rotate,
    slotsOf,
    turnLoc,
    turnWalls,
} from "../src/bosses/hunllef/maze.js";
import { TEMPLATE_KINDS, templateRoom } from "../src/bosses/hunllef/rooms.js";
import { COLLISION } from "../src/generated/collision.js";
import { MAZE_LOCS } from "../src/generated/gauntlet.js";
import {
    Bag,
    COMPONENT_SHARDS,
    CRUSH_COUNT,
    ITEMS,
    MAX_STACK,
    PrepItem,
    PrepLoot,
    SlotBag,
    addGrym,
    canMake,
    cook,
    crushShards,
    fillVials,
    grindComponent,
    mixEgniol,
    recipes,
    sing,
    timerWarning,
} from "../src/bosses/hunllef/prep.js";

const STARTS = [index(3, 2), index(2, 3), index(4, 3), index(3, 4)];

test("the start room always neighbours the boss room, all four sides occur", () => {
    const rng = new Rng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) {
        const layout = generateLayout(rng);
        assert.equal(layout.rooms[BOSS_INDEX].kind, "boss");
        assert.ok(STARTS.includes(layout.startIndex));
        assert.equal(layout.rooms[layout.startIndex].kind, "start");
        assert.equal(layout.rooms.filter((r) => r.kind === "start").length, 1);
        seen.add(layout.startIndex);
    }
    assert.deepEqual([...seen].sort(), [...STARTS].sort());
});

test("room kinds follow the grid and edges face outwards", () => {
    const layout = generateLayout(new Rng(2));
    assert.equal(layout.rooms.length, GRID * GRID);
    assert.equal(layout.rooms.filter((r) => r.kind === "corner").length, 4);
    assert.equal(layout.rooms.filter((r) => r.kind === "edge").length, 20);
    assert.equal(layout.rooms.filter((r) => r.kind === "middle").length, 23);
    const at = (x: number, z: number) => layout.rooms[index(x, z)].rotation;
    assert.deepEqual([at(6, 6), at(0, 6), at(0, 0), at(6, 0), at(0, 3), at(6, 3), at(3, 0), at(3, 6)], [0, 3, 2, 1, 3, 1, 2, 0]);
    assert.ok(layout.rooms.every((r) => r.variant >= 0 && r.variant < 4));
});

test("the boss and start rooms turn so the barrier faces the start room", () => {
    const cases: [number, number][] = [
        [index(3, 4), 0],
        [index(4, 3), 1],
        [index(3, 2), 2],
        [index(2, 3), 3],
    ];
    for (const [start, rotation] of cases) {
        const layout = generateLayout(new Rng(0), start);
        assert.equal(layout.rooms[BOSS_INDEX].rotation, rotation);
        assert.equal(layout.rooms[start].rotation, rotation);
    }
});

test("rotations turn template tiles clockwise, footprints keep their south-west corner", () => {
    assert.deepEqual(rotate(1, 0, 15), { x: 15, z: 15 });
    assert.deepEqual(rotate(1, 15, 15), { x: 15, z: 0 });
    assert.deepEqual(rotate(2, 0, 0), { x: 15, z: 15 });
    assert.deepEqual(rotate(3, 15, 0), { x: 15, z: 15 });
    for (let r = 0; r < 4; r++) assert.deepEqual(rotate(r, ...([rotate(4 - r, 3, 9)].map((t) => [t.x, t.z])[0] as [number, number])), { x: 3, z: 9 });
    const room = { x: 2, z: 5, kind: "middle" as const, variant: 0, rotation: 1, index: index(2, 5) };
    assert.deepEqual(mazeTile(room, 0, 0, 2), { x: 32, z: 80 + 14 });
    assert.deepEqual(mazeTile(room, 14, 14, 2), { x: 32 + 14, z: 80 });
});

test("the nearest edge decides which neighbour a node lights", () => {
    assert.equal(edgeOf(16 + 0, 9), "west");
    assert.equal(edgeOf(16 + 14, 6), "east");
    assert.equal(edgeOf(6, 16 + 1), "south");
    assert.equal(edgeOf(9, 16 + 14), "north");
});

test("only resource rooms get contents; the rooms straight out from the boss hold one demi-boss", () => {
    for (let seed = 0; seed < 100; seed++) {
        const rng = new Rng(seed);
        const layout = generateLayout(rng);
        const contents = generateContents(layout, false, rng);
        assert.equal(contents.size, 47);
        assert.ok(!contents.has(layout.startIndex) && !contents.has(BOSS_INDEX));
        for (const [x, z] of [
            [3, 0],
            [6, 3],
            [3, 6],
            [0, 3],
        ]) {
            const room = contents.get(index(x, z))!;
            assert.equal(room.monsters.length, 1);
            assert.ok(DEMI.includes(room.monsters[0].kind));
            assert.equal(room.resources.length, 0);
        }
    }
});

test("normal runs guarantee three ore, bark and linum nodes in the inner ring; Corrupted three fishing spots", () => {
    for (let seed = 0; seed < 100; seed++) {
        for (const corrupted of [false, true]) {
            const rng = new Rng(seed);
            const layout = generateLayout(rng);
            const contents = generateContents(layout, corrupted, rng);
            const inner = layout.rooms.filter((r) => r.x >= 2 && r.x <= 4 && r.z >= 2 && r.z <= 4 && contents.has(r.index));
            const has = (kind: string) => inner.some((r) => contents.get(r.index)!.resources.filter((n) => n.kind === kind).length >= 3);
            if (corrupted) assert.ok(has("fishing"), `seed ${seed} has no fishing room`);
            else for (const kind of ["deposit", "linum", "phren"]) assert.ok(has(kind), `seed ${seed} has no ${kind} room`);
        }
    }
});

test("spawns sit on their template's slots, never on or beside each other", () => {
    for (let seed = 0; seed < 50; seed++) {
        const rng = new Rng(seed);
        const layout = generateLayout(rng);
        for (const [i, room] of generateContents(layout, seed % 2 === 0, rng)) {
            const slots = slotsOf(layout.rooms[i]);
            const tiles = [...room.resources.map((r) => r.tile), ...room.monsters.filter((m) => !DEMI.includes(m.kind)).map((m) => m.tile)];
            for (const r of room.resources) assert.ok(slots.of(r.kind).some((t) => t.x === r.tile.x && t.z === r.tile.z));
            for (let a = 0; a < tiles.length; a++)
                for (let b = a + 1; b < tiles.length; b++)
                    assert.ok(Math.max(Math.abs(tiles[a].x - tiles[b].x), Math.abs(tiles[a].z - tiles[b].z)) > 1);
            for (const r of room.resources) assert.ok(r.tile.x + RESOURCE_SIZE[r.kind] <= ROOM_TILES + 1);
        }
    }
});

interface Stack {
    item: PrepItem;
    n: number;
}

function bag(...held: [PrepItem, number][]): { bag: SlotBag<Stack>; slots: (Stack | null)[] } {
    const slots: (Stack | null)[] = new Array(28).fill(null);
    const b = new SlotBag<Stack>(
        slots,
        (s) => s.item,
        (s) => s.n,
        (s, n) => (s.n = n),
        (item, n) => ({ item, n }),
    );
    for (const [item, n] of held) assert.ok(b.add(item, n));
    return { bag: b, slots };
}

const totals = (b: Bag) => Object.fromEntries(ITEMS.map((item) => [item, b.count(item)]).filter(([, n]) => n));

test("stackables share a slot, other items take one each, and adds never half-happen", () => {
    const { bag: b, slots } = bag(["crystal_shard", 30], ["crystal_shard", 20], ["raw_food", 3]);
    assert.equal(b.count("crystal_shard"), 50);
    assert.equal(slots.filter(Boolean).length, 4);
    assert.equal(b.add("raw_food", 25), false);
    assert.equal(b.count("raw_food"), 3);
    assert.ok(b.add("raw_food", 24));
    assert.equal(b.free(), 0);
    assert.ok(b.add("crystal_shard", 5), "a held stack grows with no free slot");
    assert.equal(b.add("ore", 1), false, "a new stack needs a free slot");
    assert.equal(b.add("crystal_shard", MAX_STACK), false, "no stack overflows the int");
    assert.equal(b.count("crystal_shard"), 55);
    assert.equal(b.take("raw_food", 28), false);
    assert.equal(b.count("raw_food"), 27);
    assert.ok(b.take("crystal_shard", 55));
    assert.equal(slots.filter(Boolean).length, 27);
});

test("the bowl offers the next tier up and singing trades exactly the materials for the product", () => {
    const { bag: b } = bag(["crystal_shard", 300], ["ore", 3], ["bark", 3], ["fibre", 3], ["generic_component", 2], ["food", 1]);
    const menu = () => recipes((item) => b.count(item) > 0);
    const helm = () => menu().find((r) => r.product.startsWith("helmet"))!;
    assert.equal(helm().product, "helmet_t1");
    assert.equal(sing(b, helm()), null);
    assert.equal(helm().product, "helmet_t2");
    assert.deepEqual(totals(b), { crystal_shard: 250, ore: 2, bark: 2, fibre: 2, generic_component: 2, food: 1, helmet_t1: 1 });
    assert.equal(sing(b, helm()), null);
    assert.deepEqual(totals(b), { crystal_shard: 200, ore: 1, bark: 1, fibre: 1, generic_component: 2, food: 1, helmet_t2: 1 });
    const body = menu().find((r) => r.product.startsWith("chestplate"))!;
    assert.equal(sing(b, body), null);
    const body2 = menu().find((r) => r.product.startsWith("chestplate"))!;
    assert.equal(body2.product, "chestplate_t2");
    assert.equal(canMake(b, body2), false);
    assert.equal(sing(b, body2), "You don't have the materials to make that.");
    assert.deepEqual(totals(b), { crystal_shard: 150, generic_component: 2, food: 1, helmet_t2: 1, chestplate_t1: 1 });
    const staff = () => menu().find((r) => r.product.startsWith("magic"))!;
    assert.equal(sing(b, staff()), null);
    assert.equal(sing(b, staff()), null);
    assert.equal(staff().product, "magic_t3");
    assert.equal(sing(b, staff()), "You don't have the materials to make that.");
    assert.deepEqual(totals(b), { crystal_shard: 100, generic_component: 1, food: 1, helmet_t2: 1, chestplate_t1: 1, magic_t2: 1 });
});

test("a full pack puts the materials back when the product can't fit", () => {
    const { bag: b } = bag(["crystal_shard", 40], ["food", 1], ...Array.from({ length: 26 }, (): [PrepItem, number] => ["raw_food", 1]));
    assert.equal(b.free(), 0);
    const vial = recipes(() => false).find((r) => r.product === "vial_empty")!;
    assert.equal(sing(b, vial), "You don't have enough inventory space.");
    assert.deepEqual(totals(b), { crystal_shard: 40, food: 1, raw_food: 26 });
    const combo = recipes(() => false).find((r) => r.product === "combo_food")!;
    assert.equal(sing(b, combo), null, "the paddlefish's own slot takes the crystal paddlefish");
    assert.deepEqual(totals(b), { crystal_shard: 30, combo_food: 1, raw_food: 26 });
});

test("pestle, vials and potions: shards to dust, components to shards, grym and dust to egniol", () => {
    const { bag: b } = bag(["crystal_shard", 25], ["vial_empty", 2], ["herb", 1], ["magic_component", 1]);
    assert.equal(crushShards(b), null);
    assert.equal(crushShards(b), null);
    assert.match(crushShards(b)!, /at least 10/);
    assert.equal(b.count("crystal_shard"), 5);
    assert.equal(b.count("crystal_shard_crushed"), 2 * CRUSH_COUNT);
    assert.equal(grindComponent(b, "magic_component"), null);
    assert.equal(b.count("crystal_shard"), 5 + COMPONENT_SHARDS);
    assert.equal(fillVials(b, true), 2);
    assert.equal(addGrym(b), null);
    assert.equal(mixEgniol(b), null);
    assert.deepEqual(totals(b), { crystal_shard: 85, crystal_shard_crushed: 10, vial_water: 1, potion_3: 1 });
    assert.equal(mixEgniol(b), null, "no unfinished potion: nothing happens");
    assert.equal(b.count("crystal_shard_crushed"), 10);
    const { bag: fish } = bag(["raw_food", 2]);
    assert.ok(cook(fish) && cook(fish) && !cook(fish));
    assert.deepEqual(totals(fish), { food: 2 });
});

test("kills: shards every time, a frame from the first weak kill, each demi-boss's own component first", () => {
    const loot = new PrepLoot(new Rng(3));
    const first = loot.kill("rat");
    assert.ok(first.some((d) => d.item === "generic_component"));
    assert.ok(first[0].item === "crystal_shard" && first[0].count >= 20 && first[0].count <= 30);
    assert.deepEqual(
        loot.kill("dragon").filter((d) => d.item.endsWith("_component")).map((d) => d.item),
        ["generic_component", "magic_component"],
    );
    const second = loot.kill("dragon").filter((d) => d.item.endsWith("_component") && d.item !== "generic_component");
    assert.equal(second.length, 1);
    assert.notEqual(second[0].item, "magic_component");
    loot.kill("bear");
    assert.equal(loot.componentsObtained, 7);
    assert.equal(loot.kill("dark_beast").filter((d) => d.item.endsWith("_component") && d.item !== "generic_component").length, 0);
});

test("strong monsters drop a frame at least every third kill", () => {
    const loot = new PrepLoot(new Rng(11));
    let since = 0;
    for (let i = 0; i < 300; i++) {
        const frame = loot.kill("wolf").some((d) => d.item === "generic_component");
        since = frame ? 0 : since + 1;
        assert.ok(since <= 2);
    }
});

test("walls turn clockwise with their room and four turns change nothing", () => {
    const [N, E, S, W] = [2, 4, 8, 16];
    assert.equal(turnWalls(N, 1), E);
    assert.equal(turnWalls(E, 1), S);
    assert.equal(turnWalls(S, 1), W);
    assert.equal(turnWalls(W, 1), N);
    assert.equal(turnWalls(N | W | 1, 1), N | E | 1);
    for (let flags = 0; flags < 32; flags++) {
        assert.equal(turnWalls(flags, 4), flags);
        assert.equal(turnWalls(turnWalls(flags, 1), 3), flags);
        assert.equal(flags & 1, turnWalls(flags, 2) & 1);
    }
});

test("door walls and arches, turned with their room, still stand on its turned wall tiles", () => {
    let checked = 0;
    for (const corrupted of [false, true])
        for (const kind of TEMPLATE_KINDS)
            for (let variant = 0; variant < (kind === "start" || kind === "boss" ? 1 : 4); variant++) {
                const name = templateRoom(kind, variant, corrupted);
                const rows = (COLLISION as Record<string, { move: string[] }>)[name].move;
                for (let rotation = 0; rotation < 4; rotation++) {
                    const solid = new Set<string>();
                    rows.forEach((row, z) => {
                        for (let x = 0; x < row.length; x++) {
                            if (!(parseInt(row[x], 32) & 1)) continue;
                            const t = rotate(rotation, x, z);
                            solid.add(`${t.x},${t.z}`);
                        }
                    });
                    for (const loc of MAZE_LOCS[name].filter((l) => l.loc.includes("door_wall") || l.loc.includes("wall_arch"))) {
                        const turned = turnLoc(rotation, loc);
                        for (let dx = 0; dx < turned.w; dx++)
                            for (let dz = 0; dz < turned.l; dz++) {
                                assert.ok(solid.has(`${turned.x + dx},${turned.z + dz}`), `${name} r${rotation} ${loc.loc} at ${turned.x + dx},${turned.z + dz}`);
                                checked++;
                            }
                    }
                }
            }
    assert.ok(checked > 1000);
});

test("rooms hold at most five nodes, one to three weak monsters or a pair of strong ones", () => {
    const weakCounts = new Set<number>();
    for (let seed = 0; seed < 200; seed++) {
        const rng = new Rng(seed);
        const layout = generateLayout(rng);
        for (const room of generateContents(layout, seed % 2 === 0, rng).values()) {
            assert.ok(room.resources.length <= MAX_NODES);
            const weak = room.monsters.filter((m) => WEAK.includes(m.kind)).length;
            const strong = room.monsters.filter((m) => STRONG.includes(m.kind)).length;
            assert.ok(weak === 0 || strong === 0);
            assert.ok(weak <= MAX_WEAK);
            assert.ok(strong === 0 || strong === 2);
            if (weak) weakCounts.add(weak);
        }
    }
    assert.deepEqual([...weakCounts].sort(), [1, 2, 3]);
});

test("the bowl gives half the shards sung as Crafting and Smithing experience each", () => {
    const xp = (product: PrepItem, held: PrepItem[] = []) => recipes((item) => held.includes(item)).find((r) => r.product === product)!.xp;
    assert.equal(xp("teleport_crystal"), 25);
    assert.equal(xp("vial_empty"), 5);
    assert.equal(xp("escape_crystal"), 100);
    assert.equal(xp("combo_food"), 5);
    assert.equal(xp("helmet_t1"), 25);
    assert.equal(xp("chestplate_t2", ["chestplate_t1"]), 50);
    assert.equal(xp("platelegs_t2", ["platelegs_t1"]), 25);
    assert.equal(xp("helmet_t3", ["helmet_t2"]), 50);
    assert.equal(xp("ranged_t1"), 0);
    assert.equal(xp("ranged_t2", ["ranged_t1"]), 25);
});

test("teleport crystals stack in one slot", () => {
    const { bag: b, slots } = bag(["teleport_crystal", 1], ["teleport_crystal", 2]);
    assert.equal(b.count("teleport_crystal"), 3);
    assert.equal(slots.filter(Boolean).length, 1);
    assert.ok(b.take("teleport_crystal", 1));
    assert.equal(b.count("teleport_crystal"), 2);
});

test("the timer warns at 7:30, 5:00, 2:30, 1:00, 0:30 and 0:10 left", () => {
    const said: string[] = [];
    for (let ticks = 999; ticks > 0; ticks--) {
        const warning = timerWarning(ticks);
        if (warning) said.push(warning);
    }
    assert.deepEqual(said, ["7:30", "5:00", "2:30", "1:00", "0:30", "0:10"].map((t) => `Time remaining: ${t}`));
    assert.equal(timerWarning(750), "Time remaining: 7:30");
    assert.equal(timerWarning(17), "Time remaining: 0:10");
});
