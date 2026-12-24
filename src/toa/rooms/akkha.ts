import { SimNpc, SimPlayer, Stat } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile, sameTile, tile, translate } from "../../core/tile.js";
import { ToaScaling } from "../scaling.js";

/**
 * Akkha, the Path of Het boss: a style-cycling fighter who prays against the style he attacks with,
 * calls memory blasts and trailing orbs, raises a shadow in each corner at 80/60/40/20% that shields
 * him in its quadrant, and makes a final stand among fake shadows. Port of het/akkha/*.kt, checked
 * against the wiki. Tiles are region-local (region 14676, plane 1).
 */

export type Quadrant = "NE" | "SE" | "SW" | "NW";
/** The ring the memory lights walk round, one step either way. */
export const QUADRANTS: readonly Quadrant[] = ["NE", "SE", "SW", "NW"];

export type AkkhaStyle = "melee" | "ranged" | "magic";
const STYLES: readonly AkkhaStyle[] = ["melee", "ranged", "magic"];

export type AkkhaSpecial = "memory" | "trail" | "detonate";

export const AKKHA_BASE_HP = 400;
export const SHADOW_BASE_HP = 70;
export const AKKHA_SIZE = 3;
export const ATTACK_RATE = 6;
export const MELEE_MAX = 22;
export const RANGED_MAGIC_MAX = 22;
/** Share of an attack a matching protection prayer lets through. */
export const MELEE_PENETRATION = 0.25;
export const RANGED_MAGIC_PENETRATION = 0.15;

/** Regular attacks between specials (wiki: every 7 regular attacks, every 6 with Stay Vigilant). */
const CADENCE = 7;
const VIGILANT_CADENCE = 6;
const IDLE_SWAP_TICKS = 100;

/** The arena's fixed spots, region-local (ToaRoomsTable / AkkhaCoords / AkkhaShadows). */
export const AKKHA_SPAWN = tile(32, 31);
const CENTRE = tile(33, 32);
export const CHALLENGE_MIN = tile(22, 19);
export const CHALLENGE_MAX = tile(43, 43);
export const PLAYER_START = tile(41, 32);
const ORIGINS: Record<Quadrant, Tile> = { NE: tile(33, 32), SE: tile(33, 31), SW: tile(32, 31), NW: tile(32, 32) };
export const LIGHT_TILES: Record<Quadrant, Tile> = { NE: tile(34, 33), SE: tile(34, 30), SW: tile(31, 30), NW: tile(31, 33) };
export const SHADOW_TILES: Record<Quadrant, Tile> = { NE: tile(37, 36), SE: tile(37, 25), SW: tile(26, 25), NW: tile(26, 36) };
export const WATCH_TILES: Record<Quadrant, Tile> = { NE: tile(41, 40), SE: tile(41, 22), SW: tile(23, 22), NW: tile(23, 40) };

/** Each quadrant's blast graphic, orb npc and effect. */
export const QUADRANT_FX: Record<Quadrant, { spot: string; height: number; orb: string; effect: "darkness" | "lightning" | "freeze" | "burn" }> = {
    NE: { spot: "spotanim.akkha_darkness", height: 0, orb: "npc.akkha_trail_orb_darkness", effect: "darkness" },
    SE: { spot: "spotanim.akkha_lightning", height: 0, orb: "npc.akkha_trail_orb_lightning", effect: "lightning" },
    SW: { spot: "spotanim.akkha_freeze", height: 0, orb: "npc.akkha_trail_orb_freeze", effect: "freeze" },
    NW: { spot: "spotanim.akkha_burn", height: 124, orb: "npc.akkha_trail_orb_burn", effect: "burn" },
};

export const quadrantOf = (t: Tile): Quadrant => {
    const east = t.x >= CENTRE.x;
    const north = t.z >= CENTRE.z;
    return east && north ? "NE" : east ? "SE" : north ? "NW" : "SW";
};

export const inChallenge = (t: Tile): boolean =>
    t.x >= CHALLENGE_MIN.x && t.x <= CHALLENGE_MAX.x && t.z >= CHALLENGE_MIN.z && t.z <= CHALLENGE_MAX.z;

