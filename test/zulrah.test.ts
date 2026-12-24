import { test } from "node:test";
import assert from "node:assert/strict";
import { SimPlayer } from "../src/core/actors.js";
import { Fx, FxEvent } from "../src/core/fx.js";
import { Rng } from "../src/core/rng.js";
import { Tile, tile, tileKey } from "../src/core/tile.js";
import { COLLISION } from "../src/generated/collision.js";
import {
    CLOUD_TICKS,
    MAX_HP,
    SNAKELING_LIFE,
    ATTACK_FLIGHT,
    SIGHT_GIVE_UP,
    STUN_TICKS,
    SURFACE_LOOK,
    TANZANITE_MAGIC,
    WHIP_DELAY,
    ZulrahFight,
    covers,
    crossesTile,
} from "../src/bosses/zulrah/logic/fight.js";
import { RECOIL_CHARGES, recoilOf } from "../src/bosses/zulrah/logic/recoil.js";
import {
    OPENING_CLOUDS,
    Phase,
    PILLARS,
    PLAYER_START,
    RESTART,
    ROTATIONS,
    SPOTS,
    STAND,
    WIKI_MARKERS,
    CLOUD_PAIRS,
    CLOUD_SITES,
} from "../src/bosses/zulrah/logic/rotations.js";

interface Setup {
    fx: Fx;
    player: SimPlayer;
    fight: ZulrahFight;
    attacks: { style: "ranged" | "magic"; tick: number; delay: number; tanzanite: boolean }[];
    whips: { damage: number; stun: number }[];
    clouds: number[];
    envenoms: number;
    events: FxEvent[];
    /** Runs one game tick the way the engine does: due delayed work first, then the fight. */
    step(): void;
    run(ticks: number): void;
}

function setup(opts: { rotation?: 1 | 2 | 3 | 4; seed?: number; hit?: boolean; see?: () => boolean } = {}): Setup {
    const fx = new Fx(new Rng(opts.seed ?? 11));
    const player = new SimPlayer("p", PLAYER_START);
    const s: Setup = {
        fx,
        player,
        fight: null as never,
        attacks: [],
        whips: [],
        clouds: [],
        envenoms: 0,
        events: [],
        step() {
            fx.tick();
            s.fight.tick();
            s.events.push(...fx.drain());
            player.hp = 99;
        },
        run(ticks) {
            for (let i = 0; i < ticks; i++) s.step();
        },
    };
    s.fight = new ZulrahFight(
        fx,
        player,
        {
            attack: (style, delay) => {
                s.attacks.push({ style, tick: s.fight.ticks, delay, tanzanite: s.fight.form === "tanzanite" && !s.fight.phase.jad });
                return { hit: opts.hit ?? false, damage: 0 };
            },
            canSee: opts.see ?? (() => true),
            whip: (damage, stun) => s.whips.push({ damage, stun }),
            cloud: (damage) => s.clouds.push(damage),
            envenom: () => s.envenoms++,
        },
        opts.rotation,
    );
    return s;
}

/** Plays until Zulrah has surfaced [n] more times; returns the phases it surfaced with, in order. */
function surfaces(s: Setup, n: number, limit = 2000): Phase[] {
    const seen: Phase[] = [];
    let was = s.fight.state;
    for (let i = 0; i < limit && seen.length < n; i++) {
        s.step();
        if (was === "under" && s.fight.state === "emerging") seen.push(s.fight.phase);
        was = s.fight.state;
    }
    return seen;
}

const walkable = (t: Tile) => {
    const room = COLLISION.zulrah;
    const c = room.move[t.z - room.y]?.[t.x - room.x];
    return c !== undefined && (parseInt(c, 32) & 1) === 0;
};

test("stand tiles and markers are walkable island, and every cloud site covers island", () => {
    const tiles = [PLAYER_START, ...WIKI_MARKERS, ...Object.values(STAND)];
    for (const t of tiles) assert.ok(walkable(t), `${tileKey(t)} is not walkable`);
    for (const p of PILLARS) assert.ok(!walkable(p), `pillar ${tileKey(p)} is walkable`);
    for (const c of CLOUD_SITES) {
        let island = 0;
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (walkable(tile(c.x + dx, c.z + dz))) island++;
        assert.ok(island >= 3, `cloud at ${tileKey(c)} covers ${island} island tiles`);
    }
});

