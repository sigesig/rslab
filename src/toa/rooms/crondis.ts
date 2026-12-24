import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx, SimLoc } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile, tile, translate } from "../../core/tile.js";
import { ToaScaling } from "../scaling.js";

/**
 * The Path of Crondis: carry water from four guarded waterfalls to the Palm of Resourcefulness
 * while acid trails, spear walls and crocodiles spill it. Port of crondis/puzzle/*.kt, checked
 * against the wiki. Tiles are region-local (region 15698, plane 0).
 */

export const PALM = tile(30, 30);
export const PALM_SIZE = 5;
export const CONTAINERS: readonly Tile[] = [tile(30, 25), tile(34, 39)];
/** Waterfalls (7x5 locs, south-west tile): south pair, then north pair. */
export const WATERFALLS: readonly Tile[] = [tile(22, 2), tile(36, 2), tile(22, 58), tile(36, 58)];
export const WATERFALL_WIDTH = 7;
export const WATERFALL_DEPTH = 5;
/** Column-trap statues in front of each waterfall (1x2 locs). */
export const STATUES: readonly Tile[] = [tile(25, 7), tile(39, 7), tile(25, 56), tile(39, 56)];
export const ENTRANCE: readonly Tile[] = [tile(46, 31), tile(46, 32), tile(46, 33)];
export const EXIT: readonly Tile[] = [tile(18, 31), tile(18, 32), tile(18, 33)];

/** Acid bases: trails run from the next tile up to [ACID_LENGTH] tiles away from the waterfall. */
const ACID_BASES: readonly { base: Tile; north: boolean }[] = [
    { base: tile(37, 55), north: false },
    { base: tile(23, 55), north: false },
    { base: tile(37, 9), north: true },
    { base: tile(23, 9), north: true },
];
/** Spear rows (south-west of each wall pair): north-west, north-east, south-west, south-east. */
export const SPEAR_ROWS: readonly Tile[] = [tile(21, 45), tile(35, 45), tile(21, 10), tile(35, 10)];
export const SPEARS_PER_WALL = 5;

export interface CrocSide {
    readonly spawns: readonly Tile[];
    /** Wall pieces the crocodiles break through: tile and loc angle (0 west, 1 north, 2 east, 3 south). */
    readonly walls: readonly { at: Tile; angle: number }[];
}
export const CROC_SIDES: readonly CrocSide[] = [
    {
        spawns: [tile(42, 26), tile(21, 37), tile(42, 37), tile(21, 26)],
        walls: [
            { at: tile(46, 25), angle: 0 },
            { at: tile(44, 23), angle: 1 },
        ],
    },
    {
        spawns: [tile(21, 26), tile(42, 37), tile(21, 37), tile(42, 26)],
        walls: [
            { at: tile(18, 25), angle: 2 },
            { at: tile(20, 23), angle: 1 },
        ],
    },
    {
        spawns: [tile(21, 37), tile(42, 26), tile(21, 26), tile(42, 37)],
        walls: [
            { at: tile(18, 39), angle: 2 },
            { at: tile(19, 41), angle: 3 },
        ],
    },
];

export const CONTAINER_FULL = 100;
const WATER_FIRST_PLAYER = 175;
const WATER_PER_EXTRA_PLAYER = 125;
const BASE_REFILL_TICKS = 128;
const REFILL_TICKS_PER_PLAYER = 18;
export const FINAL_STAGE = 4;
const PALM_SEGMENTS = 120;

const HAZARD_DAMAGE = 4;
const HAZARD_SPREAD = 8;
const DEFENCE_DRAIN = 6;
const AGILITY_DRAIN = 3;
const PRAYER_DRAIN = 2;
const SMALL_SPILL_CHANCE = 20;
const SMALL_SPILL_PERCENT = 16;

const ACID_INTERVAL = 5;
const ACID_COLUMNS = 5;
const ACID_TRAILS = range(2, 3);
const ORB_TICKS = 3;
const TRAIL_DELAY = 2;
const TRAIL_TICKS = 6;
export const ACID_LENGTH = 10;
/** Client cycles (20 ms) between one trail tile's splash and the next. */
const SPLASH_CYCLES = 10;
const ACID_COOLDOWN = 2;