/** Memory and shadow blasts sweep a quadrant 3 client cycles a tile from its origin (30 cycles a tick). */
const MEMORY_BASE_DELAY = 30;
const SLAM_BASE_DELAY = 66;
const BLAST_STEP = 3;
const CYCLES_PER_TICK = 30;
const BLAST_DAMAGE = 14;
const BLAST_SPREAD = 2;

const MEMORY_ITERATIONS = 4;
const MEMORY_MAX_EXTRA = 2;
const MEMORY_GLOW_MESSAGE = 2;
const MEMORY_DISAPPEAR = 3;
const MEMORY_HIDE = 4;
const LIGHT_START = 4;
const LIGHT_GAP = 2;
const SLOW_GAP = 4;
const FAST_GAP = 2;
const RETURN_DELAY = 2;

const TRAIL_START_MESSAGE = 2;
const TRAIL_FIRST_SPAWN = 3;
const TRAIL_LAST_SPAWN = 20;
const TRAIL_STOP = 22;
const ORB_LIFETIME = 7;
const ORB_DAMAGE = 13;
const ORB_SPREAD = 2;

const DETONATE_MARK = 2;
const DETONATE_BLAST = 6;
const DETONATE_ARM = 3;

const DARKNESS_COOLDOWN = 4;
const DARKNESS_DRAIN = 3;
const DARKNESS_HITS = 5;
const DARKNESS_DAMAGE = 5;
const LIGHTNING_LOCK_TICKS = 8;
const FREEZE_TICKS = 25;
const BURN_COOLDOWN = 30;
const BURN_HITS = 5;
const BURN_INTERVAL = 2;
const BURN_DAMAGE = 5;
const COMBAT_STATS: readonly Stat[] = ["attack", "strength", "defence", "ranged", "magic"];

const SHADOW_THRESHOLDS = [0.8, 0.6, 0.4, 0.2];
const SLAM_COUNTER = 50;
const HOLD_TICKS = 4;

const FINAL_INITIAL = 2;
const FINAL_DISAPPEAR = 4;
const FINAL_REAPPEAR = 5;
const FINAL_FIRST_WAVE = 2;
const FINAL_WAVE_GAP = 3;
const FINAL_HEAL = 0.2;
const FINAL_BASE_SWAP_HITS = 2;
const UNSTABLE_ORBS = range(3, 6);
const UNSTABLE_CAP = 25;
const UNSTABLE_PRAYED = 0.75;
const UNSTABLE_PRAYER_LEVEL_LIMIT = 300;
const CARDINALS: readonly [number, number][] = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
];
const DIAGONALS: readonly [number, number][] = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
];

export class Shadow {
    alive = false;
    immune = false;
    npc: SimNpc | null = null;

    constructor(readonly quadrant: Quadrant) {}
}

export interface TrailOrb {
    readonly npc: SimNpc;
    readonly quadrant: Quadrant;
    readonly expires: number;
}

export interface UnstableOrb {
    readonly npc: SimNpc;
    readonly dx: number;
    readonly dz: number;
}

/** What the engine side should show for Akkha now. */
export type AkkhaForm = "akkha" | "enrageSpawn" | "enrageInitial" | "enrage";

export type FinalPhase = "none" | "pending" | "active";

export class AkkhaFight {
    readonly akkha: SimNpc;
    style: AkkhaStyle = "melee";
    form: AkkhaForm = "akkha";
    started = false;
    hidden = false;
    finalPhase: FinalPhase = "none";
    readonly shadows = QUADRANTS.map((q) => new Shadow(q));
    readonly fakes: SimNpc[] = [];
    readonly trailOrbs: TrailOrb[] = [];
    readonly unstableOrbs: UnstableOrb[] = [];
    /** Shown on the hourglass pillars: 0..100 towards the next shadow slam. */
    slamFill = 0;
    ticks = 0;

