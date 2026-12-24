import { Protection, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx, SimLoc } from "../../core/fx.js";
import { Range, range } from "../../core/rng.js";
import { Tile, sameTile, tileKey, translate } from "../../core/tile.js";

/** Infobox: head 2,500 hitpoints (size 7), each of the five body parts 250 (size 1), the tail 300 (size 5). */
export const HEAD_HITPOINTS = 2500;
export const BODY_HITPOINTS = 250;
export const TAIL_HITPOINTS = 300;
export const HEAD_SIZE = 7;
export const TAIL_SIZE = 5;
/** "Upon reaching 50% or less health, the Hueycoatl will shield herself." */
export const SHIELD_AT = HEAD_HITPOINTS / 2;
/** "Defence-draining effects will only drain up to 5 levels" (strategy page). */
export const DEFENCE = 125;
export const MAX_DEFENCE_DRAIN = 5;

/** Her Defence after a drain: never more than [MAX_DEFENCE_DRAIN] below 125. */
export function drainedDefence(level: number): number {
    return Math.max(level, DEFENCE - MAX_DEFENCE_DRAIN);
}

/** Region 5939, x east and z north. The head lies over the north wall of the summit (the wiki's map pin, 1509,3290). */
export const HEAD_TILE: Tile = { x: 37, z: 26 };
/** The chain from the camp lands you at the north end of the body pocket (the chain itself is server-spawned). */
export const PLAYER_START: Tile = { x: 56, z: 18 };
/** Where a practice run that skips the body phase starts: the middle of the summit. */
export const SUMMIT_START: Tile = { x: 40, z: 20 };

/**
 * The five body caves in the pocket below the summit (map locs df_cave_snow01_entrance03_huey and its diagonal kin),
 * each with its 1x1 body part on the open tile at its mouth.
 */
export interface Cave {
    /** South-west tile of the cave loc. */
    readonly at: Tile;
    readonly ori: number;
    /** The 3x3 diagonal cave (the others are 3x2). */
    readonly diag: boolean;
    readonly body: Tile;
}

export const CAVES: readonly Cave[] = [
    { at: { x: 47, z: 9 }, ori: 0, diag: false, body: { x: 48, z: 8 } },
    { at: { x: 51, z: 5 }, ori: 2, diag: false, body: { x: 52, z: 7 } },
    { at: { x: 51, z: 12 }, ori: 3, diag: false, body: { x: 53, z: 13 } },
    { at: { x: 58, z: 11 }, ori: 1, diag: false, body: { x: 57, z: 12 } },
    { at: { x: 55, z: 7 }, ori: 1, diag: true, body: { x: 54, z: 10 } },
];

/** The coil of body (huey_p2_barrier, 3x6) lying across the path from the pocket up to the summit. */
export const BARRIER = { at: { x: 43, z: 4 } as Tile, width: 3, height: 6, ori: 0 };

export type Side = "west" | "east";
/** The tail comes out of the cave on either side of the summit (5x3 caves at (30,17) and (48,17)), lying over its mouth. */
export const TAIL_TILES: Record<Side, Tile> = { west: { x: 30, z: 17 }, east: { x: 46, z: 17 } };
/** "Her tail will appear from the western cave entrance." */
export const FIRST_SIDE: Side = "west";

/** Tile markers on the strategy page: "the two farthest tiles ... in the row in front of Hueycoatl provide safespots." */
export const SAFESPOTS: readonly Tile[] = [
    { x: 35, z: 25 },
    { x: 43, z: 25 },
];

/** She stirs (awaken, 11 ticks) when you land, then starts on you. */
export const FIRST_ATTACK = 12;
/** Measured off the wiki's body-phase clip: symbols, then rain fire 8 ticks later. */
export const ATTACK_EVERY = 8;
/** "The Hueycoatl's attack speed will significantly increase": 5 ticks, her attack animations' length (final-phase clip). */
export const FINAL_ATTACK_EVERY = 5;