test("Zulrah always opens green in the middle with four cloud barrages", () => {
    for (const rotation of [1, 2, 3, 4] as const) {
        const s = setup({ rotation });
        s.fight.start();
        assert.equal(s.fight.state, "spawning");
        assert.deepEqual(s.fight.tile, SPOTS.middle);
        const [next] = surfaces(s, 1);
        assert.equal(s.attacks.length, 0, "the opening only throws clouds");
        while ((s.fight.state as string) !== "active") s.step();
        const clouds = s.events.filter((e) => e.kind === "loc-add").map((e) => (e.kind === "loc-add" ? tileKey(tile(e.loc.tile.x + 1, e.loc.tile.z + 1)) : ""));
        assert.deepEqual(clouds.sort(), OPENING_CLOUDS.flat().map(tileKey).sort());
        assert.equal(next, s.fight.phase);
        assert.equal(next.spot, ROTATIONS[rotation - 1].phases[0].spot);
        assert.equal(next.form, ROTATIONS[rotation - 1].phases[0].form);
    }
});

test("each rotation surfaces phase for phase as the wiki lists, then restarts with five ranged in the middle", () => {
    for (const rotation of ROTATIONS) {
        const s = setup({ rotation: rotation.number });
        s.fight.start();
        const phases = surfaces(s, rotation.phases.length + 1);
        assert.deepEqual(
            phases.slice(0, -1).map((p) => `${p.spot} ${p.form}`),
            rotation.phases.map((p) => `${p.spot} ${p.form}`),
            rotation.name,
        );
        assert.equal(phases[phases.length - 1], RESTART);
        assert.equal(s.fight.rotations, 2);
    }
});

test("a rotation takes about three minutes, the Jad phase coming after two", () => {
    for (const rotation of ROTATIONS) {
        const s = setup({ rotation: rotation.number });
        s.fight.start();
        const jadAt = rotation.phases.findIndex((p) => p.jad);
        surfaces(s, jadAt + 1);
        const jadSeconds = s.fight.ticks * 0.6;
        surfaces(s, rotation.phases.length - jadAt);
        const seconds = s.fight.ticks * 0.6;
        assert.ok(jadSeconds > 110 && jadSeconds < 170, `${rotation.name}: Jad at ${jadSeconds}s`);
        assert.ok(seconds > 150 && seconds < 200, `${rotation.name}: rotation took ${seconds}s`);
    }
});

test("the Jad phase swaps style every attack, starting with the wiki's style", () => {
    for (const rotation of ROTATIONS) {
        const s = setup({ rotation: rotation.number });
        s.fight.start();
        const jadAt = rotation.phases.findIndex((p) => p.jad);
        surfaces(s, jadAt + 1);
        const from = s.attacks.length;
        surfaces(s, 1);
        const styles = s.attacks.slice(from).map((a) => a.style);
        const first = rotation.number <= 2 ? "ranged" : "magic";
        const jadAttacks = rotation.phases[jadAt].acts.filter((a) => a === "ranged" || a === "magic").length;
        assert.equal(styles.length, jadAttacks, rotation.name);
        styles.forEach((style, i) => assert.equal(style, i % 2 === 0 ? first : first === "ranged" ? "magic" : "ranged", `${rotation.name} attack ${i}`));
    }
});

test("Zulrah attacks every three ticks and envenoms on an accurate hit even through prayer", () => {
    const s = setup({ rotation: 3, hit: true });
    s.player.overhead = "missiles";
    s.fight.start();
    surfaces(s, 1);
    surfaces(s, 0);
    while (s.attacks.length < 5) s.step();
    const gaps = s.attacks.slice(1).map((a, i) => a.tick - s.attacks[i].tick);
    assert.deepEqual(gaps, [3, 3, 3, 3]);
    assert.equal(s.envenoms, 5);
    assert.equal(s.fight.stats.prayed, 5);
});

test("Zulrah can't spit at a player it can't see", () => {
    const s = setup({ rotation: 3, see: () => false });
    s.fight.start();
    surfaces(s, 2);
    assert.equal(s.attacks.length, 0);
    assert.ok(s.fight.stats.blocked >= 5);
});