    private autos = 0;
    private autoSinceSpecial = false;
    private lastSpecial: AkkhaSpecial | null = null;
    private withTrail = false;
    private lastAttacked = 0;
    private suppressUntil = 0;
    private capped = false;
    private memoryActive = false;
    private generation = 0;
    private thresholdIndex = 0;
    private shadowsSpawned = false;
    private readonly dispelled = new Set<Quadrant>();
    private slamCounter = 0;
    private hold = 0;
    private lastDisrupt = -1;
    private trailRunning = false;
    private trailTick = 0;
    private trailFeeling = false;
    private lastTile: Tile | null = null;
    private finalHits = 0;
    private swapTick = -100;
    private frozenUntil = 0;
    private darknessReady = 0;
    private burnReady = 0;
    private burnUntil = 0;
    private readonly cells: Record<Quadrant, { at: Tile; distance: number }[]>;
    private edgeStarts: { at: Tile; dx: number; dz: number }[] | null = null;
    private nextNpc = 0;

    constructor(
        private readonly fx: Fx,
        readonly scaling: ToaScaling,
        private readonly invocation: (key: string) => boolean,
        private readonly open: (t: Tile) => boolean,
        private readonly player: SimPlayer,
        private readonly partySize = 1,
    ) {
        this.akkha = new SimNpc("npc.akkha_spawn", AKKHA_SPAWN, scaling.hitpoints(AKKHA_BASE_HP));
        this.cells = { NE: [], SE: [], SW: [], NW: [] };
        for (let x = CHALLENGE_MIN.x; x <= CHALLENGE_MAX.x; x++)
            for (let z = CHALLENGE_MIN.z; z <= CHALLENGE_MAX.z; z++) {
                const at = tile(x, z);
                if (!this.open(at)) continue;
                const q = quadrantOf(at);
                const o = ORIGINS[q];
                this.cells[q].push({ at, distance: Math.abs(x - o.x) + Math.abs(z - o.z) });
            }
    }

    get cadence(): number {
        return this.invocation("stay_vigilant") ? VIGILANT_CADENCE : CADENCE;
    }

    get frozen(): boolean {
        return this.frozenUntil > this.ticks;
    }

    get dead(): boolean {
        return !this.akkha.alive && this.finalPhase === "active";
    }

    /** Akkha's protection prayer (the style he attacks with), or both in his final stand. */
    get praying(): AkkhaStyle | "final" {
        return this.finalPhase === "none" ? this.style : "final";
    }

    get attackable(): boolean {
        return this.started && !this.hidden && this.finalPhase !== "pending" && this.akkha.alive;
    }

    start() {
        if (this.started) return;
        this.started = true;
        this.lastAttacked = this.ticks;
        this.fx.message("Challenge started: Akkha");
    }

    /** The cell lists, for tests and overlays. */
    openTiles(q: Quadrant): readonly Tile[] {
        return this.cells[q].map((c) => c.at);
    }

    shielded(): boolean {
        if (!this.shadowsSpawned) return false;
        const shadow = this.shadows[QUADRANTS.indexOf(quadrantOf(translate(this.akkha.tile, 1, 1)))];
        return shadow.alive;
    }

    /**
     * Akkha's next attack when the engine says he may swing: an auto in his current style, or a
     * special (run here), or null while he holds.
     */
    nextAttack(): AkkhaStyle | "special" | null {
        if (!this.started || this.hidden || this.finalPhase !== "none" || this.ticks < this.suppressUntil) return null;
        if (this.autos >= this.cadence) {
            this.special();
            return "special";
        }
        this.autos++;
        this.autoSinceSpecial = true;
        return this.style;
    }

    /** The player's hit on Akkha; returns the damage that lands. */
    hitAkkha(damage: number, style: AkkhaStyle): number {
        if (!this.attackable) return 0;
        if (this.finalPhase === "active") return this.hitFinal(this.akkha, damage, style);
        this.lastAttacked = this.ticks;
        this.disrupt();
        let dealt = damage;
        if (this.shielded()) {
            this.fx.message("Akkha is currently immune to your attacks, but his shadows are still disrupted.");
            dealt = 0;
        } else if (this.capped || style === this.style) {
            dealt = 0;
        } else if (dealt >= this.akkha.hp) {
            dealt = this.akkha.hp - 1;
            this.capped = true;
        }
        this.akkha.hp -= dealt;
        if (this.capped) this.beginFinalStand();
        else this.checkThreshold();
        return dealt;
    }

