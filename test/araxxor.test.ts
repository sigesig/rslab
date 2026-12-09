import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, sameTile, tile, tileKey, translate } from "../src/core/tile.js";
import {
    ARANEA_RANGED,
    ATTACK_SPEED,
    AraxxorFight,
    Attack,
    BOSS_TILE,
    CLEAVE_LANDS,
    DRIP_LANDS,
    EGG_HITPOINTS,
    EGG_OFFSETS,
    ENRAGED_SPEED,
    ENRAGE_FIRST,
    ENRAGE_HP,
    ENRAGE_TICKS,
    FIRST_HATCH,
    HATCH_DELAY,
    HATCH_EVERY,
    MINION_HITPOINTS,
    PLAYER_START,
    POOL_DAMAGE,
    SPAWN_DELAY,
    SPAWN_HOLD,
    SPECIAL_EVERY,
    ballDirection,
    cleaveLine,
    edgeDistance,
} from "../src/bosses/araxxor/araxxor.js";

/** The lair as an open box (x 35-62, z 9-38). */
const inLair = (t: Tile) => t.x >= 35 && t.x <= 62 && t.z >= 9 && t.z <= 38;

function setup(opts: { pattern?: number; seed?: number; rangedWeaker?: boolean; aranea?: boolean; at?: Tile } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 3));
    const player = new SimPlayer("p", opts.at ?? PLAYER_START);
    const world = { rangedWeaker: opts.rangedWeaker ?? true, aranea: opts.aranea ?? false, venom: 0 };
    const fight = new AraxxorFight(
        fx,
        player,
        {
            walkable: inLair,
            rangedWeaker: () => world.rangedWeaker,
            araneaBoots: () => world.aranea,
            envenom: () => world.venom++,
        },
        opts.pattern ?? 0,
    );
    const attacks: { at: number; attack: Attack }[] = [];
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            for (const attack of fight.tick()) attacks.push({ at: fight.ticks, attack });
            fx.drain();
        }
    };
    /** Runs until Araxxor has spawned and his first attack is due. */
    const start = () => run(SPAWN_DELAY + SPAWN_HOLD);
    return { fx, player, fight, run, start, attacks, world };
}

/** A tile beside Araxxor's east edge. */
const besideBoss = () => tile(BOSS_TILE.x + 7, BOSS_TILE.z + 3);

test("he appears after 5 ticks with nine eggs, colours cycling from the south-east egg; attacks wait 6 more", () => {
    const { fight, run, attacks } = setup({ pattern: 1 });
    run(SPAWN_DELAY - 1);
    assert.equal(fight.brood.length, 0);
    run(1);
    assert.equal(fight.brood.length, 9);
    assert.deepEqual(
        fight.brood.slice(0, 4).map((b) => b.kind),
        ["mirrorback", "ruptura", "acidic", "mirrorback"],
    );
    assert.ok(sameTile(fight.brood[0].npc.tile, translate(BOSS_TILE, ...EGG_OFFSETS[0])));
    assert.equal(fight.special, "spray", "white egg first: acid spray");
    run(SPAWN_HOLD - 1);
    assert.equal(attacks.length, 0);
    run(1);
    assert.equal(attacks.length, 1);
});

test("melee beside him, otherwise ranged or magic against your weaker Defence roll, nothing beyond 10 tiles", () => {
    const { fight, player, start, run, attacks, world } = setup();
    player.tile = besideBoss();
    start();
    assert.equal(attacks.at(-1)!.attack.kind, "melee");
    player.tile = tile(BOSS_TILE.x + 7 + 5, BOSS_TILE.z);
    run(ATTACK_SPEED);
    assert.equal(attacks.at(-1)!.attack.kind, "ranged");
    world.rangedWeaker = false;
    run(ATTACK_SPEED);
    assert.equal(attacks.at(-1)!.attack.kind, "magic");
    player.tile = tile(BOSS_TILE.x + 7 + 11, BOSS_TILE.z);
    const before = attacks.length;
    run(ATTACK_SPEED * 2);
    assert.equal(attacks.length, before);
    assert.ok(edgeDistance(fight.boss.tile, 7, player.tile) > 10);
});