const SPEAR_CYCLE = 10;
const SPEAR_OUT = 3;
const SPEAR_IDLE = 6;
const MOUTH_IDLE = 7;
const DANGER_FROM = 4;
const DANGER_TO = 6;
const SPEAR_COOLDOWN = 3;
/** First tick each spear fires, per row: west wall's five, then the east wall's. */
const FIRST: readonly (readonly number[])[] = [
    [2, 4, 6, 8, 10, 2, 4, 6, 8, 10],
    [4, 7, 10, 13, 16, 4, 7, 10, 13, 16],
    [4, 3, 3, 2, 2, 4, 4, 3, 3, 2],
    [3, 4, 5, 6, 7, 7, 6, 5, 4, 3],
];

const WAVE_GAP = range(46, 50);
const WAKE_TICKS = 4;
const MAX_ALIVE = 8;
export const CROC_SIZE = 2;
export const CROC_HITPOINTS = 30;
export const CROC_ATTACK_RATE = 7;
/** Crocodiles crawl: one tile every other tick. */
const CRAWL_EVERY = 2;
const AGGRO_RANGE = 3;
const PALM_BITE = range(2, 5);
const BITE_DAMAGE = 18;
const BITE_PER_HAZARD = 3;
const BITE_MAX = 36;
const HAZARD_WINDOW = 50;
const BITE_PRAYER_DRAIN = 12;
const BITE_LOW_WATER = 15;
const BITE_LOW_LOSS = 10;

export const MESSAGES = {
    started: "Challenge started: Path of Crondis",
    complete: "Challenge complete: Path of Crondis",
    noNeed: "You don't need a container right now.",
    alreadyHave: "You already have a container.",
    noSpace: "You do not have enough space to pick this up.",
    nothingToFill: "You don't have anything to fill.",
    full: "Your container is full.",
    fill: "You fill your container.",
    dry: "It's empty.",
    noNeedFill: "You don't need to do that right now.",
    drink: "While you're there, you take a drink of refreshing water!",
    nothingToWater: "You have nothing to water the palm with.",
    waterSmall: "You empty a small amount of water onto the palm.",
    waterSome: "You empty a reasonable amount of water onto the palm.",
    waterLots: "You empty a lot of water onto the palm!",
    spill: "Water spills out of your container.",
    alreadyEmpty: "It's already empty.",
    emptied: "You empty your water container.",
} as const;

/** The player's inventory as the room needs it: at most one water container and its water. */
export interface CrondisPack {
    hasContainer(): boolean;
    /** Adds an empty container; false when there is no free slot. */
    addContainer(): boolean;
    /** Water in the carried container (0 without one). */
    water(): number;
    setWater(amount: number): void;
    /** Removes every container; returns how many. */
    removeContainers(): number;
}

export interface CrondisHooks {
    /**
     * A crocodile's bite at the player for exactly [damage] when it lands (the engine rolls its
     * accuracy); returns whether it landed.
     */
    bite(croc: SimNpc, damage: number): boolean;
    /** Drains the player's Agility (the sim's own stats don't track it). */
    agility(amount: number): void;
    /** Run energy from the waterfall when below half. */
    drink(): void;
}

export interface Crocodile {
    readonly npc: SimNpc;
    readonly wakeAt: number;
    lastBite: number;
    /** Whether the player hit it (it only fights back at players without a container). */
    provoked: boolean;
    target: "player" | "palm" | null;
}

interface Trail {
    readonly base: Tile;
    readonly north: boolean;
    ticks: number;
}

export type SpearPose = "idle" | "active";

const inside = (t: Tile, at: Tile, w: number, d: number) => t.x >= at.x && t.x < at.x + w && t.z >= at.z && t.z < at.z + d;

export class CrondisPuzzle {
    started = false;
    complete = false;
    ticks = 0;
    /** Water given to the palm. */
    water = 0;
    palmStage = 0;
    readonly crocodiles: Crocodile[] = [];
    readonly side: CrocSide;
    /** Tick each waterfall flows again (dry while above the current tick). */
    readonly dryUntil = WATERFALLS.map(() => 0);

    private elapsed = 0;
    /** The spear clock the last tick ran on (what the walls show until the next tick). */
    private shown = -1;
    private acidCountdown = 0;
    private waveCountdown: number;
    private readonly trails: Trail[] = [];
    private readonly orbs: { loc: SimLoc; expires: number }[] = [];
    private hazardReady = 0;
    private readonly hazardHits: number[] = [];