    hitShadow(npc: SimNpc, damage: number): number {
        const shadow = this.shadows.find((s) => s.npc === npc && s.alive);
        if (!shadow) return 0;
        if (shadow.immune) {
            this.fx.message("This shadow is currently immune to your attacks.");
            return 0;
        }
        const dealt = Math.min(npc.hp, damage);
        npc.hp -= dealt;
        if (npc.hp <= 0) this.dispel(shadow);
        return dealt;
    }

    /** A hit on the final-stand Akkha or one of his fakes: only melee on the real one counts. */
    hitFinal(npc: SimNpc, damage: number, style: AkkhaStyle): number {
        if (this.finalPhase !== "active" || npc !== this.akkha || style !== "melee") return 0;
        const dealt = Math.min(npc.hp, damage);
        npc.hp -= dealt;
        if (npc.hp <= 0) {
            this.complete();
            return dealt;
        }
        if (dealt > 0 && this.ticks !== this.swapTick + 1 && ++this.finalHits >= FINAL_BASE_SWAP_HITS + this.partySize) {
            this.finalHits = 0;
            this.swap();
        }
        return dealt;
    }

    tick() {
        this.ticks++;
        if (!this.started) return;
        this.tickShadows();
        this.idleSwap();
        if (this.trailRunning) this.stepTrail();
        if (this.finalPhase === "active") this.stepUnstable();
    }

    // ---- style and specials

    private swapStyle() {
        this.style = STYLES[(STYLES.indexOf(this.style) + 1) % STYLES.length];
    }

    private idleSwap() {
        if (this.finalPhase !== "none" || this.memoryActive) return;
        if (this.ticks - this.lastAttacked < IDLE_SWAP_TICKS) return;
        this.lastAttacked = this.ticks;
        if (this.invocation("stay_vigilant")) return;
        this.swapStyle();
    }

    private special() {
        this.autos = 0;
        if (this.autoSinceSpecial) this.swapStyle();
        this.autoSinceSpecial = false;
        const doubleTrouble = this.invocation("double_trouble");
        let pool: AkkhaSpecial[] = doubleTrouble ? ["memory", "detonate"] : ["memory", "trail", "detonate"];
        if (this.partySize < 2) pool = pool.filter((s) => s !== "detonate");
        if (pool.length > 1) pool = pool.filter((s) => s !== this.lastSpecial);
        const picked = this.fx.random.pick(pool);
        this.lastSpecial = picked;
        this.withTrail = doubleTrouble;
        if (picked === "memory") {
            this.fx.anim(this.akkha, "seq.npc_akkha_attack_magic_02_spear");
            this.startMemory();
            if (this.withTrail) this.startTrail();
        } else if (picked === "trail") {
            this.fx.anim(this.akkha, "seq.npc_akkha_attack_magic_03_spear");
            this.startTrail();
        } else {
            this.fx.anim(this.akkha, "seq.npc_akkha_attack_magic_01_spear");
            this.startDetonate();
            if (this.withTrail) this.startTrail();
        }
    }

    private later(ticks: number, run: () => void) {
        const generation = this.generation;
        this.fx.later(ticks, () => {
            if (generation === this.generation) run();
        });
    }

    // ---- memory blast

    /** The order the quadrants light up: a random start, then a step either way round the ring. */
    memoryOrder(count: number): Quadrant[] {
        let index = this.fx.random.nextInt(QUADRANTS.length);
        const lights: Quadrant[] = [];
        for (let i = 0; i < count; i++) {
            lights.push(QUADRANTS[index]);
            index = (index + (this.fx.random.bool() ? 1 : QUADRANTS.length - 1)) % QUADRANTS.length;
        }
        return lights;
    }

