import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, sameTile, tile } from "../src/core/tile.js";
import {
    ATTACKS_PER_BOMB,
    ATTACK_SPEED,
    Attack,
    BIND_TICKS,
    BOMB_LANDS,
    DEFENCELESS_AFTER,
    Demon,
    PLAYER_START,
    PRAYER_SWAP_PAUSE,
    STAGGER,
    Swing,
    TormentedFight,
} from "../src/bosses/tormented-demons/tormented.js";

function setup(opts: { count?: number; seed?: number; reach?: boolean; blocked?: boolean } = {}) {
    const fx = new Fx(new Rng(opts.seed ?? 7));
    const player = new SimPlayer("p", PLAYER_START);
    const world = { reach: opts.reach ?? true, blocked: opts.blocked ?? false };
    const fight = new TormentedFight(fx, player, { inMeleeReach: () => world.reach, blocked: () => world.blocked, walkable: () => true }, opts.count ?? 1);
    const attacks: Attack[] = [];
    const run = (n: number) => {
        for (let i = 0; i < n; i++) {
            fx.tick();
            attacks.push(...fight.tick());
            fx.drain();
        }
    };
    return { fx, player, fight, run, attacks, world };
}

const swing = (style: Swing["style"], speed = 4, more: Partial<Swing> = {}): Swing => ({ style, speed, heavy: false, bane: false, ...more });

const offPrayer = (d: Demon) => (["melee", "magic", "ranged"] as const).find((s) => s !== d.prayer)!;

test("the shield takes 20% off its first hit, then drops for one punished attack (X² − 16, 4-tick speed)", () => {
    const { fight } = setup();
    const demon = fight.demons[0];
    const style = offPrayer(demon);
    const first = fight.swing(demon, 30, swing(style));
    assert.equal(first.damage, 24);
    assert.equal(first.shield, "dropped");
    assert.equal(first.speed, null);
    const punish = fight.swing(demon, 30, swing(style, 7, { heavy: true }));
    assert.equal(punish.damage, 30 + 33);
    assert.equal(punish.speed, 4);
    assert.equal(punish.shield, "restored");
    const third = fight.swing(demon, 30, swing(style, 7, { heavy: true }));
    assert.equal(third.damage, 24, "shield back up: no bonus, 20% off again");
});

test("demonbane and abyssal weapons ignore the shield; fast and light weapons get no punish bonus", () => {
    const { fight } = setup();
    const demon = fight.demons[0];
    const style = offPrayer(demon);
    assert.equal(fight.swing(demon, 30, swing(style, 4, { bane: true })).damage, 30);
    assert.equal(fight.swing(demon, 30, swing(style, 4, { heavy: true })).damage, 30, "4 ticks: 4² − 16 = 0");
    assert.equal(fight.swing(demon, 30, swing(style, 5, { heavy: false })).damage, 24);
});

test("attacks into its prayer deal nothing, except a third of the punish bonus", () => {
    const { fight } = setup();
    const demon = fight.demons[0];
    assert.equal(fight.swing(demon, 40, swing(demon.prayer)).damage, 0);
    const punished = fight.swing(demon, 40, swing(demon.prayer, 7, { heavy: true }));
    assert.equal(punished.damage, 11, "the wiki's example: a 7-tick weapon always hits 11 on prayer");
});

test("a second demon in the fight shortens the punish attack to 3 ticks", () => {
    const { fight } = setup({ count: 2 });
    const [a, b] = fight.demons;
    fight.engage(a);
    fight.engage(b);
    fight.swing(a, 10, swing(offPrayer(a)));
    assert.equal(fight.swing(a, 10, swing(offPrayer(a), 6, { heavy: true })).speed, 3);
});

test("only heavy attacks get the punish speed; light weapons keep theirs", () => {
    const { fight } = setup({ count: 2 });
    const [a, b] = fight.demons;
    fight.engage(a);
    fight.engage(b);
    fight.swing(a, 10, swing(offPrayer(a)));
    assert.equal(fight.swing(a, 10, swing(offPrayer(a), 4, { bane: true })).speed, null, "a tentacle on the dropped shield");
    fight.swing(a, 10, swing(offPrayer(a)));
    fight.demons[0].shieldUp = false;
    assert.equal(fight.swing(a, 10, swing(offPrayer(a), 4, { heavy: true })).speed, 3, "a 4-tick crush weapon speeds up with a second demon");
});

test("one demon never slows a fast heavy weapon down to the punish speed", () => {
    const { fight } = setup();
    const demon = fight.demons[0];
    fight.swing(demon, 10, swing(offPrayer(demon)));
    assert.equal(fight.swing(demon, 10, swing(offPrayer(demon), 4, { heavy: true })).speed, null);
});

test("every 150 damage it protects from the style that last hurt it and holds its attacks 6 ticks", () => {
    const { fight, run } = setup();
    const demon = fight.demons[0];
    demon.prayer = "melee";
    fight.engage(demon);
    run(1);
    fight.land(demon, 100, "magic");
    assert.equal(demon.prayer, "melee");
    fight.land(demon, 60, "ranged");
    assert.equal(demon.prayer, "ranged");
    assert.equal(demon.damageSinceSwap, 0);
    assert.ok(demon.nextAttack >= fight.ticks + PRAYER_SWAP_PAUSE);
});

