import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";

/**
 * The Crystalline and Corrupted Hunllef (The Gauntlet's boss room, a 12x12 arena): a stationary 5x5
 * that throws 4 ranged then 4 magic attacks (one magic in four may turn your prayers off), prays
 * against the style that hit it 6 times off its prayer, tramples you if you stand under it, summons
 * tornadoes, and lights the floor in patterns that speed up as it loses hitpoints. Port of the lab
 * server's content/minigames/gauntlet/hunllef checked against the wiki (Crystalline Hunllef,
 * Corrupted Hunllef, The Gauntlet/Strategies); where they differ the wiki wins. Tiles are region-local
 * (plane 1), x east and z north.
 */

export type Mode = "normal" | "corrupted";

export type AttackStyle = "ranged" | "magic";

export type Protection = "melee" | "ranged" | "magic";

export const SIZE = 5;
export const ARENA = 12;
/** The arena's south-west floor tile in the boss room template. */
export const ARENA_ORIGIN = tile(50, 50);
export const HOME = translate(ARENA_ORIGIN, 4, 4);
/** Where the player steps in through the northern barrier (server). */
export const PLAYER_START = tile(56, 61);

export interface ModeRules {
    readonly name: string;
    readonly hitpoints: number;
    /** Tornadoes on top of the stage number (corrupted: 2, 3, 4). */
    readonly tornadoBonus: number;
    readonly suffix: "" | "_hm";
}

export const MODES: Record<Mode, ModeRules> = {
    normal: { name: "Crystalline Hunllef", hitpoints: 600, tornadoBonus: 0, suffix: "" },
    corrupted: { name: "Corrupted Hunllef", hitpoints: 1000, tornadoBonus: 1, suffix: "_hm" },
};

export const ATTACK_RATE = 5;
export const ATTACKS_PER_STYLE = 4;
export const OFF_PRAYER_SWITCH = 6;
/** The animation before a style switch plays 2 ticks after the 4th attack (server). */
export const TRANSITION_DELAY = 2;
export const FIRST_ATTACK = 5;
export const PROJECTILE_TICKS = 2;
/** Its projectiles leave its mouth and land on your chest, in cache units above the floor (server). */
export const PROJECTILE_HEIGHTS = { start: 214, end: 124, delay: 19, angle: 18 } as const;
export const STOMP_DELAY = 2;
/** Magic style: magic 3 to prayer-disable 1, the disable no more than once in 20 ticks (server). */
export const DISABLE_CHANCE = 4;
export const DISABLE_COOLDOWN = 20;
export const TORNADO_EVERY = { min: 8, max: 11 } as const;
export const TORNADO_DELAY = 3;
export const TORNADO_LIFETIME = 20;
export const TORNADO_SAFE = 2;
export const FLOOR_FIRST = 7;
export const FLOOR_DAMAGE = { min: 10, max: 20 } as const;

/**
 * Max hits by the sum of crystal armour tiers worn (0-9), from the wiki's tables at 0, 3, 6 and 9 and
 * straight lines between (server). Unprayed normal-mode hits are the server's (the wiki says "50+").
 */
const TABLES = {
    normal: { prayed: [12, 10, 8, 6], unprayed: [51, 41, 34, 26], tornadoMin: [10, 10, 7, 5], tornadoMax: [20, 16, 13, 10] },
    corrupted: { prayed: [16, 13, 10, 8], unprayed: [68, 55, 45, 35], tornadoMin: [15, 15, 10, 7], tornadoMax: [30, 25, 20, 15] },
} as const;

function byTiers(anchors: readonly number[], tiers: number): number {
    const t = Math.max(0, Math.min(9, tiers));
    const segment = Math.min(Math.floor(t / 3), 2);
    const from = anchors[segment];
    const to = anchors[segment + 1];
    return Math.round(from + ((to - from) * (t - segment * 3)) / 3);
}