    /** Tick offsets of one memory blast from its start (lights, blasts, Akkha's return). */
    memoryTimings(iterations: number, feelingSpecial: boolean) {
        const gap = feelingSpecial ? FAST_GAP : SLOW_GAP;
        const firstBlast = LIGHT_START + LIGHT_GAP * (iterations - 1) + (feelingSpecial ? 0 : LIGHT_GAP);
        const lights = Array.from({ length: iterations }, (_, i) => LIGHT_START + LIGHT_GAP * i);
        const blasts = Array.from({ length: iterations }, (_, i) => firstBlast + gap * i);
        return { lights, blasts, back: blasts[iterations - 1] + RETURN_DELAY };
    }

    private startMemory() {
        this.memoryActive = true;
        const feeling = this.invocation("feeling_special");
        const iterations = MEMORY_ITERATIONS + Math.min(MEMORY_MAX_EXTRA, Math.floor(this.scaling.pathLevel / 2));
        const t = this.memoryTimings(iterations, feeling);
        const order = this.memoryOrder(iterations);
        this.suppressUntil = this.ticks + t.back + ATTACK_RATE;
        this.later(MEMORY_GLOW_MESSAGE, () => this.fx.message("Sections of the room start to glow..."));
        this.later(MEMORY_DISAPPEAR, () => this.fx.anim(this.akkha, "seq.npc_akkha_teleport_disappear_spear"));
        this.later(MEMORY_HIDE, () => (this.hidden = true));
        order.forEach((safe, i) => {
            this.later(t.lights[i], () => {
                const light = this.fx.addLoc(`light:${safe}`, LIGHT_TILES[safe]);
                this.fx.later(LIGHT_GAP, () => this.fx.delLoc(light));
            });
            this.later(t.blasts[i], () => {
                for (const q of QUADRANTS) if (q !== safe) this.blast(q, MEMORY_BASE_DELAY, BLAST_STEP);
            });
        });
        this.later(t.back, () => {
            this.memoryActive = false;
            this.hidden = false;
            this.akkha.tile = AKKHA_SPAWN;
            this.suppressUntil = Math.max(this.suppressUntil, this.ticks + ATTACK_RATE);
            this.fx.anim(this.akkha, "seq.npc_akkha_teleport_appear_spear");
        });
    }

    /** Ticks after the call each cell's blast lands, by its distance from the quadrant's origin; its graphic starts on the exact cycle. */
    static landing(base: number, step: number, distance: number): number {
        return Math.max(0, Math.ceil((base + step * distance) / CYCLES_PER_TICK));
    }

    private blast(q: Quadrant, base: number, step: number) {
        let struck = false;
        const byLanding = new Map<number, Tile[]>();
        for (const cell of this.cells[q]) {
            const delay = base + step * cell.distance;
            this.fx.spot(QUADRANT_FX[q].spot, cell.at, QUADRANT_FX[q].height, Math.max(0, delay));
            const landing = AkkhaFight.landing(base, step, cell.distance);
            const list = byLanding.get(landing) ?? [];
            list.push(cell.at);
            byLanding.set(landing, list);
        }
        for (const [landing, tiles] of byLanding) {
            this.fx.later(landing, () => {
                if (struck || !tiles.some((at) => sameTile(at, this.player.tile))) return;
                struck = true;
                this.hazard(BLAST_DAMAGE, BLAST_SPREAD, "Memory blast");
                this.applyEffect(q);
            });
        }
    }

    // ---- trailing orbs

    private startTrail() {
        if (this.trailRunning) return;
        this.trailRunning = true;
        this.trailTick = 0;
        this.trailFeeling = this.invocation("feeling_special");
        this.lastTile = null;
    }