test("hits over 50 become 45-50; Zulrah dies at 0 and takes its snakelings and clouds with it", () => {
    const s = setup({ rotation: 4 });
    s.fight.start();
    s.run(5);
    for (let i = 0; i < 30; i++) {
        const dealt = s.fight.hit(90);
        assert.ok(dealt >= 45 && dealt <= 50, `${dealt}`);
        s.fight.zulrah.hp = MAX_HP;
    }
    assert.equal(s.fight.hit(30), 30);
    surfaces(s, 1);
    while (s.fight.clouds.length === 0 || s.fight.snakelings.length === 0) s.step();
    const snakeling = s.fight.snakelings[0].npc;
    s.fight.zulrah.hp = 10;
    assert.equal(s.fight.hit(25), 10);
    assert.ok(s.fight.dead);
    assert.equal(snakeling.hp, 0);
    assert.equal(s.fight.clouds.length, 0);
    assert.equal(s.fight.hit(20), 0);
});

/** Plays rotation 1 to its first red phase and waits for the first tail whip to start. */
function firstWhip(s: Setup) {
    s.fight.start();
    surfaces(s, 1);
    while (s.events.every((e) => !(e.kind === "npc-anim" && e.seq.startsWith("seq.snakeboss_attack_tail")))) s.step();
}

test("a tail whip lands on the tile Zulrah stared at, after its wind-up, unless the player has left it", () => {
    const stay = setup({ rotation: 1 });
    stay.player.tile = STAND.TOP_EAST;
    firstWhip(stay);
    stay.run(WHIP_DELAY.right - 1);
    assert.equal(stay.whips.length, 0);
    stay.run(1);
    assert.equal(stay.whips.length, 1);
    assert.ok(stay.whips[0].damage >= 20 && stay.whips[0].damage <= 30);
    assert.equal(stay.whips[0].stun, STUN_TICKS);

    const move = setup({ rotation: 1 });
    move.player.tile = STAND.TOP_EAST;
    firstWhip(move);
    move.player.tile = tile(STAND.TOP_EAST.x, STAND.TOP_EAST.z - 2);
    move.run(WHIP_DELAY.right);
    assert.equal(move.whips.length, 0);
    assert.equal(move.fight.stats.whipsDodged, 1);
});

test("a pillar between Zulrah and the player stops the tail whip", () => {
    const centre = { x: SPOTS.middle.x + 2.5, z: SPOTS.middle.z + 2.5 };
    const behind = STAND.SOUTH_WEST;
    assert.ok(crossesTile(centre, { x: behind.x + 0.5, z: behind.z + 0.5 }, PILLARS[0]));
    const s = setup({ rotation: 1 });
    s.player.tile = behind;
    firstWhip(s);
    s.run(WHIP_DELAY.left);
    assert.equal(s.whips.length, 0);
    assert.equal(s.fight.stats.whipsDodged, 1);
});

test("orbs thrown as Zulrah dives only hatch once it has surfaced again", () => {
    const s = setup({ rotation: 1 });
    s.fight.start();
    surfaces(s, 3);
    assert.equal(s.fight.phase.form, "serpentine");
    assert.deepEqual(s.fight.phase.acts.slice(-1), ["snakeling"]);
    const hatched = (): number => s.fight.stats.snakelings;
    const state = (): string => s.fight.state;
    while (state() !== "diving") s.step();
    const atDive = hatched();
    while (state() !== "emerging") s.step();
    assert.equal(hatched(), atDive, "nothing hatches while Zulrah is under");
    while (state() !== "active") s.step();
    assert.equal(hatched(), atDive + 1);
});

test("standing in clouds hurts 1-5 once a tick, and clouds clear after their time", () => {
    const s = setup({ rotation: 1 });
    s.fight.start();
    s.player.tile = tile(27, 30);
    while (s.fight.clouds.length < 8) s.step();
    assert.ok(s.fight.clouds.some((c) => covers(c.centre, s.player.tile)), "the opening clouds cover the base of the U");
    const before = s.clouds.length;
    s.run(5);
    assert.equal(s.clouds.length - before, 5);
    assert.ok(s.clouds.every((d) => d >= 1 && d <= 5));
    s.player.tile = STAND.TIP_EAST;
    const outside = s.clouds.length;
    const opening = [...s.fight.clouds];
    s.run(CLOUD_TICKS);
    assert.equal(s.clouds.length, outside, "the island tips stay clear in the opening");
    assert.ok(opening.every((c) => !s.fight.clouds.includes(c)), "the opening clouds are gone");
    const removed = s.events.filter((e) => e.kind === "loc-del").length;
    assert.equal(removed, opening.length);
});