test("ten attacks in one style, then the bind and two fire bombs, then a different style", () => {
    const { fight, run, attacks, player, fx } = setup();
    const demon = fight.demons[0];
    fight.engage(demon);
    const style = demon.style;
    run(ATTACK_SPEED * ATTACKS_PER_BOMB);
    assert.equal(attacks.length, ATTACKS_PER_BOMB);
    assert.ok(attacks.every((a) => a.kind === style));
    run(1);
    const bomb = attacks[attacks.length - 1];
    assert.equal(bomb.kind, "bomb");
    assert.notEqual(demon.style, style);
    assert.equal(player.frozenTicks, BIND_TICKS);
    assert.equal(fight.boundFor, BIND_TICKS);
    const tiles = (bomb as { tiles: Tile[] }).tiles;
    assert.equal(tiles.length, 2);
    assert.ok(sameTile(tiles[0], player.tile));
    assert.equal(Math.max(Math.abs(tiles[1].x - player.tile.x), Math.abs(tiles[1].z - player.tile.z)), 1);
    const hp = player.hp;
    run(BOMB_LANDS - 1);
    assert.equal(player.hp, hp, "nothing until they burst");
    run(1);
    fx.tick();
    assert.ok(hp - player.hp >= 40 && hp - player.hp <= 45, `standing still costs 40-45, took ${hp - player.hp}`);
});

test("stepping off both bomb tiles in time takes nothing", () => {
    const { fight, run, attacks, player } = setup();
    fight.engage(fight.demons[0]);
    run(ATTACK_SPEED * ATTACKS_PER_BOMB + 1);
    const tiles = (attacks[attacks.length - 1] as { tiles: Tile[] }).tiles;
    run(BIND_TICKS);
    const away = [tile(player.tile.x + 2, player.tile.z), tile(player.tile.x - 2, player.tile.z)].find((t) => !tiles.some((b) => sameTile(b, t)))!;
    player.tile = away;
    const hp = player.hp;
    run(BOMB_LANDS);
    assert.equal(player.hp, hp);
});

test("flames go out 30 ticks in and stay out until the first hit after the fire bomb", () => {
    const { fight, run } = setup();
    const demon = fight.demons[0];
    fight.engage(demon);
    run(DEFENCELESS_AFTER - 1);
    assert.equal(demon.defenceless, false);
    run(1);
    assert.equal(demon.defenceless, true);
    fight.swing(demon, 10, swing(offPrayer(demon)));
    assert.equal(demon.defenceless, true, "hits before the bomb don't relight them");
    run(ATTACK_SPEED * ATTACKS_PER_BOMB - DEFENCELESS_AFTER + 1);
    assert.equal(demon.defenceless, true);
    fight.swing(demon, 10, swing(offPrayer(demon)));
    assert.equal(demon.defenceless, false);
});

test("two demons: one melees, the other uses magic or ranged, half a cycle apart; after a bomb they trade", () => {
    const { fight, run, attacks } = setup({ count: 2, seed: 11 });
    const [a, b] = fight.demons;
    fight.engage(a);
    run(1);
    fight.engage(b);
    const styles = [a.style, b.style];
    assert.equal(styles.filter((s) => s === "melee").length, 1);
    run(12);
    const ticksOf = (d: Demon) => attacks.filter((x) => x.demon === d).length;
    assert.ok(ticksOf(a) >= 2 && ticksOf(b) >= 2);
    const firstA = (b.nextAttack - a.nextAttack + ATTACK_SPEED) % ATTACK_SPEED;
    assert.equal(firstA, STAGGER);
    run(ATTACK_SPEED * ATTACKS_PER_BOMB);
    assert.ok(attacks.some((x) => x.kind === "bomb"));
    assert.equal([a.style, b.style].filter((s) => s === "melee").length, 1);
});

test("two demons share one bind: the second starts its 10 attacks over when the first throws", () => {
    const { fight, run, attacks } = setup({ count: 2, seed: 11 });
    for (const d of fight.demons) fight.engage(d);
    run(ATTACK_SPEED * ATTACKS_PER_BOMB * 3);
    const binds = attacks.filter((x) => x.kind === "bomb");
    assert.ok(binds.length >= 2);
    for (let i = 1; i < binds.length; i++) {
        const gap = attacks.indexOf(binds[i]) - attacks.indexOf(binds[i - 1]);
        assert.ok(gap >= ATTACKS_PER_BOMB * 2, `binds come one per cycle, not one per demon (gap ${gap} attacks)`);
    }
});

test("a third demon only throws single bombs", () => {
    const { fight, run, attacks } = setup({ count: 3 });
    for (const d of fight.demons) fight.engage(d);
    run(ATTACK_SPEED * 3);
    const third = fight.demons[2];
    const its = attacks.filter((a) => a.demon === third);
    assert.ok(its.length >= 2);
    assert.ok(its.every((a) => a.kind === "single-bomb"));
});

test("a melee demon that can't reach you switches to magic or ranged", () => {
    const { fight, run, attacks, world } = setup({ reach: false, blocked: true });
    const demon = fight.demons[0];
    demon.style = "melee";
    fight.engage(demon);
    run(3);
    assert.notEqual(demon.style, "melee");
    assert.ok(attacks.length >= 1);
    world.blocked = false;
});

test("two demons stay half a cycle apart when the melee one has to walk in first", () => {
    const { fight, run, attacks, world } = setup({ count: 2, seed: 3 });
    const [a, b] = fight.demons;
    fight.engage(a);
    run(2);
    fight.engage(b);
    world.reach = false;
    run(4);
    world.reach = true;
    const at = new Map<number, Demon[]>();
    for (let i = 0; i < ATTACK_SPEED * 6; i++) {
        const before = attacks.length;
        run(1);
        at.set(fight.ticks, attacks.slice(before).map((x) => x.demon));
    }
    assert.ok([...at.values()].flat().includes(fight.engaged.find((d) => d.style === "melee")!), "the melee demon attacks once it reaches you");
    for (const [tick, demons] of at) assert.ok(demons.length <= 1, `both demons attack on tick ${tick}`);
});