test("a special after every six standard attacks, always the one the first egg's colour names", () => {
    for (const [pattern, special] of [
        [0, "ball"],
        [1, "spray"],
        [2, "drip"],
    ] as const) {
        const { player, start, run, attacks } = setup({ pattern });
        player.tile = besideBoss();
        start();
        run(ATTACK_SPEED * (SPECIAL_EVERY * 2 + 1));
        const kinds = attacks.map((a) => a.attack.kind);
        assert.deepEqual(kinds.slice(0, 14), [...Array(6).fill("melee"), "special", ...Array(6).fill("melee"), "special"]);
        for (const a of attacks) if (a.attack.kind === "special") assert.equal(a.attack.special, special);
    }
});

test("eggs hatch clockwise: the first 3 ticks after the third standard attack, then every six", () => {
    const { fight, player, start, run, attacks } = setup();
    player.tile = besideBoss();
    start();
    run(ATTACK_SPEED * (FIRST_HATCH - 1));
    const third = attacks[FIRST_HATCH - 1].at;
    run(third + HATCH_DELAY - 1 - fight.ticks);
    assert.ok(fight.brood.every((b) => !b.hatched));
    run(1);
    const hatched = fight.brood.filter((b) => b.hatched);
    assert.equal(hatched.length, 1);
    assert.equal(hatched[0].kind, "acidic");
    assert.ok(sameTile(hatched[0].npc.tile, translate(BOSS_TILE, ...EGG_OFFSETS[0])));
    assert.ok(fight.brood[0].gone, "the egg is gone");
    // Six more standard attacks (a special in between doesn't count).
    run(ATTACK_SPEED * (HATCH_EVERY + 1));
    assert.equal(fight.brood.filter((b) => b.hatched).length, 2);
    assert.equal(fight.brood.filter((b) => b.hatched)[1].kind, "mirrorback");
});

test("damage on an egg carries over; an egg hit for 58+ hatches nothing, a destroyed one is skipped", () => {
    const { fight, player, start, run } = setup();
    player.tile = besideBoss();
    start();
    const [first, second, third] = fight.brood;
    first.npc.hp -= 20;
    run(ATTACK_SPEED * FIRST_HATCH + HATCH_DELAY);
    const minion = fight.brood.find((b) => b.hatched)!;
    assert.equal(minion.npc.hp, MINION_HITPOINTS - 20);
    second.npc.hp = EGG_HITPOINTS - MINION_HITPOINTS;
    third.npc.hp = 0;
    run(ATTACK_SPEED * (HATCH_EVERY + 1));
    assert.ok(second.gone);
    assert.equal(fight.brood.filter((b) => b.hatched).length, 1, "the battered egg despawned without a spider");
    run(ATTACK_SPEED * (HATCH_EVERY + 1));
    const hatched = fight.brood.filter((b) => b.hatched);
    assert.equal(hatched.length, 2);
    assert.ok(sameTile(hatched[1].npc.tile, fight.brood[3].npc.tile), "the destroyed egg is skipped");
});

test("acid pools hurt 4, then a little more each tick you stay, and venom you", () => {
    const { fight, player, start, run, world } = setup({ at: tile(40, 30) });
    start();
    fight.pool(player.tile);
    const hp = player.hp;
    run(3);
    assert.equal(hp - player.hp, POOL_DAMAGE + (POOL_DAMAGE + 1) + (POOL_DAMAGE + 2));
    assert.ok(world.venom >= 3);
    player.tile = translate(player.tile, 1, 0);
    run(1);
    player.tile = translate(player.tile, -1, 0);
    const back = player.hp;
    run(1);
    assert.equal(back - player.hp, POOL_DAMAGE, "stepping off resets it");
});