    private stepTrail() {
        const tick = ++this.trailTick;
        if (tick === TRAIL_START_MESSAGE)
            this.fx.message(this.trailFeeling ? "Magical orbs begin to materialise around you!" : "Magical orbs begin to materialise behind you!");
        for (let i = this.trailOrbs.length - 1; i >= 0; i--) {
            if (this.trailOrbs[i].expires <= this.ticks) this.trailOrbs.splice(i, 1);
        }
        const now = this.player.tile;
        const before = this.lastTile;
        this.lastTile = now;
        if (before && !sameTile(before, now) && tick >= TRAIL_FIRST_SPAWN && tick <= TRAIL_LAST_SPAWN) {
            this.spawnTrailOrb(before);
            if (this.trailFeeling) this.spawnTrailOrb(translate(now, now.x - before.x, now.z - before.z));
        }
        if (tick === TRAIL_STOP) this.fx.message("The magical orbs stop materialising.");
        const hit = this.trailOrbs.findIndex((o) => sameTile(o.npc.tile, this.player.tile));
        if (hit >= 0) {
            const orb = this.trailOrbs[hit];
            this.trailOrbs.splice(hit, 1);
            this.fx.spot(QUADRANT_FX[orb.quadrant].spot, orb.npc.tile, QUADRANT_FX[orb.quadrant].height);
            this.hazard(ORB_DAMAGE, ORB_SPREAD, "Trailing orb");
            this.applyEffect(orb.quadrant);
        }
        if (tick >= TRAIL_STOP && this.trailOrbs.length === 0) this.trailRunning = false;
    }

    private spawnTrailOrb(at: Tile) {
        if (!inChallenge(at) || !this.open(at) || this.trailOrbs.some((o) => sameTile(o.npc.tile, at))) return;
        const q = quadrantOf(at);
        this.trailOrbs.push({ npc: new SimNpc(QUADRANT_FX[q].orb, at, 1), quadrant: q, expires: this.ticks + ORB_LIFETIME });
    }

    // ---- detonate (parties only)

    private startDetonate() {
        if (this.partySize < 2) return;
        this.later(DETONATE_MARK, () => this.fx.message("You have been marked for detonation!"));
        this.later(DETONATE_BLAST, () => {
            const diagonal = this.invocation("feeling_special") && this.fx.random.bool();
            const centre = this.player.tile;
            const q = quadrantOf(centre);
            for (const [dx, dz] of diagonal ? DIAGONALS : CARDINALS)
                for (let step = 1; step <= DETONATE_ARM; step++) {
                    const at = translate(centre, dx * step, dz * step);
                    if (!inChallenge(at) || !this.open(at)) break;
                    this.fx.spot(QUADRANT_FX[q].spot, at, QUADRANT_FX[q].height);
                }
        });
    }

    // ---- quadrant effects