    constructor(
        private readonly fx: Fx,
        readonly scaling: ToaScaling,
        private readonly player: SimPlayer,
        /** Whether the map lets anything stand on [t]. */
        private readonly floor: (t: Tile) => boolean,
        private readonly pack: CrondisPack,
        private readonly hooks: CrondisHooks,
        private readonly teamSize = 1,
    ) {
        this.side = fx.random.pick(CROC_SIDES);
        this.waveCountdown = this.nextWave();
    }

    get goal(): number {
        return WATER_FIRST_PLAYER + (this.teamSize - 1) * WATER_PER_EXTRA_PLAYER;
    }

    start() {
        if (this.started) return;
        this.started = true;
        this.fx.message(MESSAGES.started);
    }

    tick() {
        this.ticks++;
        if (!this.started || this.complete) return;
        this.tickOrbs();
        this.tickAcid();
        this.tickSpears();
        this.tickWaves();
        for (const croc of [...this.crocodiles]) this.ai(croc);
    }

    private nextWave(): number {
        return this.fx.roll(WAVE_GAP) - 1;
    }

    // ---- containers, waterfalls and the palm

    takeContainer() {
        if (this.complete) return this.fx.message(MESSAGES.noNeed);
        if (this.pack.hasContainer()) return this.fx.message(MESSAGES.alreadyHave);
        if (!this.pack.addContainer()) this.fx.message(MESSAGES.noSpace);
    }

    waterfallDry(index: number): boolean {
        return this.dryUntil[index] > this.ticks;
    }

    /** Fills the container at waterfall [index]; returns whether it filled. */
    fill(index: number): boolean {
        if (this.waterfallDry(index)) {
            this.fx.message(MESSAGES.dry);
            return false;
        }
        if (this.complete) {
            this.fx.message(MESSAGES.noNeedFill);
            return false;
        }
        if (!this.pack.hasContainer()) {
            this.fx.message(MESSAGES.nothingToFill);
            return false;
        }
        if (this.pack.water() >= CONTAINER_FULL) {
            this.fx.message(MESSAGES.full);
            return false;
        }
        this.fx.message(MESSAGES.fill);
        this.pack.setWater(CONTAINER_FULL);
        this.dryUntil[index] = this.ticks + Math.max(1, BASE_REFILL_TICKS - (this.teamSize - 1) * REFILL_TICKS_PER_PLAYER);
        this.hooks.drink();
        return true;
    }

    emptyContainer() {
        if (this.pack.water() <= 0) return this.fx.message(MESSAGES.alreadyEmpty);
        this.pack.setWater(0);
        this.fx.message(MESSAGES.emptied);
    }

    /** Pours the container onto the palm; returns whether there was water to pour. */
    waterPalm(): boolean {
        const water = this.pack.hasContainer() ? this.pack.water() : 0;
        if (water < 1) {
            this.fx.message(MESSAGES.nothingToWater);
            return false;
        }
        this.fx.message(water <= 25 ? MESSAGES.waterSmall : water <= 50 ? MESSAGES.waterSome : MESSAGES.waterLots);
        this.pack.setWater(0);
        if (!this.started || this.complete) return true;
        this.water = Math.min(this.goal, this.water + water);
        const stage = this.stageFor(this.water);
        if (stage !== this.palmStage) {
            this.palmStage = stage;
            if (stage === FINAL_STAGE) this.finish();
        }
        return true;
    }

    private drainPalm(amount: number) {
        if (this.water <= 0) return;
        this.water -= Math.min(amount, this.water);
        const stage = this.stageFor(this.water);
        if (stage < this.palmStage) this.palmStage = stage;
    }

    /** The palm's head bar fill out of 120, as the server draws it. */
    palmFill(water = this.water): number {
        if (water <= 0) return 0;
        return 1 + Math.floor((water * (PALM_SEGMENTS - 1)) / this.goal);
    }

    private stageFor(water: number): number {
        return Math.min(FINAL_STAGE, Math.floor((this.palmFill(water) * FINAL_STAGE) / PALM_SEGMENTS));
    }