test("the acid ball rolls two tiles a tick in one of eight directions, hits once, leaves acid and bursts on the wall", () => {
    assert.deepEqual(ballDirection(tile(0, 0), tile(1, -4)), [0, -1]);
    assert.deepEqual(ballDirection(tile(0, 0), tile(3, -4)), [1, -1]);
    const { fight, player, start, run, attacks } = setup({ pattern: 0, at: tile(BOSS_TILE.x + 3, BOSS_TILE.z + 12) });
    start();
    run(ATTACK_SPEED * SPECIAL_EVERY);
    const special = attacks.find((a) => a.attack.kind === "special")!;
    assert.equal(special.attack.kind === "special" && special.attack.special, "ball");
    run(special.at + 2 - fight.ticks);
    const ball = fight.ball!;
    assert.deepEqual([ball.dx, ball.dz], [0, 1], "rolls north at you");
    const hp = player.hp;
    const startZ = ball.tile.z;
    run(1);
    assert.equal(fight.ball!.tile.z, startZ + 2);
    assert.ok(fight.pools.size >= 1);
    run(10);
    assert.equal(fight.ball, null, "burst on the north wall");
    assert.ok(hp - player.hp >= 14, "the ball ran you over");
    assert.ok(fight.pools.has(tileKey(tile(BOSS_TILE.x + 3, startZ + 1))), "acid along its path");
});

test("the acid drip pools every tile you leave for 7 ticks", () => {
    const { fight, player, start, run, attacks } = setup({ pattern: 2, at: tile(40, 30) });
    start();
    run(ATTACK_SPEED * SPECIAL_EVERY);
    const special = attacks.find((a) => a.attack.kind === "special")!;
    run(special.at + DRIP_LANDS - 1 - fight.ticks);
    assert.equal(fight.drip, null, "still in the air");
    run(1);
    assert.ok(fight.drip);
    const path: Tile[] = [];
    for (let i = 0; i < 6; i++) {
        path.push(player.tile);
        player.tile = translate(player.tile, 0, -1);
        run(1);
    }
    for (const t of path.slice(0, 5)) assert.ok(fight.pools.has(tileKey(t)), `pool at ${tileKey(t)}`);
});

test("at 255 hitpoints he enrages: 4-tick attacks and the cleave, a 1x3 line across the blow", () => {
    assert.deepEqual(cleaveLine(BOSS_TILE, tile(BOSS_TILE.x + 8, BOSS_TILE.z + 3)).map((t) => t.z - BOSS_TILE.z), [2, 3, 4]);
    assert.deepEqual(cleaveLine(BOSS_TILE, tile(BOSS_TILE.x + 3, BOSS_TILE.z - 2)).map((t) => t.x - BOSS_TILE.x), [2, 3, 4]);
    const { fight, player, start, run, attacks } = setup({ at: besideBoss() });
    start();
    fight.boss.hp = ENRAGE_HP;
    run(ATTACK_SPEED);
    assert.equal(attacks.at(-1)!.attack.kind, "enrage");
    run(ENRAGE_TICKS + ENRAGE_FIRST);
    assert.ok(fight.enraged);
    const cleave = attacks.at(-1)!;
    assert.equal(cleave.attack.kind, "cleave");
    const hp = player.hp;
    player.tile = translate(player.tile, 1, 0);
    run(CLEAVE_LANDS);
    assert.equal(player.hp, hp, "stepped out of the line");
    assert.equal(fight.pools.size, 3, "acid on the three tiles");
    run(ENRAGED_SPEED - CLEAVE_LANDS);
    assert.equal(attacks.at(-1)!.attack.kind, "cleave", "2 tiles away is still cleave range");
});

test("diagonally off his corner the cleave wraps an L around you, towards him", () => {
    const sw = translate(BOSS_TILE, -1, -1);
    assert.deepEqual(cleaveLine(BOSS_TILE, sw), [sw, translate(sw, 1, 0), translate(sw, 0, 1)], "south-west: north and east of you");
    const ne = translate(BOSS_TILE, 8, 8);
    assert.deepEqual(cleaveLine(BOSS_TILE, ne), [ne, translate(ne, -1, 0), translate(ne, 0, -1)]);
});