export function maxHit(mode: Mode, tiers: number, prayed: boolean): number {
    return byTiers(prayed ? TABLES[mode].prayed : TABLES[mode].unprayed, tiers);
}

export function tornadoDamage(mode: Mode, tiers: number): { min: number; max: number } {
    return { min: byTiers(TABLES[mode].tornadoMin, tiers), max: byTiers(TABLES[mode].tornadoMax, tiers) };
}

export type Stage = 1 | 2 | 3;

/** Wiki (Corrupted Hunllef): 1000-667 stage 1, 666-333 stage 2, 332 and below stage 3. */
export function stageFor(hp: number, max: number): Stage {
    return hp > Math.floor((max * 2) / 3) ? 1 : hp >= Math.floor(max / 3) ? 2 : 3;
}

/** Floor timings: ticks of warning, then ticks the tiles burn (server). */
export interface FloorTiming {
    readonly warning: number;
    readonly hit: number;
}

export function floorTiming(mode: Mode, stage: Stage, hp: number, max: number): FloorTiming {
    if (mode === "corrupted") {
        if (stage === 1) return hp / max >= 0.9 ? { warning: 8, hit: 14 } : { warning: 7, hit: 12 };
        return stage === 2 ? { warning: 5, hit: 10 } : { warning: 3, hit: 6 };
    }
    return stage === 1 ? { warning: 9, hit: 12 } : stage === 2 ? { warning: 6, hit: 11 } : { warning: 4, hit: 8 };
}

/** Arena tiles (0-11 each way) as "x,z" keys. */
type Pattern = readonly string[];

function rect(x: number, z: number, width: number, height: number): string[] {
    const out: string[] = [];
    for (let dx = 0; dx < width; dx++) for (let dz = 0; dz < height; dz++) out.push(`${x + dx},${z + dz}`);
    return out;
}

function ring(width: number): string[] {
    const out: string[] = [];
    for (let x = 0; x < ARENA; x++)
        for (let z = 0; z < ARENA; z++) if (Math.min(x, z, ARENA - 1 - x, ARENA - 1 - z) < width) out.push(`${x},${z}`);
    return out;
}

const QUADRANTS = [rect(0, 0, 6, 6), rect(6, 0, 6, 6), rect(0, 6, 6, 6), rect(6, 6, 6, 6)];
const OFFSET_SQUARES = [rect(2, 2, 6, 6), rect(4, 2, 6, 6), rect(2, 4, 6, 6), rect(4, 4, 6, 6)];

/** The server's three pattern sets, one per stage; stage 3 never burns the wiki's 8 safe tiles (SAFE_TILES). */
export const PATTERNS: Record<Stage, readonly Pattern[]> = {
    1: [...QUADRANTS, ...OFFSET_SQUARES],
    2: [
        ...OFFSET_SQUARES,
        rect(0, 8, 12, 4),
        rect(0, 0, 12, 4),
        rect(0, 0, 4, 12),
        rect(8, 0, 4, 12),
        [...rect(0, 0, 12, 3), ...rect(0, 9, 12, 3)],
        [...rect(0, 0, 3, 12), ...rect(9, 0, 3, 12)],
    ],
    3: [
        [...rect(0, 0, 4, 4), ...rect(8, 0, 4, 4), ...rect(0, 8, 4, 4), ...rect(8, 8, 4, 4)],
        [...rect(0, 0, 3, 3), ...rect(9, 0, 3, 3), ...rect(0, 9, 3, 3), ...rect(9, 9, 3, 3), ...rect(4, 4, 4, 4)],
        [...rect(1, 1, 4, 4), ...rect(7, 1, 4, 4), ...rect(1, 7, 4, 4), ...rect(7, 7, 4, 4)],
        ring(2),
        rect(3, 3, 6, 6),
    ],
};