    private hazard(base: number, spread: number, source: string) {
        this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(base, spread)), 0, source);
    }

    private applyEffect(q: Quadrant) {
        switch (QUADRANT_FX[q].effect) {
            case "darkness":
                if (this.darknessReady > this.ticks) return;
                this.darknessReady = this.ticks + DARKNESS_COOLDOWN;
                this.fx.message("You have been consumed by darkness!");
                for (const stat of COMBAT_STATS) this.player.drain(stat, DARKNESS_DRAIN);
                for (let i = 1; i <= DARKNESS_HITS; i++) this.fx.later(i, () => this.hazard(DARKNESS_DAMAGE, 0, "Darkness"));
                return;
            case "lightning":
                this.fx.message("You have been struck by lightning and can't use protection prayers!");
                this.player.prayerLockTicks = LIGHTNING_LOCK_TICKS;
                return;
            case "freeze": {
                const already = this.frozen;
                this.frozenUntil = this.ticks + FREEZE_TICKS;
                if (already) return;
                this.fx.message("Your attacks have been slowed by some ice!");
                this.fx.later(FREEZE_TICKS, () => {
                    if (!this.frozen) this.fx.message("The ice around you melts away.");
                });
                return;
            }
            case "burn":
                if (this.burnReady > this.ticks || this.burnUntil > this.ticks) return;
                this.burnReady = this.ticks + BURN_COOLDOWN;
                this.burnUntil = this.ticks + BURN_HITS * BURN_INTERVAL + 1;
                this.fx.message("You have been set alight!");
                for (let i = 1; i <= BURN_HITS; i++)
                    this.fx.later(i * BURN_INTERVAL, () => {
                        this.hazard(BURN_DAMAGE, 0, "Burning");
                        this.fx.spot("spotanim.firebolt_impact", this.player);
                        if (i === BURN_HITS) this.fx.message("The fire around you goes out.");
                    });
                return;
        }
    }

    // ---- shadows

    private checkThreshold() {
        const reached = (i: number) => i < SHADOW_THRESHOLDS.length && this.akkha.hp <= this.akkha.maxHp * SHADOW_THRESHOLDS[i];
        if (!reached(this.thresholdIndex)) return;
        this.thresholdIndex++;
        while (reached(this.thresholdIndex)) this.thresholdIndex++;
        this.fx.later(1, () => {
            if (this.finalPhase !== "none") return;
            this.fx.message(this.shadowsSpawned ? "The shadows in the room are restored!" : "Shadows appear throughout the room!");
            this.shadowsSpawned = true;
            this.populateShadows();
        });
    }

    private populateShadows() {
        this.slamCounter = 0;
        this.hold = 0;
        for (const shadow of this.shadows) {
            shadow.immune = this.dispelled.has(shadow.quadrant);
            shadow.alive = true;
            shadow.npc = new SimNpc(`shadow:${this.nextNpc++}`, SHADOW_TILES[shadow.quadrant], this.scaling.hitpoints(SHADOW_BASE_HP));
        }
        this.slamFill = 0;
    }

    private dispel(shadow: Shadow) {
        shadow.alive = false;
        this.dispelled.add(shadow.quadrant);
        for (const other of this.shadows) if (other.alive) other.immune = true;
        this.fx.message(`The ${shadow.quadrant} shadow is dispelled: Akkha is vulnerable there.`, "00ff00");
    }

    private disrupt() {
        if (!this.shadowsSpawned || this.hold > 0 || this.lastDisrupt === this.ticks) return;
        this.lastDisrupt = this.ticks;
        this.slamCounter = Math.max(0, this.slamCounter - 1);
    }

    private tickShadows() {
        if (!this.shadowsSpawned || this.finalPhase !== "none") return;
        if (this.memoryActive && this.hold === 0) return;
        if (this.hold > 0) {
            if (--this.hold === 0) this.slamCounter = 0;
            this.slamFill = 100;
            return;
        }
        if (++this.slamCounter >= SLAM_COUNTER) {
            this.hold = HOLD_TICKS;
            this.slamFill = 100;
            for (const shadow of this.shadows) {
                if (!shadow.alive || !shadow.npc) continue;
                this.fx.anim(shadow.npc, "seq.npc_akkha_attack_magic_02_spear");
                const q = shadow.quadrant;
                this.fx.later(1, () => {
                    if (shadow.alive) this.blast(q, SLAM_BASE_DELAY, -BLAST_STEP);
                });
            }
            return;
        }
        this.slamFill = this.slamCounter * 2;
    }

    // ---- final stand

    private beginFinalStand() {
        if (this.finalPhase !== "none") return;
        this.finalPhase = "pending";
        this.generation++;
        this.memoryActive = false;
        this.hidden = false;
        this.trailRunning = false;
        this.trailOrbs.length = 0;
        this.shadowsSpawned = false;
        for (const shadow of this.shadows) shadow.alive = false;
        this.fx.message("Akkha makes his final stand!", "ff0000");
        this.form = "enrageSpawn";
        this.fx.anim(this.akkha, "seq.npc_akkha_attack_magic_04_spear");
        this.later(FINAL_INITIAL, () => {
            this.form = "enrageInitial";
            this.akkha.hp = Math.floor(this.akkha.maxHp * FINAL_HEAL);
        });
        this.later(FINAL_DISAPPEAR, () => this.fx.anim(this.akkha, "seq.npc_akkha_teleport_disappear_spear"));
        this.later(FINAL_REAPPEAR, () => this.reappear());
    }

    private reappear() {
        const corner = this.fx.random.pick(QUADRANTS);
        this.form = "enrage";
        this.akkha.tile = SHADOW_TILES[corner];
        this.fx.anim(this.akkha, "seq.npc_akkha_teleport_appear_spear");
        for (const q of QUADRANTS) {
            if (q === corner) continue;
            const fake = new SimNpc(`fake:${q}`, SHADOW_TILES[q], 1);
            this.fakes.push(fake);
            this.fx.anim(fake, "seq.npc_akkha_teleport_appear_spear");
        }
        this.finalPhase = "active";
        this.later(FINAL_FIRST_WAVE, () => this.wave());
    }

    private wave() {
        if (this.finalPhase !== "active" || !this.akkha.alive) return;
        const starts = this.edges();
        const count = this.fx.roll(UNSTABLE_ORBS);
        for (let i = 0; i < count && starts.length; i++) {
            const s = this.fx.random.pick(starts);
            this.unstableOrbs.push({ npc: new SimNpc("npc.akkha_enrage_orb", s.at, 1), dx: s.dx, dz: s.dz });
        }
        this.later(FINAL_WAVE_GAP, () => this.wave());
    }

    /** Open tiles at the arena's edge, each with the direction that crosses the arena from it. */
    edges(): { at: Tile; dx: number; dz: number }[] {
        if (this.edgeStarts) return this.edgeStarts;
        const open = (t: Tile) => inChallenge(t) && this.open(t);
        const out: { at: Tile; dx: number; dz: number }[] = [];
        for (const q of QUADRANTS)
            for (const { at } of this.cells[q])
                for (const [dx, dz] of CARDINALS)
                    if (!open(translate(at, -dx, -dz)) && open(translate(at, dx, dz))) out.push({ at, dx, dz });
        this.edgeStarts = out;
        return out;
    }

    private stepUnstable() {
        const open = (t: Tile) => inChallenge(t) && this.open(t);
        for (let i = this.unstableOrbs.length - 1; i >= 0; i--) {
            const orb = this.unstableOrbs[i];
            if (sameTile(orb.npc.tile, this.player.tile)) {
                this.unstableHit();
                this.burst(i);
                continue;
            }
            const next = translate(orb.npc.tile, orb.dx, orb.dz);
            if (!open(next)) {
                this.burst(i);
                continue;
            }
            orb.npc.tile = next;
            if (sameTile(next, this.player.tile)) {
                this.unstableHit();
                this.burst(i);
            }
        }
    }

    private burst(index: number) {
        const [orb] = this.unstableOrbs.splice(index, 1);
        this.fx.spot("spotanim.akkha_enrage_orb_impact", orb.npc.tile);
    }

    /** Unstable orb damage: 13 scaled like Akkha's hits, +0..2, cut by Protect from Magic below raid level 300, at most 25. */
    unstableDamage(roll: number, prayingMagic: boolean): number {
        let damage = this.scaling.maxHit(ORB_DAMAGE) + roll;
        if (prayingMagic && this.scaling.raidLevel < UNSTABLE_PRAYER_LEVEL_LIMIT) damage = this.scaling.prayed(damage, UNSTABLE_PRAYED);
        return Math.min(UNSTABLE_CAP, damage);
    }

    private unstableHit() {
        this.fx.hazard(this.player, this.unstableDamage(this.fx.roll(range(0, ORB_SPREAD)), this.player.protects("magic")), 0, "Unstable orb", "magic");
    }

    private swap() {
        const fake = this.fx.random.pick(this.fakes);
        this.fx.anim(this.akkha, "seq.npc_akkha_teleport_disappear_spear");
        this.fx.anim(fake, "seq.npc_akkha_teleport_disappear_spear");
        this.swapTick = this.ticks;
        this.later(1, () => {
            if (this.finalPhase !== "active") return;
            const real = this.akkha.tile;
            this.akkha.tile = fake.tile;
            fake.tile = real;
            this.fx.anim(this.akkha, "seq.npc_akkha_teleport_appear_spear");
            this.fx.anim(fake, "seq.npc_akkha_teleport_appear_spear");
        });
    }

    private complete() {
        this.generation++;
        this.unstableOrbs.length = 0;
        for (const fake of this.fakes) {
            fake.hp = 0;
            this.fx.anim(fake, "seq.npc_akkha_death_spear");
        }
        this.fx.message("Challenge complete: Akkha.", "00ff00");
    }
}