/** Rain fire: "If correctly prayed against, the damage is reduced to 0-2; otherwise, the attacks deal up to 14 damage." */
export const RAIN_HIT: Range = range(0, 14);
export const RAIN_PRAYED: Range = range(0, 2);
/** The feather drifts down for 5 ticks (clip); the prayer counts when it lands, so it can be flicked. */
export const RAIN_FLIGHT = 5;

/** "After 4 ticks, lightning will strike any player still standing on them for up to 16 damage." */
export const SYMBOL_STRIKE = 4;
export const SYMBOL_HIT: Range = range(0, 16);
/** Symbols cover every other tile within 2 of you (checkerboard, clips): one step off any of them is safe. */
export const SYMBOL_RADIUS = 2;

/**
 * Tail hits: "Damage is usually capped at 4, but this can be increased to 9 if the player's crush attack bonus is their
 * highest attack bonus, in addition to having all missed hits rounded up to 1 damage."
 */
export const TAIL_CAP = 4;
export const TAIL_CRUSH_CAP = 9;
/** "The tail will change sides approximately every 20 seconds." */
export const TAIL_SWAP_EVERY = 33;
/** Tail animations: tucking in takes 2 ticks, coming out 7; it slams 5 ticks into coming out (clip). */
export const TAIL_SINK = 2;
export const TAIL_RISE = 7;
export const TAIL_SLAM = 5;
/** "It will slam the ground and send out a shockwave that deals 20-25 damage." */
export const WAVE_HIT: Range = range(20, 25);
/** The wave rolls a tile a tick (its spotanim is a 1-tick sequence) right across the summit. */
export const WAVE_RADIUS = 16;
/** "The Hueycoatl's tail will continually send out shockwaves at a rate of one every ~15 or so seconds." */
export const FINAL_WAVE_EVERY = 25;

/** Barrier animations: transition start 8 ticks, end 2. */
export const BARRIER_START = 8;
export const BARRIER_END = 2;
/** Shield activation runs 6 ticks; the knockout 3. */
export const SHIELD_TICKS = 6;

export type Phase = "body" | "head" | "tail" | "final";
export type Style = "melee" | "ranged" | "magic";
export const STYLES: readonly Style[] = ["melee", "ranged", "magic"];
export const PROTECTION: Record<Style, Protection> = { melee: "melee", ranged: "missiles", magic: "magic" };

const RAIN_PROJECTILE: Record<Style, string> = {
    melee: "spotanim.vfx_huey_attack_melee_projanim_01",
    ranged: "spotanim.vfx_huey_attack_ranged_projanim_01",
    magic: "spotanim.vfx_huey_attack_magic_projanim_01",
};
const RAIN_LAUNCH: Record<Style, string> = {
    melee: "spotanim.vfx_huey_attack_melee_spotanim_01",
    ranged: "spotanim.vfx_huey_attack_ranged_spotanim_01",
    magic: "spotanim.vfx_huey_attack_magic_spotanim_01",
};
const RAIN_IMPACT: Record<Style, string> = {
    melee: "spotanim.vfx_huey_attack_melee_impactanim_01",
    ranged: "spotanim.vfx_huey_attack_ranged_impactanim_01",
    magic: "spotanim.vfx_huey_attack_magic_impactanim_01",
};
const HEAD_ATTACK: Record<Style, string> = { melee: "seq.huey_attack_melee", ranged: "seq.huey_attack_range", magic: "seq.huey_attack_magic" };
const SHIELD_ATTACK: Record<Style, string> = {
    melee: "seq.huey_shield_attack_melee",
    ranged: "seq.huey_shield_attack_range",
    magic: "seq.huey_shield_attack_magic",
};