    private finish() {
        this.complete = true;
        this.pack.removeContainers();
        for (const croc of this.crocodiles) croc.npc.hp = 0;
        this.crocodiles.length = 0;
        this.trails.length = 0;
        for (const orb of this.orbs) this.fx.delLoc(orb.loc);
        this.orbs.length = 0;
        this.elapsed = 0;
        this.shown = -1;
        this.fx.message(MESSAGES.complete, "00ff00");
    }

    // ---- hazards

    /** A spear or acid hit; [cooldown] ticks pass before the next hazard may hit. */
    private hazardHit(cooldown: number, source: string) {
        if (this.hazardReady > this.ticks) return;
        this.hazardReady = this.ticks + cooldown;
        this.hazardHits.push(this.ticks);
        this.spill();
        this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(HAZARD_DAMAGE, HAZARD_SPREAD)), 0, source);
        this.player.drain("defence", DEFENCE_DRAIN);
        this.player.drain("prayer", PRAYER_DRAIN);
        this.hooks.agility(AGILITY_DRAIN);
    }

    private spill() {
        const water = this.pack.water();
        if (water <= 0) return;
        const left =
            this.fx.random.nextInt(100) < SMALL_SPILL_CHANCE
                ? Math.max(1, water - Math.floor((water * SMALL_SPILL_PERCENT) / 100))
                : Math.floor((water + 1) / 2);
        this.pack.setWater(left);
        this.fx.message(MESSAGES.spill);
    }

    private tickOrbs() {
        for (let i = this.orbs.length - 1; i >= 0; i--) {
            if (this.orbs[i].expires > this.ticks) continue;
            this.fx.delLoc(this.orbs[i].loc);
            this.orbs.splice(i, 1);
        }
    }

    private tickAcid() {
        for (let i = this.trails.length - 1; i >= 0; i--) if (--this.trails[i].ticks <= 0) this.trails.splice(i, 1);
        for (const trail of this.trails) this.checkTrail(trail);
        if (--this.acidCountdown <= 0) {
            this.acidCountdown = ACID_INTERVAL;
            for (const { base, north } of ACID_BASES) this.spawnAcid(base, north);
        }
    }

    private spawnAcid(base: Tile, north: boolean) {
        const columns = this.fx.random.shuffle([...Array(ACID_COLUMNS).keys()]);
        const count = this.fx.roll(ACID_TRAILS);
        for (let i = 0; i < count; i++) {
            const at = translate(base, columns[i], 0);
            this.orbs.push({ loc: this.fx.addLoc("loc.toa_crondis_orb", at), expires: this.ticks + ORB_TICKS });
            this.fx.later(TRAIL_DELAY, () => {
                if (!this.started || this.complete) return;
                this.trails.push({ base: at, north, ticks: TRAIL_TICKS });
                for (let step = 1; step <= ACID_LENGTH; step++)
                    this.fx.spot("spotanim.crondis_column_trap_anim", translate(at, 0, north ? step : -step), 0, SPLASH_CYCLES * step);
            });
        }
    }

    /** Whether trail [trail] burns the tile [step] tiles ahead this tick. */
    private static burns(trail: Trail, step: number): boolean {
        const window = TRAIL_TICKS - (1 + Math.floor((step - 1) / 3));
        return trail.ticks < window && trail.ticks >= window - 2;
    }

    private checkTrail(trail: Trail) {
        const at = this.player.tile;
        if (at.x !== trail.base.x) return;
        const dz = at.z - trail.base.z;
        const ahead = trail.north ? dz : -dz;
        if (ahead < 1 || ahead > ACID_LENGTH) return;
        if (CrondisPuzzle.burns(trail, ahead)) this.hazardHit(ACID_COOLDOWN, "Acid trap");
    }

    /** Tiles an acid trail burns this tick (for the overlay and tests). */
    acidTiles(): Tile[] {
        const out: Tile[] = [];
        for (const trail of this.trails)
            for (let step = 1; step <= ACID_LENGTH; step++)
                if (CrondisPuzzle.burns(trail, step)) out.push(translate(trail.base, 0, trail.north ? step : -step));
        return out;
    }

    /** The spear's tile (west end of its 3-tile reach) on row [row], wall [east], slot [y]. */
    static spearTile(row: number, east: boolean, y: number): Tile {
        return translate(SPEAR_ROWS[row], east ? 4 : 2, y * 2 + (east ? 1 : 0));
    }

    /** The mouth statue's tile for the same spear. */
    static mouthTile(row: number, east: boolean, y: number): Tile {
        return translate(SPEAR_ROWS[row], east ? 7 : 0, y * 2 + (east ? 1 : 0));
    }

    private phase(row: number, east: boolean, y: number, clock = this.shown): number {
        if (!this.started || this.complete || clock < 0) return -1;
        const first = FIRST[row][y + (east ? SPEARS_PER_WALL : 0)];
        return clock < first ? -1 : (clock - first) % SPEAR_CYCLE;
    }

    /** What the statue's mouth is doing (it opens as its spear's cycle begins). */
    mouthPose(row: number, east: boolean, y: number): SpearPose {
        const p = this.phase(row, east, y);
        return p >= 0 && p < MOUTH_IDLE ? "active" : "idle";
    }

    spearPose(row: number, east: boolean, y: number): SpearPose {
        const p = this.phase(row, east, y);
        return p >= SPEAR_OUT && p < SPEAR_IDLE ? "active" : "idle";
    }

    /** Spears out far enough to hit this tick. */
    activeSpears(): Tile[] {
        const out: Tile[] = [];
        for (let row = 0; row < SPEAR_ROWS.length; row++)
            for (const east of [false, true])
                for (let y = 0; y < SPEARS_PER_WALL; y++) {
                    const p = this.phase(row, east, y);
                    if (p >= DANGER_FROM && p <= DANGER_TO) out.push(CrondisPuzzle.spearTile(row, east, y));
                }
        return out;
    }

    private tickSpears() {
        this.shown = this.elapsed++;
        const at = this.player.tile;
        if (this.activeSpears().some((s) => s.z === at.z && at.x >= s.x && at.x <= s.x + 2)) this.hazardHit(SPEAR_COOLDOWN, "Spear trap");
    }

    // ---- crocodiles

    private tickWaves() {
        if (this.waveCountdown-- > 0) return;
        this.waveCountdown = this.nextWave();
        this.spawnWave();
    }

    /** Spawns a wave now (tests); the room does this every 46 to 50 ticks. */
    spawnWave() {
        for (let i = this.crocodiles.length - 1; i >= 0; i--) if (!this.crocodiles[i].npc.alive) this.crocodiles.splice(i, 1);
        if (this.crocodiles.length >= MAX_ALIVE) return;
        const count = Math.min(Math.floor((this.teamSize + 1) / 2), this.side.spawns.length);
        for (let i = 0; i < count; i++)
            this.crocodiles.push({
                npc: new SimNpc("npc.toa_crondis_crocodile", this.side.spawns[i], CROC_HITPOINTS),
                wakeAt: this.ticks + WAKE_TICKS,
                lastBite: -CROC_ATTACK_RATE,
                provoked: false,
                target: null,
            });
    }

    /** The player hit [npc] (a crocodile fights back only at players without a container). */
    provoke(npc: SimNpc) {
        const croc = this.crocodiles.find((c) => c.npc === npc);
        if (croc) croc.provoked = true;
    }

    /** Bite damage at the player: 18, plus 3 for each hazard in the last 30 seconds, up to 36. */
    biteDamage(): number {
        while (this.hazardHits.length && this.hazardHits[0] <= this.ticks - HAZARD_WINDOW) this.hazardHits.shift();
        const damage = Math.min(BITE_MAX, BITE_DAMAGE + BITE_PER_HAZARD * this.hazardHits.length);
        return this.player.protects("melee") ? this.scaling.prayed(damage, 1 / 3) : damage;
    }

    private gap(c: Tile, at: Tile, size: number): number {
        const dx = Math.max(0, at.x - (c.x + CROC_SIZE - 1), c.x - (at.x + size - 1));
        const dz = Math.max(0, at.z - (c.z + CROC_SIZE - 1), c.z - (at.z + size - 1));
        return Math.max(dx, dz);
    }

    private chooseTarget(croc: Crocodile): "player" | "palm" | null {
        const holding = this.pack.hasContainer();
        if (holding && this.pack.water() > 0 && this.gap(croc.npc.tile, this.player.tile, 1) <= AGGRO_RANGE) return "player";
        if (this.water > 0) return "palm";
        if (croc.provoked && !holding) return "player";
        return null;
    }

    private ai(croc: Crocodile) {
        if (!croc.npc.alive) {
            this.crocodiles.splice(this.crocodiles.indexOf(croc), 1);
            return;
        }
        if (this.ticks < croc.wakeAt) return;
        const target = (croc.target = this.chooseTarget(croc));
        if (!target) return;
        const [at, size] = target === "palm" ? [PALM, PALM_SIZE] : [this.player.tile, 1];
        if (!CrondisPuzzle.besides(croc.npc.tile, at, size)) {
            if ((this.ticks - croc.wakeAt) % CRAWL_EVERY === 0) this.crawl(croc, CrondisPuzzle.approach(croc.npc.tile, at, size));
            return;
        }
        if (this.ticks - croc.lastBite < CROC_ATTACK_RATE) return;
        croc.lastBite = this.ticks;
        this.fx.anim(croc.npc, "seq.croc_attack_merge");
        if (target === "palm") {
            this.drainPalm(this.fx.roll(PALM_BITE));
            return;
        }
        const protecting = this.player.protects("melee");
        if (!this.hooks.bite(croc.npc, this.biteDamage())) return;
        if (protecting) this.player.drain("prayer", BITE_PRAYER_DRAIN);
        const water = this.pack.water();
        if (water > 0) this.pack.setWater(Math.max(0, water < BITE_LOW_WATER ? water - BITE_LOW_LOSS : Math.floor((water + 1) / 2)));
    }

    /** Whether a crocodile on [c] touches the [size] square at [at] on a side (not a corner). */
    static besides(c: Tile, at: Tile, size: number): boolean {
        const xOverlap = c.x < at.x + size && c.x + CROC_SIZE > at.x;
        const zOverlap = c.z < at.z + size && c.z + CROC_SIZE > at.z;
        const xTouch = c.x + CROC_SIZE === at.x || c.x === at.x + size;
        const zTouch = c.z + CROC_SIZE === at.z || c.z === at.z + size;
        return (xOverlap && zTouch) || (zOverlap && xTouch);
    }

    /** The nearest tile beside the [size] square at [at] for a crocodile on [c] (server palmApproach). */
    static approach(c: Tile, at: Tile, size: number): Tile {
        const gapX = Math.max(at.x - (c.x + CROC_SIZE - 1), c.x - (at.x + size - 1));
        const gapZ = Math.max(at.z - (c.z + CROC_SIZE - 1), c.z - (at.z + size - 1));
        const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
        if (gapX >= gapZ) return tile(clamp(c.x, at.x - CROC_SIZE, at.x + size), clamp(c.z, at.z - CROC_SIZE + 1, at.z + size - 1));
        return tile(clamp(c.x, at.x - CROC_SIZE + 1, at.x + size - 1), clamp(c.z, at.z - CROC_SIZE, at.z + size));
    }

    private fits(croc: Crocodile, at: Tile): boolean {
        for (let dx = 0; dx < CROC_SIZE; dx++)
            for (let dz = 0; dz < CROC_SIZE; dz++) {
                const t = translate(at, dx, dz);
                if (!this.floor(t) || inside(t, PALM, PALM_SIZE, PALM_SIZE)) return false;
                if (t.x === this.player.tile.x && t.z === this.player.tile.z) return false;
            }
        return !this.crocodiles.some((o) => o !== croc && o.npc.alive && Math.abs(o.npc.tile.x - at.x) < CROC_SIZE && Math.abs(o.npc.tile.z - at.z) < CROC_SIZE);
    }

    /** One step toward [goal]: diagonal first, then either straight line, as npc steps go. */
    private crawl(croc: Crocodile, goal: Tile) {
        const here = croc.npc.tile;
        const sx = Math.sign(goal.x - here.x);
        const sz = Math.sign(goal.z - here.z);
        if (!sx && !sz) return;
        const options = [translate(here, sx, sz), translate(here, sx, 0), translate(here, 0, sz)];
        const next = options.find((t) => (t.x !== here.x || t.z !== here.z) && this.fits(croc, t) && (t.x === here.x || t.z === here.z || (this.fits(croc, translate(here, sx, 0)) && this.fits(croc, translate(here, 0, sz)))));
        if (next) croc.npc.tile = next;
    }
}