/** Wiki (The Gauntlet/Strategies): these never turn orange below a third of its hitpoints, two at each arm of a cross. */
export const SAFE_TILES: readonly string[] = ["5,9", "6,9", "2,5", "2,6", "9,5", "9,6", "5,2", "6,2"];

/** The arena's outer ring, where tornadoes appear. */
export const OUTER_RING: readonly string[] = ring(1);

export const toArena = (t: Tile) => `${t.x - ARENA_ORIGIN.x},${t.z - ARENA_ORIGIN.z}`;
export const fromArena = (key: string): Tile => {
    const [x, z] = key.split(",").map(Number);
    return translate(ARENA_ORIGIN, x, z);
};

export function inArena(t: Tile): boolean {
    return t.x >= ARENA_ORIGIN.x && t.x < ARENA_ORIGIN.x + ARENA && t.z >= ARENA_ORIGIN.z && t.z < ARENA_ORIGIN.z + ARENA;
}

export function under(sw: Tile, t: Tile): boolean {
    return t.x >= sw.x && t.x < sw.x + SIZE && t.z >= sw.z && t.z < sw.z + SIZE;
}

export interface Floor {
    readonly tiles: Pattern;
    state: "warning" | "hit";
    step: number;
    readonly timing: FloorTiming;
}

export interface Tornado {
    readonly id: number;
    tile: Tile;
    readonly until: number;
    /** Holds it still for one tick (the tick it appears). */
    paused: boolean;
}

export const MESSAGES = {
    disabled: "Your prayers have been disabled!",
    stomp: "You're trampled beneath the Hunllef.",
} as const;

/** Rolls one of its attacks against the player: accuracy then 0..max, as the engine does. */
export type AttackRoll = (style: AttackStyle | "typeless", max: number) => number;

export class HunllefFight {
    readonly boss: SimNpc;
    readonly rules: ModeRules;
    ticks = 0;
    style: AttackStyle = "ranged";
    /** Any of the three to begin with (wiki: check which on entering the Gauntlet). */
    protect: Protection;
    offPrayer = 0;
    floor: Floor | null = null;
    readonly tornadoes: Tornado[] = [];
    /** Drills turn these off to leave one mechanic. */
    floorOn = true;
    tornadoesOn = true;

    private cycle = 0;
    private readyAt = FIRST_ATTACK;
    private sinceTornado = 0;
    private tornadoAt: number;
    private disableReadyAt = 0;
    private floorAt = FLOOR_FIRST;
    private lastPattern: Pattern | null = null;
    private nextId = 1;
    private deadAt = -1;

    constructor(
        private readonly fx: Fx,
        readonly mode: Mode,
        private readonly player: SimPlayer,
        /** The sum of crystal armour tiers the player wears now (0-9). */
        private readonly tiers: () => number,
        private readonly roll: AttackRoll,
    ) {
        this.rules = MODES[mode];
        this.boss = new SimNpc(`npc.crystal_hunllef_melee${this.rules.suffix}`, HOME, this.rules.hitpoints);
        this.tornadoAt = fx.roll(TORNADO_EVERY);
        this.protect = fx.random.pick(["melee", "ranged", "magic"] as const);
    }

    get dead(): boolean {
        return this.deadAt >= 0;
    }

    get stage(): Stage {
        return stageFor(this.boss.hp, this.boss.maxHp);
    }

    /** The middle tile of its 5x5, where its projectiles leave from. */
    get centre(): Tile {
        return translate(this.boss.tile, (SIZE - 1) / 2, (SIZE - 1) / 2);
    }

    /** Attacks it has thrown in its current style (0-3). */
    get attacksInStyle(): number {
        return this.cycle;
    }

    tick(): void {
        this.ticks++;
        this.tickFloor();
        this.tickTornadoes();
    }