/** Wave spotanims by the direction the wave travels at that tile. */
const WAVE_DIR: Record<string, string> = {
    "0,-1": "south",
    "-1,0": "west",
    "0,1": "north",
    "1,0": "east",
    "1,-1": "southeast",
    "-1,-1": "southwest",
    "-1,1": "northwest",
    "1,1": "northeast",
};

export type HeadAttack = { kind: "rain"; style: Style } | { kind: "symbols"; tiles: Tile[] };

export interface Wave {
    readonly from: Tile;
    radius: number;
    struck: boolean;
}

/** Chebyshev gap from a [size] square at [sw] to [t]: 0 inside it, 1 next to it. */
export function boxDistance(sw: Tile, size: number, t: Tile): number {
    const gap = (p: number, lo: number) => Math.max(lo - p, p - (lo + size - 1), 0);
    return Math.max(gap(t.x, sw.x), gap(t.z, sw.z));
}

/** Which way a wave from a [size] square at [sw] travels as it crosses [t]. */
export function waveDirection(sw: Tile, size: number, t: Tile): string {
    const sign = (p: number, lo: number) => (p < lo ? -1 : p > lo + size - 1 ? 1 : 0);
    return WAVE_DIR[`${sign(t.x, sw.x)},${sign(t.z, sw.z)}`] ?? "south";
}

/** The glowing symbols around [at]: every other tile within [SYMBOL_RADIUS], [at] itself included. */
export function symbolTiles(at: Tile, walkable: (t: Tile) => boolean): Tile[] {
    const tiles: Tile[] = [];
    for (let dx = -SYMBOL_RADIUS; dx <= SYMBOL_RADIUS; dx++)
        for (let dz = -SYMBOL_RADIUS; dz <= SYMBOL_RADIUS; dz++) {
            if ((dx + dz) % 2 !== 0) continue;
            const t = translate(at, dx, dz);
            if (walkable(t)) tiles.push(t);
        }
    return tiles;
}

export interface HueyWorld {
    walkable: (t: Tile) => boolean;
}

export class Body {
    readonly npc: SimNpc;
    dead = false;

    constructor(
        readonly index: number,
        readonly cave: Cave,
    ) {
        this.npc = new SimNpc("npc.huey_body_part", cave.body, BODY_HITPOINTS);
    }

    get part(): string {
        return `cave${this.index}`;
    }
}

export type TailState = "rising" | "out" | "sinking";

export class Tail {
    readonly npc: SimNpc;
    state: TailState = "rising";
    broken = false;
    /** Tick its current state started. */
    since: number;

    constructor(
        public side: Side,
        at: number,
    ) {
        this.npc = new SimNpc("npc.huey_tail", TAIL_TILES[side], TAIL_HITPOINTS);
        this.since = at;
    }

    get targetable(): boolean {
        return this.state === "out" && !this.broken;
    }
}

/**
 * The Hueycoatl, solo: five body parts in the pocket below the summit (they never attack), the head at the summit until
 * half health, the tail (damage-capped, swapping sides with a shockwave slam) while she shields, then the head again
 * with faster attacks and a wave every 25 ticks. Throughout she alternates glowing symbols and prayer-coloured rain fire.
 * Engine-neutral: the region draws the parts, rolls your hits on them and calls [bodyHit]/[headHit]/[tailHit].
 */
export class HueyFight {
    readonly head = new SimNpc("npc.huey_head", HEAD_TILE, HEAD_HITPOINTS);
    readonly bodies: Body[] = CAVES.map((cave, i) => new Body(i, cave));
    tail: Tail | null = null;
    phase: Phase = "body";
    ticks = 0;
    started = false;
    nextAttack = FIRST_ATTACK;
    /** Next head attack is rain fire (else symbols). */
    private rainNext = false;
    barrierOpen = false;
    shielding = false;
    wave: Wave | null = null;
    nextWave = -1;
    readonly symbols = new Map<string, SimLoc>();
    private readonly later: { at: number; run: () => void }[] = [];
    killedAt = -1;
    /** Practice score. */
    rains = 0;
    prayed = 0;
    symbolHits = 0;
    waveHits = 0;
    waveDamage = 0;