test("standing under him as he cleaves: he hits himself for 8-12 and leaves one pool", () => {
    const { fight, player, start, run } = setup({ at: besideBoss() });
    start();
    fight.boss.hp = ENRAGE_HP;
    run(ATTACK_SPEED + ENRAGE_TICKS + ENRAGE_FIRST - 1);
    player.tile = translate(BOSS_TILE, 6, 3);
    run(1);
    const hp = fight.boss.hp;
    run(CLEAVE_LANDS);
    assert.ok(hp - fight.boss.hp >= 8 && hp - fight.boss.hp <= 12);
    assert.equal(fight.pools.size, 1);
});

test("a live mirrorback takes 20% of your hit on Araxxor and throws half of that back", () => {
    const { fight, player, start } = setup();
    start();
    const mirror = fight.brood.find((b) => b.kind === "mirrorback")!;
    mirror.hatched = true;
    const hp = player.hp;
    const dealt = fight.bossHit(50);
    assert.equal(dealt, 40);
    assert.equal(mirror.npc.hp, EGG_HITPOINTS - 10);
    assert.equal(fight.boss.hp, 1020 - 40);
    assert.equal(hp - player.hp, 0, "recoil lands a tick later");
    fight.fx.tick();
    assert.equal(hp - player.hp, 5);
});

test("a ruptura bursts beside you: 70 under it falling 21 a tile, scaled by its health, and hurts Araxxor too", () => {
    const { fight, player, start, run, attacks } = setup({ pattern: 2, at: tile(40, 30) });
    start();
    run(ATTACK_SPEED * FIRST_HATCH + HATCH_DELAY);
    const ruptura = fight.brood.find((b) => b.hatched)!;
    assert.equal(ruptura.kind, "ruptura");
    ruptura.npc.tile = translate(player.tile, 1, 0);
    const hp = player.hp;
    const bossHp = fight.boss.hp;
    run(1);
    assert.equal(attacks.at(-1)!.attack.kind, "burst");
    run(2);
    assert.equal(hp - player.hp, 49, "beside it at full health");
    assert.equal(bossHp, fight.boss.hp, "Araxxor was out of its reach");
    assert.ok(ruptura.npc.hp === 0);
});

test("a ruptura killed before its fuse runs out doesn't go off", () => {
    const { fight, player, start, run } = setup({ pattern: 2, at: tile(40, 30) });
    start();
    run(ATTACK_SPEED * FIRST_HATCH + HATCH_DELAY);
    const ruptura = fight.brood.find((b) => b.hatched)!;
    ruptura.npc.tile = translate(player.tile, 1, 0);
    const hp = player.hp;
    run(1);
    ruptura.npc.hp = 0;
    run(2);
    assert.equal(player.hp, hp);
});

test("aranea boots dodge one ranged attack every 8 ticks", () => {
    const { player, start, run, attacks } = setup({ aranea: true, at: tile(BOSS_TILE.x + 12, BOSS_TILE.z) });
    start();
    run(ATTACK_SPEED * 3);
    const ranged = attacks.filter((a) => a.attack.kind === "ranged").map((a) => (a.attack as { dodged?: boolean }).dodged);
    assert.deepEqual(ranged.slice(0, 4), [true, false, true, false]);
    assert.ok(ATTACK_SPEED * 2 >= ARANEA_RANGED);
    assert.ok(player.alive);
});

test("acidic araxytes shoot halfway between Araxxor's attacks", () => {
    const { fight, start, run, attacks } = setup({ pattern: 0, at: tile(58, 14) });
    start();
    run(ATTACK_SPEED * 12);
    const own = attacks.filter((a) => a.attack.kind !== "minion").map((a) => a.at);
    const minion = attacks.filter((a) => a.attack.kind === "minion").map((a) => a.at);
    assert.ok(minion.length > 0, "the acidic spider shot");
    for (const t of minion) assert.ok(own.every((o) => Math.abs(o - t) % ATTACK_SPEED === 3), `minion at ${t}`);
    assert.ok(fight.brood.some((b) => b.hatched && b.kind === "acidic"));
});