    /** Its attack turn when due: trample if you're under it, else the next attack of its cycle. */
    attack(): boolean {
        if (this.dead || this.ticks < this.readyAt) return false;
        this.readyAt = this.ticks + ATTACK_RATE;
        if (under(this.boss.tile, this.player.tile)) {
            this.stomp();
            return true;
        }
        if (this.tornadoesOn && this.sinceTornado >= this.tornadoAt && this.cycle < ATTACKS_PER_STYLE - 1) {
            this.summonTornadoes();
        } else if (this.style === "ranged") {
            this.ranged();
        } else if (this.ticks >= this.disableReadyAt && this.fx.random.nextInt(DISABLE_CHANCE) === 0) {
            this.disablePrayers();
        } else {
            this.magic();
        }
        this.advance();
        return true;
    }

    /**
     * The player's hit in [style]; returns the damage it takes. Hits in the style it prays against do
     * nothing; the 6th off-prayer hit (zeros count) still lands but makes it pray against that style.
     */
    hitBoss(rolled: number, style: Protection): number {
        if (this.dead) return 0;
        if (style === this.protect) return 0;
        if (++this.offPrayer >= OFF_PRAYER_SWITCH) {
            this.protect = style;
            this.offPrayer = 0;
        }
        const dealt = Math.min(this.boss.hp, Math.max(0, rolled));
        this.boss.hp -= dealt;
        if (this.boss.hp <= 0) this.die();
        return dealt;
    }

    private die(): void {
        this.deadAt = this.ticks;
        this.floor = null;
        this.tornadoes.length = 0;
        this.fx.anim(this.boss, "seq.hunllef_death_part_a");
        this.fx.later(3, () => this.fx.anim(this.boss, "seq.hunllef_death_part_b"));
    }

    private advance(): void {
        this.sinceTornado++;
        if (++this.cycle < ATTACKS_PER_STYLE) return;
        this.cycle = 0;
        this.style = this.style === "ranged" ? "magic" : "ranged";
        const style = this.style;
        this.fx.later(TRANSITION_DELAY, () => {
            if (!this.dead) this.fx.anim(this.boss, style === "magic" ? "seq.hunllef_attack_transition_magic" : "seq.hunllef_attack_transition_ranged");
        });
    }

    /** Ranged and magic: protection counts when it attacks, the hit lands as the projectile arrives. */
    private standard(style: AttackStyle, spot: string, impact?: string): number {
        const prayed = this.player.protects(style === "ranged" ? "missiles" : "magic");
        const damage = this.roll(style, maxHit(this.mode, this.tiers(), prayed));
        this.fx.anim(this.boss, "seq.hunllef_attack_ranged");
        this.fx.sound(style === "ranged" ? "synth.sote_hunleff_ranged" : "synth.sote_hunleff_magic", this.boss);
        this.fx.projectile(this.centre, this.player, spot + this.rules.suffix, PROJECTILE_TICKS, PROJECTILE_HEIGHTS);
        this.fx.hazard(this.player, damage, PROJECTILE_TICKS, style === "ranged" ? "Ranged attacks" : "Magic attacks", style === "ranged" ? "missiles" : "magic");
        if (impact) this.fx.later(PROJECTILE_TICKS, () => this.fx.spot(impact + this.rules.suffix, this.player, 124));
        return damage;
    }

    private ranged(): void {
        this.standard("ranged", "spotanim.crystal_hunllef_range_travel");
    }

    private magic(): void {
        this.standard("magic", "spotanim.crystal_hunllef_magic_travel", "spotanim.crystal_hunllef_magic_impact");
    }

    /** A magic attack in its own colour that turns every prayer off when it lands, hit or miss. */
    private disablePrayers(): void {
        this.disableReadyAt = this.ticks + DISABLE_COOLDOWN;
        this.standard("magic", "spotanim.crystal_hunllef_prayer_travel", "spotanim.crystal_hunllef_prayer_impact");
        this.fx.later(PROJECTILE_TICKS, () => {
            if (this.dead) return;
            this.player.overhead = null;
            this.player.prayerLockTicks = Math.max(this.player.prayerLockTicks, 1);
            this.fx.message(MESSAGES.disabled, "ef1020");
        });
    }