    constructor(
        readonly fx: Fx,
        readonly player: SimPlayer,
        readonly world: HueyWorld,
    ) {}

    get dead(): boolean {
        return this.killedAt >= 0;
    }

    /** Practice: starts the fight at a later phase, as if the earlier ones were just cleared. */
    skipTo(phase: Phase) {
        if (phase === "body") return;
        for (const body of this.bodies) {
            body.npc.hp = 0;
            body.dead = true;
        }
        this.phase = "head";
        this.barrierOpen = true;
        if (phase === "head") return;
        this.head.hp = SHIELD_AT;
        this.shield();
        if (phase === "tail") return;
        const tail = this.tail!;
        tail.state = "out";
        this.breakTail(tail);
    }

    get speed(): number {
        return this.phase === "final" ? FINAL_ATTACK_EVERY : ATTACK_EVERY;
    }

    /** Whether the head can be clicked: not before the summit opens. */
    get headTargetable(): boolean {
        return this.phase !== "body" && !this.dead;
    }

    get shielded(): boolean {
        return this.phase === "tail";
    }

    private after(ticks: number, run: () => void) {
        this.later.push({ at: this.ticks + ticks, run });
    }

    tick(): HeadAttack[] {
        this.ticks++;
        const attacks: HeadAttack[] = [];
        if (!this.started) {
            this.start();
            return attacks;
        }
        for (const job of this.later.filter((j) => j.at <= this.ticks)) {
            this.later.splice(this.later.indexOf(job), 1);
            if (!this.dead) job.run();
        }
        if (this.dead) return attacks;
        this.rollWave();
        this.tailTick();
        if (!this.head.alive) {
            this.die();
            return attacks;
        }
        if (this.ticks >= this.nextAttack && !this.shielding) {
            this.nextAttack = this.ticks + this.speed;
            attacks.push(this.rainNext ? this.rain() : this.castSymbols());
            this.rainNext = !this.rainNext;
        }
        return attacks;
    }

    private start() {
        this.started = true;
        for (const body of this.bodies) this.fx.animLoc(body.part, body.cave.diag ? "seq.huey_body_spawn_diag" : "seq.huey_body_spawn");
        this.fx.anim(this.head, "seq.huey_awaken");
        this.fx.message("The Hueycoatl's body coils out of the caves. Break all five parts to clear the way to the summit.", "ff981f");
    }

    /** Your hit on a body part; returns what it took. */
    bodyHit(body: Body, damage: number): number {
        if (body.dead || this.phase !== "body") return 0;
        const dealt = Math.min(body.npc.hp, Math.max(0, damage));
        body.npc.hp -= dealt;
        if (body.npc.hp <= 0) this.breakBody(body);
        return dealt;
    }

    private breakBody(body: Body) {
        body.dead = true;
        this.fx.animLoc(body.part, body.cave.diag ? "seq.huey_body_death_diag" : "seq.huey_body_death");
        const left = this.bodies.filter((b) => !b.dead).length;
        if (left > 0) {
            this.fx.animLoc("barrier", "seq.huey_p2_barrier_damage_01");
            this.fx.message(`A body part breaks. ${left} left.`, "ff981f");
            return;
        }
        this.phase = "head";
        this.fx.message("The Hueycoatl pulls her body back up the mountain. The way to the summit is open!", "ff981f");
        this.fx.animLoc("barrier", "seq.huey_p2_barrier_transition_start");
        this.after(BARRIER_START, () => this.fx.animLoc("barrier", "seq.huey_p2_barrier_transition_end"));
        this.after(BARRIER_START + BARRIER_END, () => {
            this.barrierOpen = true;
            this.fx.partModel("barrier", "loc.huey_p2_barrier_retracted");
        });
    }