test("snakelings left alone die off 51 ticks after hatching", () => {
    const s = setup({ rotation: 4 });
    s.fight.start();
    surfaces(s, 1);
    while (s.fight.snakelings.length === 0) s.step();
    const first = s.fight.snakelings[0];
    s.run(SNAKELING_LIFE - (s.fight.ticks - first.born) - 1);
    assert.ok(first.npc.alive);
    s.run(1);
    assert.ok(!first.npc.alive);
    assert.ok(!s.fight.snakelings.includes(first));
});

test("forced practice keeps the same rotation; otherwise later rotations are drawn at random", () => {
    const forced = setup({ rotation: 2 });
    forced.fight.start();
    surfaces(forced, (ROTATIONS[1].phases.length + 1) * 3);
    assert.equal(forced.fight.rotation.number, 2);
    const picked = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) picked.add(setup({ seed }).fight.rotation.number);
    assert.equal(picked.size, 4);
});

test("a ring of recoil returns a tenth plus one and shatters after 40 damage", () => {
    assert.equal(recoilOf(0, RECOIL_CHARGES), 0);
    assert.equal(recoilOf(9, RECOIL_CHARGES), 1);
    assert.equal(recoilOf(41, RECOIL_CHARGES), 5);
    assert.equal(recoilOf(41, 3), 3);
    assert.equal(recoilOf(41, Infinity), 5);
    let charges = RECOIL_CHARGES;
    let returned = 0;
    let hits = 0;
    while (charges > 0) {
        const r = recoilOf(41, charges);
        charges -= r;
        returned += r;
        hits++;
    }
    assert.equal(returned, RECOIL_CHARGES);
    assert.equal(hits, 8);
    assert.equal(recoilOf(41, charges), 0);
});

test("ranged and magic attacks land 3 ticks after the spit at any distance", () => {
    const s = setup({ rotation: 3 });
    s.fight.start();
    s.player.tile = STAND.TOP_WEST;
    surfaces(s, 1);
    while (s.attacks.length < 5) s.step();
    assert.ok(s.attacks.every((a) => a.delay === ATTACK_FLIGHT));
});

test("the tail whips left (6 ticks) at a player west of Zulrah's centre and right (5) east of it", () => {
    for (const [at, side] of [
        [STAND.TOP_WEST, "left"],
        [STAND.TOP_EAST, "right"],
    ] as const) {
        const s = setup({ rotation: 1 });
        s.player.tile = at;
        firstWhip(s);
        const seq = s.events.filter((e) => e.kind === "npc-anim" && e.seq.startsWith("seq.snakeboss_attack_tail")).map((e) => (e.kind === "npc-anim" ? e.seq : ""));
        assert.deepEqual(seq, [`seq.snakeboss_attack_tail_${side}`]);
        s.run(WHIP_DELAY[side] - 1);
        assert.equal(s.whips.length, 0);
        s.run(1);
        assert.equal(s.whips.length, 1, side);
        assert.equal(s.whips[0].stun, 7);
    }
});

test("Zulrah sinks on S, resurfaces on S+3 and acts on S+6", () => {
    const s = setup({ rotation: 3 });
    s.fight.start();
    surfaces(s, 1);
    while (s.fight.state !== "diving") s.step();
    const sank = s.fight.ticks;
    while ((s.fight.state as string) !== "emerging") s.step();
    assert.equal(s.fight.ticks - sank, 3);
    while ((s.fight.state as string) !== "active") s.step();
    assert.equal(s.fight.ticks - sank, 6);
});