    private stomp(): void {
        this.fx.anim(this.boss, "seq.hunllef_attack_melee");
        this.fx.message(MESSAGES.stomp);
        this.fx.hazard(this.player, this.roll("typeless", maxHit(this.mode, this.tiers(), false)), STOMP_DELAY, "Stomp");
    }

    /** Its next attack that can be a tornado summon is one. */
    tornadoesSoon(): void {
        this.tornadoAt = 0;
    }

    private summonTornadoes(): void {
        this.sinceTornado = 0;
        this.tornadoAt = this.fx.roll(TORNADO_EVERY);
        this.fx.anim(this.boss, "seq.hunllef_attack_special");
        const count = this.stage + this.rules.tornadoBonus;
        this.fx.later(TORNADO_DELAY, () => {
            if (this.dead) return;
            const edge = OUTER_RING.map(fromArena).filter((t) => chebyshev(t, this.player.tile) > TORNADO_SAFE);
            for (let i = 0; i < count && edge.length; i++) {
                const at = edge.splice(this.fx.random.nextInt(edge.length), 1)[0];
                // Paused so it doesn't move on the tick it appears.
                this.tornadoes.push({ id: this.nextId++, tile: at, until: this.ticks + TORNADO_LIFETIME, paused: true });
            }
        });
    }

    /** Each tick a tornado on your tile hits you (wiki: every tick); otherwise it moves a tile at you, diagonals too. */
    private tickTornadoes(): void {
        for (const tornado of [...this.tornadoes]) {
            if (this.ticks >= tornado.until || !this.player.alive) {
                this.tornadoes.splice(this.tornadoes.indexOf(tornado), 1);
                continue;
            }
            if (tornado.paused) {
                tornado.paused = false;
                continue;
            }
            if (sameTile(tornado.tile, this.player.tile)) {
                this.fx.spot(`spotanim.crystal_hunllef_crystals_hit${this.rules.suffix}`, this.player);
                this.fx.hazard(this.player, this.fx.roll(tornadoDamage(this.mode, this.tiers())), 1, "Tornadoes");
                continue;
            }
            tornado.tile = translate(tornado.tile, Math.sign(this.player.tile.x - tornado.tile.x), Math.sign(this.player.tile.z - tornado.tile.z));
        }
    }

    /** Burning tiles: a new pattern (never the same twice running) warns, burns, then the next one starts. */
    private tickFloor(): void {
        if (this.dead || !this.floorOn) return;
        if (!this.floor) {
            if (this.ticks >= this.floorAt) this.newPattern();
            return;
        }
        const floor = this.floor;
        floor.step++;
        if (floor.step === floor.timing.warning) floor.state = "hit";
        if (floor.step >= floor.timing.warning && floor.tiles.includes(toArena(this.player.tile))) {
            this.fx.hazard(this.player, this.fx.roll(FLOOR_DAMAGE), 1, "Floor tiles");
        }
        if (floor.step >= floor.timing.warning + floor.timing.hit) this.newPattern();
    }

    private newPattern(): void {
        const stage = this.stage;
        const options = PATTERNS[stage].filter((p) => p !== this.lastPattern);
        const tiles = this.fx.random.pick(options);
        this.lastPattern = tiles;
        this.floor = { tiles, state: "warning", step: 0, timing: floorTiming(this.mode, stage, this.boss.hp, this.boss.maxHp) };
    }

    /** Tiles of the current pattern, region-local. */
    floorTiles(): Tile[] {
        return this.floor ? this.floor.tiles.map(fromArena) : [];
    }

    hasTornado(t: Tile): boolean {
        return this.tornadoes.some((x) => sameTile(x.tile, t));
    }

    /** For tests and the page: the key of [t] in the arena grid. */
    static key(t: Tile): string {
        return tileKey(t);
    }
}