    /** Your hit on the head; returns what it took (nothing while she shields). */
    headHit(damage: number): number {
        if (!this.headTargetable || this.shielded) return 0;
        const dealt = Math.min(this.head.hp, Math.max(0, damage));
        this.head.hp -= dealt;
        if (this.phase === "head" && this.head.hp > 0 && this.head.hp <= SHIELD_AT) this.shield();
        return dealt;
    }

    private shield() {
        this.phase = "tail";
        this.shielding = true;
        this.fx.anim(this.head, "seq.huey_shield_activation");
        this.fx.message("The Hueycoatl shields herself! Her tail rises from the western cave: break it.", "ff981f");
        this.after(SHIELD_TICKS, () => (this.shielding = false));
        this.tail = new Tail(FIRST_SIDE, this.ticks);
        this.rise(this.tail);
    }

    /** Your hit on the tail: capped at 4, or at 9 with a miss still chipping 1 when crush is your best attack bonus. */
    tailHit(damage: number, crushBest: boolean): number {
        const tail = this.tail;
        if (!tail || !tail.targetable) return 0;
        const capped = Math.max(0, Math.min(damage, crushBest ? TAIL_CRUSH_CAP : TAIL_CAP));
        const dealt = Math.min(tail.npc.hp, crushBest ? Math.max(1, capped) : capped);
        tail.npc.hp -= dealt;
        if (tail.npc.hp <= 0) this.breakTail(tail);
        return dealt;
    }

    private breakTail(tail: Tail) {
        tail.broken = true;
        tail.npc.hp = 0;
        this.phase = "final";
        this.fx.anim(tail.npc, "seq.npc_huey_tail_break_01");
        this.fx.anim(this.head, "seq.huey_idle");
        this.fx.message("The tail breaks and her shield drops! She makes her final stand.", "ff981f");
        this.nextWave = this.ticks + FINAL_WAVE_EVERY;
        this.nextAttack = Math.min(this.nextAttack, this.ticks + FINAL_ATTACK_EVERY);
    }

    private rise(tail: Tail) {
        tail.state = "rising";
        tail.since = this.ticks;
        this.fx.anim(tail.npc, "seq.npc_huey_tail_appear_01");
    }

    private tailTick() {
        const tail = this.tail;
        if (!tail) return;
        const age = this.ticks - tail.since;
        if (tail.broken) {
            if (this.phase === "final" && this.ticks >= this.nextWave) {
                this.nextWave = this.ticks + FINAL_WAVE_EVERY;
                this.fx.anim(tail.npc, "seq.npc_huey_tail_appear_01");
                this.after(TAIL_SLAM, () => this.slam(tail));
            }
            return;
        }
        if (tail.state === "rising") {
            if (age === TAIL_SLAM) this.slam(tail);
            if (age >= TAIL_RISE) {
                tail.state = "out";
                tail.since = this.ticks;
            }
        } else if (tail.state === "out") {
            if (age >= TAIL_SWAP_EVERY - TAIL_SINK - TAIL_RISE) {
                tail.state = "sinking";
                tail.since = this.ticks;
                this.fx.anim(tail.npc, "seq.npc_huey_tail_disappear_01");
            }
        } else if (age >= TAIL_SINK) {
            tail.side = tail.side === "west" ? "east" : "west";
            tail.npc.tile = TAIL_TILES[tail.side];
            this.rise(tail);
        }
    }

    private slam(tail: Tail) {
        this.wave = { from: TAIL_TILES[tail.side], radius: 0, struck: false };
        this.fx.message("The tail slams the ground!", "ff3045");
    }