test("a due attack waits for a hidden player and goes off the first tick they are seen", () => {
    let visible = true;
    const s = setup({ rotation: 3, see: () => visible });
    s.fight.start();
    surfaces(s, 1);
    while (s.attacks.length < 1) s.step();
    visible = false;
    s.run(5);
    assert.equal(s.attacks.length, 1);
    visible = true;
    s.step();
    assert.equal(s.attacks.length, 2);
    assert.equal(s.attacks[1].tick - s.attacks[0].tick, 6);
    s.run(3);
    assert.equal(s.attacks.length, 3);
    assert.ok(SIGHT_GIVE_UP > 5);
});

test("barrages hit two sites at most two steps apart; snakeling orbs never reuse a site within a phase", () => {
    const pairs = new Set(CLOUD_PAIRS.flatMap(([a, b]) => [`${tileKey(a)} ${tileKey(b)}`, `${tileKey(b)} ${tileKey(a)}`]));
    const sites = new Set(CLOUD_SITES.map(tileKey));
    for (const rotation of [1, 2, 3, 4] as const) {
        const s = setup({ rotation, seed: rotation * 7 });
        s.fight.start();
        let eggs: string[] = [];
        let barrages = 0;
        for (let i = 0; i < 1500; i++) {
            const from = s.events.length;
            const was = s.fight.state;
            s.step();
            if (was !== "emerging" && s.fight.state === "emerging") eggs = [];
            const orbs = s.events.slice(from).flatMap((e) => (e.kind === "projectile" && !(e.to instanceof SimPlayer) ? [{ spot: e.spot, at: tileKey(e.to as Tile) }] : []));
            for (const o of orbs) assert.ok(sites.has(o.at), `orb at ${o.at}`);
            const clouds = orbs.filter((o) => o.spot === "spotanim.snakeboss_double_orb").map((o) => o.at);
            if (clouds.length) {
                assert.equal(clouds.length, 2);
                assert.ok(pairs.has(clouds.join(" ")), clouds.join(" "));
                barrages++;
            }
            for (const o of orbs.filter((o) => o.spot === "spotanim.snakeboss_egg")) {
                assert.ok(!eggs.includes(o.at), `snakeling site ${o.at} twice in a phase`);
                eggs.push(o.at);
            }
        }
        assert.ok(barrages > 4);
    }
    assert.equal(CLOUD_PAIRS.length, 15);
});

test("tanzanite casts magic about two times in three", () => {
    const s = setup({ rotation: 4, seed: 3 });
    s.fight.start();
    surfaces(s, ROTATIONS[3].phases.length * 3);
    const styles = s.attacks.filter((a) => a.tanzanite).map((a) => a.style);
    const magic = styles.filter((x) => x === "magic").length;
    assert.ok(styles.length >= 40, `${styles.length}`);
    assert.ok(Math.abs(magic / styles.length - TANZANITE_MAGIC) < 0.12, `${magic}/${styles.length}`);
});

test("Zulrah takes attacks 4 ticks after it rises, and spits its first clouds 11 ticks after", () => {
    const s = setup({ rotation: 1 });
    s.fight.start();
    for (let t = 1; t <= 3; t++) {
        s.step();
        assert.equal(s.fight.targetable, false, `rise + ${t}`);
    }
    s.step();
    assert.equal(s.fight.targetable, true);
    const spat = () => s.events.some((e) => e.kind === "projectile");
    s.run(6);
    assert.equal(spat(), false);
    s.step();
    assert.equal(spat(), true);
});

test("attacks go through from 4 ticks after Zulrah resurfaces until the tick it sinks", () => {
    const s = setup({ rotation: 1 });
    s.fight.start();
    while (s.fight.state !== "diving") s.step();
    assert.equal(s.fight.targetable, true);
    s.step();
    assert.equal(s.fight.targetable, false);
    while ((s.fight.state as string) !== "emerging") s.step();
    for (let t = 0; t < 4; t++, s.step()) assert.equal(s.fight.targetable, false, `resurface + ${t}`);
    assert.equal(s.fight.targetable, true);
});

test("Zulrah looks down the island as it surfaces and at the spot it spits a barrage", () => {
    const s = setup({ rotation: 1 });
    s.fight.start();
    s.run(10);
    assert.deepEqual(s.fight.looksAt, SURFACE_LOOK);
    s.step();
    assert.deepEqual(s.fight.looksAt, OPENING_CLOUDS[0][0]);
});