    private rollWave() {
        const wave = this.wave;
        if (!wave) return;
        wave.radius++;
        if (wave.radius > WAVE_RADIUS) {
            this.wave = null;
            return;
        }
        const r = wave.radius;
        for (let x = wave.from.x - r; x <= wave.from.x + TAIL_SIZE - 1 + r; x++)
            for (let z = wave.from.z - r; z <= wave.from.z + TAIL_SIZE - 1 + r; z++) {
                const t = { x, z };
                if (boxDistance(wave.from, TAIL_SIZE, t) !== r || !this.world.walkable(t)) continue;
                const dir = waveDirection(wave.from, TAIL_SIZE, t);
                this.fx.spot(`spotanim.vfx_huey_tail_slam_shockwave_${dir}`, t);
            }
        const p = this.player.tile;
        if (boxDistance(wave.from, TAIL_SIZE, p) === r && !SAFESPOTS.some((s) => sameTile(s, p))) {
            const damage = this.fx.roll(WAVE_HIT);
            this.fx.spot(`spotanim.vfx_huey_tail_slam_shockwave_impact_${waveDirection(wave.from, TAIL_SIZE, p)}`, this.player);
            this.fx.hazard(this.player, damage, 0, "Tail shockwave");
            this.waveHits++;
            this.waveDamage += damage;
        }
    }

    private rain(): HeadAttack {
        const style = this.fx.random.pick(STYLES);
        this.fx.anim(this.head, this.shielded ? SHIELD_ATTACK[style] : HEAD_ATTACK[style]);
        this.fx.spot(RAIN_LAUNCH[style], translate(HEAD_TILE, 3, 3), 500);
        this.fx.projectile(this.head, this.player, RAIN_PROJECTILE[style], RAIN_FLIGHT, { start: 700, end: 60 });
        this.after(RAIN_FLIGHT, () => {
            const prayed = this.player.protects(PROTECTION[style]);
            this.rains++;
            if (prayed) this.prayed++;
            this.fx.spot(RAIN_IMPACT[style], this.player);
            this.fx.hazard(this.player, this.fx.roll(prayed ? RAIN_PRAYED : RAIN_HIT), 0, "Rain", PROTECTION[style]);
        });
        return { kind: "rain", style };
    }

    private castSymbols(): HeadAttack {
        this.fx.anim(this.head, "seq.huey_screech");
        const tiles = symbolTiles(this.player.tile, this.world.walkable).filter((t) => !this.symbols.has(tileKey(t)));
        const locs = tiles.map((t) => {
            const loc = this.fx.addLoc("loc.huey_attack_tiles_loc", t);
            this.symbols.set(tileKey(t), loc);
            return loc;
        });
        this.after(SYMBOL_STRIKE, () => {
            let struck = false;
            for (const loc of locs) {
                this.fx.spot("spotanim.vfx_hueycoatl_prayer_02", loc.tile);
                this.fx.delLoc(loc);
                this.symbols.delete(tileKey(loc.tile));
                if (sameTile(loc.tile, this.player.tile)) struck = true;
            }
            if (struck) {
                this.symbolHits++;
                this.fx.hazard(this.player, this.fx.roll(SYMBOL_HIT), 0, "Body symbols");
            }
        });
        return { kind: "symbols", tiles };
    }

    private die() {
        this.killedAt = this.ticks;
        this.wave = null;
        this.fx.anim(this.head, "seq.huey_knockout");
        for (const loc of this.symbols.values()) this.fx.delLoc(loc);
        this.symbols.clear();
        this.fx.message("The Hueycoatl is knocked out!", "00ff00");
    }

    /** Edge distance from the head to you. */
    headDistance(): number {
        return boxDistance(HEAD_TILE, HEAD_SIZE, this.player.tile);
    }

    /** Whether [t] is under the barrier while it's still closed. */
    static underBarrier(t: Tile): boolean {
        const b = BARRIER;
        return t.x >= b.at.x && t.x < b.at.x + b.width && t.z >= b.at.z && t.z < b.at.z + b.height;
    }

    /** Body parts still standing. */
    get bodiesLeft(): number {
        return this.bodies.filter((b) => !b.dead).length;
    }
}
