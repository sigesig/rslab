import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx, SimLoc } from "../../core/fx.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";
import { ToaScaling } from "../scaling.js";

/**
 * Zebak, the Path of Crondis boss: autos in all three styles (melee with a bleed), the Great Roar
 * (boulders, acid and water jugs, then a roar only the tiles behind a boulder escape), Tidal Waves
 * (rows of waves with a gap that wash the player into the crocodile water), acid pools jugs clear,
 * and with Not Just a Head blood barrages and blood clouds. Port of crondis/zebak/*.kt, checked
 * against the wiki. Tiles are region-local (region 15700, plane 0).
 */

export const ZEBAK_HP = 580;
export const ZEBAK_SIZE = 9;
export const ZEBAK_TILE = tile(14, 28);
export const TAIL_TILE = tile(5, 27);
export const PLAYER_START = tile(37, 32);
export const MOUTH = tile(21, 32);
export const BASE = tile(29, 32);
export const SPLIT_HELPER = tile(26, 29);
const MIDDLE = tile(22, 32);
export const GROUND_MIN = tile(22, 22);
export const GROUND_MAX = tile(38, 42);
const BOULDER_MIN = tile(21, 25);
const BOULDER_MAX = tile(31, 39);
export const WAVE_SOUTH = tile(19, 21);
export const WAVE_NORTH = tile(19, 43);
export const BLOOD_SPELL: readonly Tile[] = [tile(20, 30), tile(21, 34)];
const BLOOD_CLOUDS = { north: tile(27, 41), south: tile(30, 25) };
/** The rock steps out of the water: the loc's tile (2 wide) and where climbing lands. */
export const ROCK_STEPS: readonly { at: Tile; land: Tile }[] = [
    { at: tile(29, 21), land: tile(29, 22) },
    { at: tile(29, 43), land: tile(29, 42) },
];
export const WATER_CROCS: readonly Tile[] = [tile(44, 32), tile(44, 32), tile(31, 46), tile(30, 44), tile(17, 42), tile(33, 20), tile(33, 19), tile(15, 27)];

/** Collision bits, as gen-collision writes them. */
export const FULL = 1;
const WALL_N = 2;
const WALL_E = 4;
const WALL_S = 8;
const WALL_W = 16;

const BASE_ATTACK_SPEED = 7;
const MIN_ATTACK_SPEED = 2;
const ENRAGE_SPEEDUP = 3;
export const FIRST_ATTACK = 10;
const SPECIAL_THRESHOLDS = [0.85, 0.7, 0.55, 0.4];
const ENRAGE_THRESHOLD = 0.25;

export const MELEE_MAX = 38;
const MELEE_HIT_DELAY = 1;
export const MISSILE_MAX = 16;
/**
 * Launch to split, and split to hit, by path level tier: recorded on his phantom in the Wardens fight
 * (Scim.GG), where only path level 4 and up shortens the two flights, by a tick each.
 */
export const SPLIT_DELAYS = [4, 4, 3] as const;
export const SPLIT_HIT_DELAYS = [4, 4, 3] as const;
/** Percent chance that he changes style after one, two, ... six or more shots of it (recorded, phantom). */
const STYLE_CHANGE = [20, 23, 26, 29, 34, 41];
const FRAGMENTS = ["spotanim.zebak_ranged_fragment01", "spotanim.zebak_ranged_fragment02", "spotanim.zebak_ranged_fragment03", "spotanim.zebak_ranged_fragment04"] as const;
const SOUND_RANGE = 15;
/** Where his split orb bursts above the arena, in cache units. */
const SPLIT_HEIGHT = 700;
const BLEED_CHANCE = 4;
const BLEED_TICKS = 10;
const BLEED_APPLY = [5, 10] as const;
const BLEED_MOVING = [1, 8] as const;
const SPLAT_TICKS = 10;
export const BLEED_TEXT = "Zebak's fangs tear into your flesh, causing you to bleed.";
const SPLATS = ["loc.bloodsplatter1", "loc.bloodsplatter2", "loc.bloodsplatter3"] as const;

const LOB_MAX_TILES = 4;
const ACID_POOLS_ROAR = 6;
const ACID_POOLS_WAVES = 16;
const BOULDER_ACID_DX = 2;
const BOULDER_ROWS = 6;
const BOULDER_COLUMNS = 3;
const BOULDERS = 3;
export const BOULDER_HP = 150;
const BOULDER_ROAR_DAMAGE = 50;
export const SAFE_STRIP = 3;
const PUSH_TILES = 2;
const ROAR_BASE = 20;
const ROAR_SPREAD = 10;
const LANDING_MIN = 2;
const LANDING_MAX = 5;
export const ROAR_NEXT_AUTO = 10;
/**
 * Attacks he makes between throwing the boulders and screaming, first roar and second; then the scream and his next
 * attack, counted from the last of them (four filmed fights at 5 and 6 tick attacks, docs/DEVELOPMENT.md).
 */
export const ROAR_AUTOS = [4, 3] as const;
export const ROAR_SCREAM_DELAY = 2;
export const SCREAM_NEXT_AUTO = 15;
const ROAR_WAVES = [3, 5, 7] as const;
const ROAR_END = 25;

export const JUGS_MIN = 6;
export const JUGS_MAX = 8;
export const JUG_ROLL = 8;
const JUG_ROAR_DAMAGE = 5;

export const WAVES_NEXT_AUTO = 15;
const WAVES_CALL = 5;
const WAVES_ROCKS = 7;
export const WAVE_ROW_TICKS = [14, 21, 28] as const;
const WAVES_END = 45;
const ROCK_SPOTS = 7;
const ROCK_SPACING = 3;
const ROCK_SPLASH_DELAY = 200;
export const ROW_LENGTH = 21;
export const SOLID_COLUMNS = 4;
const GAP_RANGE = 12;
const GAP_WIDTH = 3;
export const WAVE_LIFETIME = 23;
const WASH_TILES = 4;
const WATER_JUMP = 5;
const WASH_DAMAGE = [6, 10] as const;
const WAVE_CLEARS_POISON = 4;

/** Acid damage by consecutive ticks stood in it: low at first, then the spike (wiki); the last row repeats. */
const ACID_DAMAGE: readonly (readonly [number, number])[] = [
    [1, 3],
    [3, 6],
    [6, 10],
];
export const ACID_POISON = 2;
export const POISON_LOCS = [
    "loc.toa_zebak_vomit01",
    "loc.toa_zebak_vomit02",
    "loc.toa_zebak_vomit03",
    "loc.toa_zebak_vomit04",
    "loc.toa_zebak_vomit05",
    "loc.toa_zebak_vomit06",
    "loc.toa_zebak_vomit07",
] as const;

const BLOOD_EVERY = 6;
const BLOOD_EVERY_ENRAGED = 8;
const BLOOD_CAST_DELAY = 3;
const BARRAGE_DAMAGE = 8;
const BARRAGE_SPREAD = 3;
const BARRAGE_HEAL_FACTOR = 2;
const ARTERIAL_HEAL_FACTOR = 3;
export const CLOUD_HP = 25;
export const SMALL_CLOUD_HP = 30;
const SMALL_CLOUDS = 3;
const CLOUD_START_DELAY = 4;
const CLOUD_DECAY = 2;
const LEECH = 2;
export const SWIM_TEXT = "I can't hit him from here. I'll have to get back onto the island!";
export const CLIMB_TEXT = "You use the steps to get yourself back onto the island.";
export const NOT_SWIMMING_TEXT = "The eyes looking at you from below the surface make you reconsider going down there.";

/** His tail's half of each of his sequences. */
export const TAIL_SEQS = {
    "seq.npc_zebak01_attack_melee": "seq.npc_zebak02_attack_melee",
    "seq.npc_zebak01_attack_melee_enraged": "seq.npc_zebak02_attack_melee_enraged",
    "seq.npc_zebak01_attack_ranged": "seq.npc_zebak02_attack_ranged",
    "seq.npc_zebak01_attack_ranged_enraged": "seq.npc_zebak02_attack_ranged_enraged",
    "seq.npc_zebak01_attack_roar": "seq.npc_zebak02_attack_roar",
    "seq.npc_zebak01_attack_tail": "seq.npc_zebak02_attack_tail",
    "seq.npc_zebak01_death": "seq.npc_zebak02_death",
} as const;

export type ZebakStyle = "melee" | "ranged" | "magic";
export type ZebakSpecial = "roar" | "waves";

export interface ZebakHooks {
    /** His slash lands after [delay] ticks, accuracy-rolled up to [max]; Protect from Melee halves it. */
    melee(max: number, delay: number): void;
    /** A split fragment lands now, accuracy-rolled up to [max]; the matching protection blocks it. */
    missile(style: "ranged" | "magic", max: number): void;
    /** The player is knocked about: plays [seq], if any, and stops what they were doing. */
    knock(seq: string | null): void;
    /** The player falls into the water ([on]) or climbs out: walk only, no attacking. */
    swim(on: boolean): void;
}

export interface Jug {
    readonly npc: SimNpc;
    dx: number;
    dz: number;
    left: number;
    shattering: boolean;
}

export interface Wave {
    readonly npc: SimNpc;
    readonly dz: number;
    ticks: number;
    bloody: boolean;
}

export interface BloodCloud {
    readonly npc: SimNpc;
    readonly size: number;
    delay: number;
}

interface Timed {
    at: number;
    run: () => void;
}

const inRect = (t: Tile, min: Tile, max: Tile) => t.x >= min.x && t.x <= max.x && t.z >= min.z && t.z <= max.z;
const inside = (t: Tile, at: Tile, size: number) => t.x >= at.x && t.x < at.x + size && t.z >= at.z && t.z < at.z + size;

/** Whether [t] rings an npc of [size] at [at]: the outer ring, corners included, not the body. */
export function isBeside(at: Tile, size: number, t: Tile): boolean {
    const ring = t.x >= at.x - 1 && t.x <= at.x + size && t.z >= at.z - 1 && t.z <= at.z + size;
    return ring && !inside(t, at, size);
}

/** Whether [t] lines up with [boulder] for a jug: a push or pull from [t] could roll a jug into it. */
export function linesUp(t: Tile, boulder: Tile): boolean {
    const dx = boulder.x - t.x;
    const dz = boulder.z - t.z;
    const adx = Math.abs(dx);
    const adz = Math.abs(dz);
    if ((adx === 0 || dx > 0) && adz === 0) return false;
    if (adz < 2 && dx > -4 && dx < 0) return false;
    if (adx > 10 || adz > 10) return false;
    return Math.abs(adz - adx) < 2 || (dx >= -2 && dx <= 0) || adz <= 1;
}

export class ZebakFight {
    started = false;
    dead = false;
    ticks = 0;
    enraged = false;
    swimming = false;
    readonly zebak: SimNpc;
    readonly tail: SimNpc;
    readonly jugs: Jug[] = [];
    readonly boulders: SimNpc[] = [];
    readonly waves: Wave[] = [];
    readonly clouds: BloodCloud[] = [];
    readonly poison = new Map<string, SimLoc>();
    readonly splats = new Map<string, { loc: SimLoc; until: number }>();

    special: ZebakSpecial | null = null;
    nextSpecialIsRoar: boolean;
    specialsQueued = 0;
    nextAttack = 0;
    style: ZebakStyle = "ranged";
    /** Where the roar's safe strips sit: the boulder tiles thrown this roar, standing or not. */
    boulderPlan: Tile[] = [];
    wavesFromSouth = true;
    bleedUntil = -1;
    private usingMage: boolean;
    private shots = 0;
    private specialPending = false;
    private thresholdsCrossed = 0;
    private specialId = 0;
    private roars = 0;
    private autosToScream = 0;
    private lastGap = -1;
    private timed: Timed[] = [];
    private acidTicks = 0;
    private lastTile: Tile;
    private bloodCountdown = -1;
    private nextIsBarrage: boolean;
    private cloudsFromSouth: boolean;

    constructor(
        private readonly fx: Fx,
        readonly scaling: ToaScaling,
        private readonly invocation: (key: string) => boolean,
        /** The map's collision bits at [t] (FULL and wall sides). */
        private readonly flags: (t: Tile) => number,
        private readonly player: SimPlayer,
        private readonly hooks: ZebakHooks,
    ) {
        this.zebak = new SimNpc("npc.toa_zebak", ZEBAK_TILE, scaling.hitpoints(ZEBAK_HP));
        this.tail = new SimNpc("npc.toa_zebak_tail", TAIL_TILE, 1);
        this.nextSpecialIsRoar = fx.random.bool();
        this.usingMage = fx.random.bool();
        this.nextIsBarrage = fx.random.bool();
        this.cloudsFromSouth = fx.random.bool();
        this.lastTile = player.tile;
    }

    /** Path level tier: every two levels (wiki), at most 2. */
    get tier(): number {
        return Math.min(2, Math.floor(this.scaling.pathLevel / 2));
    }

    get attackSpeed(): number {
        const path = BASE_ATTACK_SPEED - this.tier;
        return Math.max(MIN_ATTACK_SPEED, this.enraged ? path - ENRAGE_SPEEDUP : path);
    }

    get fighting(): boolean {
        return this.started && !this.dead && this.player.alive;
    }

    get bleeding(): boolean {
        return this.ticks < this.bleedUntil;
    }

    /** Whether the player may attack him: not from the water. */
    get canAttack(): boolean {
        return !this.swimming;
    }

    start() {
        if (this.started) return;
        this.started = true;
        this.nextAttack = this.ticks + FIRST_ATTACK;
        if (this.invocation("not_just_a_head")) this.bloodCountdown = this.attackSpeed * BLOOD_EVERY - 1;
    }

    tick() {
        this.ticks++;
        if (!this.started || this.dead) return;
        this.runTimed();
        this.tickWaves();
        this.tickJugs();
        this.tickClouds();
        this.tickSplats();
        this.standing();
        if (this.player.alive) this.attackTurn();
        this.tickBloodMagic();
        this.lastTile = this.player.tile;
    }

    private after(delay: number, run: () => void) {
        this.timed.push({ at: this.ticks + delay, run });
    }

    private runTimed() {
        for (;;) {
            const due = this.timed.filter((t) => t.at <= this.ticks);
            if (due.length === 0) return;
            this.timed = this.timed.filter((t) => t.at > this.ticks);
            for (const t of due) if (!this.dead) t.run();
        }
    }

    // ---- collision

    blocked(t: Tile): boolean {
        return (this.flags(t) & FULL) !== 0 || inside(t, ZEBAK_TILE, ZEBAK_SIZE) || inside(t, TAIL_TILE, ZEBAK_SIZE);
    }

    /** Whether one step from [from] by ([dx], [dz]) is open: no wall on either side, no blocked tile. */
    canStep(from: Tile, dx: number, dz: number): boolean {
        const to = translate(from, dx, dz);
        if (this.blocked(to) || this.boulderAt(to)) return false;
        const a = this.flags(from);
        const b = this.flags(to);
        if (dx > 0 && (a & WALL_E || b & WALL_W)) return false;
        if (dx < 0 && (a & WALL_W || b & WALL_E)) return false;
        if (dz > 0 && (a & WALL_N || b & WALL_S)) return false;
        if (dz < 0 && (a & WALL_S || b & WALL_N)) return false;
        if (dx !== 0 && dz !== 0) return this.canStep(from, dx, 0) && this.canStep(from, 0, dz);
        return true;
    }

    /** Arena floor something can land on: walkable and no boulder. */
    isOpenFloor(t: Tile): boolean {
        return !this.blocked(t) && !this.boulderAt(t);
    }

    boulderAt(t: Tile): boolean {
        return this.boulders.some((b) => sameTile(b.tile, t));
    }

    /** Open floor in [min]..[max], not acid, not in [excludes], shuffled. */
    freeTiles(min: Tile, max: Tile, excludes: readonly Tile[]): Tile[] {
        const tiles: Tile[] = [];
        for (let x = min.x; x <= max.x; x++)
            for (let z = min.z; z <= max.z; z++) {
                const t = tile(x, z);
                if (excludes.some((e) => sameTile(e, t)) || this.poison.has(tileKey(t)) || !this.isOpenFloor(t)) continue;
                tiles.push(t);
            }
        return this.fx.random.shuffle(tiles);
    }

    // ---- his turn

    private attackTurn() {
        if (this.ticks < this.nextAttack) return;
        if (!this.enraged && this.zebak.hp <= this.zebak.maxHp * ENRAGE_THRESHOLD) {
            this.enrage();
            this.auto();
            return;
        }
        if (this.specialReady) {
            this.queueSpecial();
            return;
        }
        this.auto();
    }

    get specialReady(): boolean {
        return this.fighting && !this.enraged && this.special === null && !this.specialPending && this.specialsQueued > 0;
    }

    /** Plays [head] on him and the matching sequence on his tail. */
    private anim(head: keyof typeof TAIL_SEQS) {
        this.fx.anim(this.zebak, head);
        this.fx.anim(this.tail, TAIL_SEQS[head]);
    }

    private enrage() {
        this.enraged = true;
        this.specialsQueued = 0;
        this.anim("seq.npc_zebak01_attack_roar");
        this.fx.message("Zebak becomes enraged!", "ff3045");
    }

    private auto() {
        this.nextAttack = this.ticks + this.attackSpeed;
        if (this.special === "roar" && this.autosToScream > 0 && --this.autosToScream === 0) {
            this.nextAttack = this.ticks + SCREAM_NEXT_AUTO;
            this.inSpecial(ROAR_SCREAM_DELAY, () => this.scream());
        }
        const beside = !this.swimming && isBeside(ZEBAK_TILE, ZEBAK_SIZE, this.player.tile);
        this.style = beside && this.fx.random.nextInt(3) === 0 ? "melee" : this.usingMage ? "magic" : "ranged";
        if (this.style === "melee") {
            this.melee();
            return;
        }
        if (this.shots > 0 && this.fx.random.nextInt(100) < STYLE_CHANGE[Math.min(this.shots, STYLE_CHANGE.length) - 1]) {
            this.usingMage = !this.usingMage;
            this.shots = 0;
        }
        this.shots++;
        this.style = this.usingMage ? "magic" : "ranged";
        this.split(this.style);
    }

    private melee() {
        this.anim(this.enraged ? "seq.npc_zebak01_attack_melee_enraged" : "seq.npc_zebak01_attack_melee");
        this.hooks.melee(this.scaling.maxHit(MELEE_MAX), MELEE_HIT_DELAY);
        if (this.fx.random.nextInt(BLEED_CHANCE) === 0) {
            this.bleedUntil = this.ticks + BLEED_TICKS;
            this.fx.message(BLEED_TEXT, "ff3045");
            this.fx.hazard(this.player, this.scaledRoll(BLEED_APPLY), 0, "Bleed");
        }
    }

    private split(style: "ranged" | "magic") {
        const mage = style === "magic";
        const split = SPLIT_DELAYS[this.tier];
        const hit = SPLIT_HIT_DELAYS[this.tier];
        const short = SPLIT_DELAYS[0] - split;
        this.anim(this.enraged ? "seq.npc_zebak01_attack_ranged_enraged" : "seq.npc_zebak01_attack_ranged");
        this.fx.sound(mage ? "synth.toa_zebak_red_projectile_04" : "synth.toa_zebak_whoosh_projectile_02");
        this.fx.sound(mage ? "synth.toa_zebak_redirected_jug_break_01" : "synth.toa_zebak_redirected_projectile_02", undefined, undefined, 120 - 30 * short);
        if (this.enraged)
            this.after(1, () => {
                for (const roar of ["synth.toa_zebak_ranged_enranged_gulp_02", "synth.toa_zebak_ranged_enranged_roar_01", "synth.toa_zebak_neutral_projectile_02"]) this.fx.sound(roar, this.zebak, SOUND_RANGE);
            });
        const initial = this.tier > 0 ? (mage ? "spotanim.zebak_mage_projanim_initial_enraged" : "spotanim.zebak_range_projanim_initial_enraged") : mage ? "spotanim.zebak_mage_projanim_initial" : "spotanim.zebak_range_projanim_initial";
        this.fx.projectile(MOUTH, BASE, initial, split, { start: 200, end: SPLIT_HEIGHT, delay: 30, angle: 20 });
        this.after(split, () => {
            if (!this.fighting) return;
            this.fx.spot(mage ? "spotanim.zebak_mage_split" : "spotanim.zebak_ranged_split", SPLIT_HELPER, SPLIT_HEIGHT);
            this.fx.projectile(BASE, this.player, mage ? "spotanim.zebak_mage_projanim_split" : this.fx.random.pick(FRAGMENTS), hit - 1, { start: SPLIT_HEIGHT, end: 90, angle: 127 });
            this.fx.sound("synth.toa_zebak_projectile_impact_01", undefined, undefined, 90 - 30 * short);
            this.after(hit, () => {
                if (!this.fighting) return;
                this.fx.spot(mage ? "spotanim.fireblast_impact" : "spotanim.darkbow_smoke_arrow_impact", this.player, 90);
                this.hooks.missile(style, this.scaling.maxHit(MISSILE_MAX));
            });
        });
    }

    private scaledRoll([min, max]: readonly [number, number]): number {
        return this.fx.roll({ min: this.scaling.maxHit(min), max: this.scaling.maxHit(max) });
    }

    /** Damage the player dealt him; queues a special for each threshold crossed. */
    hitZebak(rolled: number): number {
        if (!this.started || this.dead) return 0;
        const damage = Math.min(this.zebak.hp, Math.max(0, rolled));
        this.zebak.hp -= damage;
        if (this.zebak.hp <= 0) {
            this.die();
            return damage;
        }
        if (this.enraged) return damage;
        while (this.thresholdsCrossed < SPECIAL_THRESHOLDS.length && this.zebak.hp <= this.zebak.maxHp * SPECIAL_THRESHOLDS[this.thresholdsCrossed]) {
            this.thresholdsCrossed++;
            this.specialsQueued++;
        }
        return damage;
    }

    private die() {
        this.dead = true;
        this.timed = [];
        this.special = null;
        this.anim("seq.npc_zebak01_death");
        this.jugs.length = 0;
        this.boulders.length = 0;
        this.waves.length = 0;
        this.clouds.length = 0;
        for (const loc of this.poison.values()) this.fx.delLoc(loc);
        this.poison.clear();
        if (this.swimming) this.stopSwimming();
    }

    // ---- specials

    private queueSpecial() {
        this.specialPending = true;
        this.after(1, () => {
            this.specialPending = false;
            if (!this.fighting || this.enraged) return;
            if (this.nextSpecialIsRoar) this.greatRoar();
            else this.tidalWaves();
        });
    }

    private beginSpecial(roar: boolean) {
        this.specialsQueued = Math.max(0, this.specialsQueued - 1);
        this.nextSpecialIsRoar = !roar;
        this.special = roar ? "roar" : "waves";
        this.specialId++;
        this.anim("seq.npc_zebak01_attack_ranged");
        this.nextAttack = this.ticks + (roar ? ROAR_NEXT_AUTO : WAVES_NEXT_AUTO);
    }

    private endSpecial() {
        this.special = null;
        if (this.specialReady) this.queueSpecial();
    }

    /** Runs [run] [delay] ticks into this special, unless it ended or he died. */
    private inSpecial(delay: number, run: () => void) {
        const id = this.specialId;
        this.after(delay, () => {
            if (id === this.specialId && this.special !== null && this.fighting) run();
        });
    }

    /** A lob from his mouth: lands after 1 + distance (at most 4) ticks. */
    private lob(spot: string, to: Tile, landed: () => void) {
        const ticks = 1 + Math.min(chebyshev(MOUTH, to), LOB_MAX_TILES);
        this.fx.projectile(MOUTH, to, spot, ticks, { start: 250, end: 0, delay: 30, angle: 35, progress: 100 });
        const id = this.specialId;
        this.after(ticks, () => {
            if (id === this.specialId && this.fighting) landed();
        });
    }

    greatRoar() {
        this.beginSpecial(true);
        this.inSpecial(1, () => {
            const boulders = this.boulderTiles();
            const jugs = boulders && this.jugTiles(boulders);
            if (!boulders || !jugs) {
                this.endSpecial();
                return;
            }
            this.boulderPlan = boulders;
            const acid = this.freeTiles(GROUND_MIN, GROUND_MAX, boulders).slice(0, ACID_POOLS_ROAR);
            for (const t of acid) this.lob("spotanim.tob_xarpus_acidspit", t, () => this.addPoison(t, true, false));
            for (const b of boulders) {
                const behind = translate(b, BOULDER_ACID_DX, 0);
                if (acid.some((a) => sameTile(a, behind))) continue;
                this.lob("spotanim.zebak_vomit_projectile0", behind, () => this.addPoison(behind, true, true));
            }
            for (const b of boulders) this.lob("spotanim.zebak_safespot_travel", b, () => this.landBoulder(b));
            for (const t of jugs) this.lob("spotanim.zebak_waterjug_travel", t, () => this.landJug(t));
            this.autosToScream = ROAR_AUTOS[Math.min(this.roars++, ROAR_AUTOS.length - 1)];
        });
    }

    private scream() {
        this.anim("seq.npc_zebak01_attack_roar");
        ROAR_WAVES.forEach((delay, i) => this.inSpecial(delay, () => this.roarWave(i === 0)));
        this.inSpecial(ROAR_END, () => {
            this.boulders.length = 0;
            this.boulderPlan = [];
            this.endSpecial();
        });
    }

    /** Whether [t] is one of the up-to-3 tiles east of a boulder in its row (or the boulder itself). */
    inSafeStrip(t: Tile, includeBoulder: boolean): boolean {
        return this.boulderPlan.some((b) => t.z === b.z && t.x <= b.x + SAFE_STRIP && (t.x > b.x || (includeBoulder && t.x === b.x)));
    }

    roarWave(first: boolean) {
        for (let x = GROUND_MIN.x; x <= GROUND_MAX.x; x++)
            for (let z = GROUND_MIN.z; z <= GROUND_MAX.z; z++) {
                const t = tile(x, z);
                if (this.inSafeStrip(t, false) || !this.isOpenFloor(t)) continue;
                this.fx.spot("spotanim.zebak_roar_wave_dust", t, undefined, 1 + chebyshev(t, MIDDLE));
            }
        for (const b of [...this.boulders]) {
            b.hp = Math.max(0, b.hp - BOULDER_ROAR_DAMAGE);
            if (b.hp <= 0) this.boulders.splice(this.boulders.indexOf(b), 1);
        }
        if (!this.swimming && this.player.alive && !this.inSafeStrip(this.player.tile, true)) this.roarPush();
        if (first) for (const jug of [...this.jugs]) this.after(1, () => this.hitJug(jug, JUG_ROAR_DAMAGE));
    }

    private roarPush() {
        let dest = this.player.tile;
        for (let i = 0; i < PUSH_TILES && this.canStep(dest, 1, 0); i++) dest = translate(dest, 1, 0);
        this.push(dest);
        const base = this.scaling.maxHit(ROAR_BASE);
        this.fx.hazard(this.player, this.fx.roll({ min: base, max: base + ROAR_SPREAD }), 0, "Roar");
    }

    private push(dest: Tile) {
        this.hooks.knock(null);
        if (!sameTile(dest, this.player.tile)) this.fx.teleport(this.player, dest);
    }

    private landBoulder(t: Tile) {
        this.removePoison(t);
        const boulder = new SimNpc("npc.toa_zebak_safespot", t, BOULDER_HP);
        this.boulders.push(boulder);
        this.fx.spot("spotanim.zebak_roar_wave_dust", t);
        if (!sameTile(this.player.tile, t) || !this.player.alive) return;
        this.fx.hazard(this.player, this.fx.roll({ min: LANDING_MIN, max: LANDING_MAX }), 0, "Falling boulder");
        for (let dx = -1; dx <= 1; dx++)
            for (let dz = -1; dz <= 1; dz++) {
                const next = translate(t, dx, dz);
                if ((dx === 0 && dz === 0) || !this.isOpenFloor(next)) continue;
                this.hooks.knock("seq.agilityarena_player_spikedback");
                this.fx.teleport(this.player, next);
                return;
            }
    }

    /** Three boulder spots: one random tile per row band round a free tile, each with a free tile east of it. */
    boulderTiles(): Tile[] | null {
        const free = this.freeTiles(BOULDER_MIN, BOULDER_MAX, []);
        if (free.length === 0) return null;
        const freeSet = new Set(free.map(tileKey));
        const base = free[0];
        const candidates: Tile[] = [];
        for (let dz = -BOULDER_ROWS; dz <= BOULDER_ROWS; dz++) {
            const row: Tile[] = [];
            for (let dx = -BOULDER_COLUMNS; dx <= BOULDER_COLUMNS; dx++) {
                const t = translate(base, dx, dz);
                if (freeSet.has(tileKey(t)) && freeSet.has(tileKey(translate(t, 1, 0)))) row.push(t);
            }
            if (row.length > 0) candidates.push(this.fx.random.pick(row));
        }
        if (candidates.length === 0) return null;
        return this.fx.random.shuffle(candidates).slice(0, BOULDERS);
    }

    /** One jug per boulder that can be rolled into it, plus as many decoys. */
    jugTiles(boulders: readonly Tile[]): Tile[] | null {
        const solving: Tile[] = [];
        const decoys: Tile[] = [];
        for (const t of this.freeTiles(GROUND_MIN, GROUND_MAX, boulders)) {
            if (t.x === GROUND_MIN.x || t.z === GROUND_MIN.z || t.x === GROUND_MAX.x || t.z === GROUND_MAX.z) continue;
            if (boulders.some((b) => linesUp(t, b))) solving.push(t);
            else decoys.push(t);
        }
        if (solving.length < boulders.length) return null;
        const total = this.fx.roll({ min: JUGS_MIN, max: JUGS_MAX });
        const picked = solving.slice(0, boulders.length);
        return [...picked, ...decoys.slice(0, Math.min(total - picked.length, picked.length))];
    }

    tidalWaves() {
        this.beginSpecial(false);
        this.inSpecial(1, () => {
            const jugs = this.freeTiles(GROUND_MIN, GROUND_MAX, []).slice(0, this.fx.roll({ min: JUGS_MIN, max: JUGS_MAX }));
            const acid = this.freeTiles(GROUND_MIN, GROUND_MAX, []).slice(0, ACID_POOLS_WAVES);
            for (const t of acid) this.lob("spotanim.tob_xarpus_acidspit", t, () => this.addPoison(t, true, false));
            for (const t of jugs) this.lob("spotanim.zebak_waterjug_travel", t, () => this.landJug(t));
        });
        this.inSpecial(WAVES_CALL, () => this.anim("seq.npc_zebak01_attack_tail"));
        this.inSpecial(WAVES_ROCKS, () => {
            const base = this.wavesFromSouth ? WAVE_SOUTH : WAVE_NORTH;
            for (let i = 0; i < ROCK_SPOTS; i++) {
                const t = translate(base, i * ROCK_SPACING, 0);
                this.fx.spot("spotanim.zebak_rock_fall", t);
                this.fx.spot("spotanim.watersplash", t, undefined, ROCK_SPLASH_DELAY);
            }
        });
        for (const at of WAVE_ROW_TICKS) this.inSpecial(at, () => this.spawnRow());
        this.inSpecial(WAVES_END, () => {
            this.wavesFromSouth = !this.wavesFromSouth;
            this.lastGap = -1;
            this.endSpecial();
        });
    }

    /** The columns (0-based from the row start) left open this row. */
    gapColumns(gap: number): number[] {
        const width = GAP_WIDTH - this.tier;
        const towards = gap < GAP_RANGE / 2 ? 1 : -1;
        const out: number[] = [];
        for (let k = 0; k < width; k++) out.push(SOLID_COLUMNS + gap + k * towards);
        return out;
    }

    spawnRow() {
        const base = this.wavesFromSouth ? WAVE_SOUTH : WAVE_NORTH;
        const gap = this.lastGap === -1 ? this.fx.random.nextInt(GAP_RANGE + 1) : GAP_RANGE - this.lastGap;
        const open = this.gapColumns(gap);
        const dz = this.wavesFromSouth ? 1 : -1;
        for (let x = 0; x < ROW_LENGTH; x++) {
            if (open.includes(x)) continue;
            this.waves.push({ npc: new SimNpc("npc.toa_zebak_wave", translate(base, x, 0), 1), dz, ticks: WAVE_LIFETIME, bloody: false });
        }
        this.lastGap = this.lastGap === -1 ? gap : -1;
    }

    private tickWaves() {
        for (const wave of [...this.waves]) {
            if (--wave.ticks <= 0) {
                this.waves.splice(this.waves.indexOf(wave), 1);
                continue;
            }
            const here = wave.npc.tile;
            if (sameTile(this.player.tile, here) && this.player.alive) this.wash(wave.dz);
            const ahead = translate(here, 0, 2 * wave.dz);
            for (const jug of this.jugs) if (sameTile(jug.npc.tile, ahead) && !jug.shattering) this.setRolling(jug, 0, wave.dz, Number.MAX_SAFE_INTEGER);
            if (this.poison.has(tileKey(here)) && this.fx.random.nextInt(WAVE_CLEARS_POISON) === 0) this.removePoison(here);
            const clouds = this.clouds.filter((c) => sameTile(c.npc.tile, here));
            for (const c of clouds) this.removeCloud(c);
            const splat = this.splats.get(tileKey(here));
            if (splat) {
                this.fx.delLoc(splat.loc);
                this.splats.delete(tileKey(here));
            }
            if (clouds.length > 0 || splat) wave.bloody = true;
            wave.npc.tile = translate(here, 0, wave.dz);
        }
    }

    private wash(dz: number) {
        let dest = this.player.tile;
        let intoWater = false;
        for (let i = 0; i < WASH_TILES; i++) {
            if (this.canStep(dest, 0, dz)) {
                dest = translate(dest, 0, dz);
                continue;
            }
            const water = translate(dest, 0, dz * (WATER_JUMP - i));
            if (!this.blocked(water)) {
                dest = water;
                intoWater = true;
            }
            break;
        }
        this.push(dest);
        this.fx.hazard(this.player, this.scaledRoll(WASH_DAMAGE), 0, "Wave");
        if (intoWater) this.startSwimming();
    }

    // ---- water

    private startSwimming() {
        if (this.swimming) return;
        this.swimming = true;
        this.bleedUntil = -1;
        this.hooks.swim(true);
    }

    private stopSwimming() {
        if (!this.swimming) return;
        this.swimming = false;
        this.hooks.swim(false);
    }

    /** Climb-up on the rock steps [index]: only from the water, lands on the island. */
    climb(index: number): boolean {
        if (!this.swimming) {
            this.fx.message(NOT_SWIMMING_TEXT);
            return false;
        }
        this.stopSwimming();
        this.fx.teleport(this.player, ROCK_STEPS[index].land);
        this.fx.message(CLIMB_TEXT);
        return true;
    }

    /** Whether the water crocodiles hunt the player now. */
    get crocodilesHunt(): boolean {
        return this.fighting && this.swimming;
    }

    // ---- jugs

    private landJug(t: Tile) {
        this.jugs.push({ npc: new SimNpc("npc.toa_zebak_jug", t, 5), dx: 0, dz: 0, left: 0, shattering: false });
        this.fx.spot("spotanim.zebak_roar_wave_dust", t);
        if (sameTile(this.player.tile, t) && this.player.alive) this.fx.hazard(this.player, this.fx.roll({ min: LANDING_MIN, max: LANDING_MAX }), 0, "Falling jug");
    }

    rolling(jug: Jug): boolean {
        return jug.dx !== 0 || jug.dz !== 0;
    }

    /** Push ([push]) or Pull from beside the jug: rolls it 8 tiles away from or towards the player. */
    moveJug(jug: Jug, push: boolean): boolean {
        if (!this.jugs.includes(jug) || this.rolling(jug) || jug.shattering) return false;
        const sign = push ? 1 : -1;
        const dx = Math.sign(jug.npc.tile.x - this.player.tile.x) * sign;
        const dz = Math.sign(jug.npc.tile.z - this.player.tile.z) * sign;
        if (dx === 0 && dz === 0) return false;
        this.setRolling(jug, dx, dz, JUG_ROLL);
        return true;
    }

    private setRolling(jug: Jug, dx: number, dz: number, distance: number) {
        jug.dx = dx;
        jug.dz = dz;
        jug.left = distance;
    }

    private tickJugs() {
        for (const jug of [...this.jugs]) {
            if (!this.rolling(jug)) continue;
            if (jug.left <= 0) {
                jug.dx = 0;
                jug.dz = 0;
                continue;
            }
            const next = translate(jug.npc.tile, jug.dx, jug.dz);
            if (this.boulderAt(next)) this.shatter(jug, next);
            else if (this.blocked(next) || next.z < WAVE_SOUTH.z || next.z > WAVE_NORTH.z) this.splashAway(jug);
            else {
                jug.npc.tile = next;
                jug.left--;
            }
        }
    }

    private splashAway(jug: Jug) {
        this.fx.spot("spotanim.watersplash", jug.npc.tile, 10);
        this.removeJug(jug);
    }

    /** A hit on a jug (any style): it stops and shatters next tick where it stands. */
    hitJug(jug: Jug, _damage = 0) {
        if (!this.jugs.includes(jug) || jug.shattering) return;
        jug.dx = 0;
        jug.dz = 0;
        jug.shattering = true;
        this.after(1, () => this.shatter(jug, jug.npc.tile));
    }

    /** The water washes acid off a 5x5 round [centre] (3x3 with Upset Stomach), a tick later. */
    shatter(jug: Jug, centre: Tile) {
        if (!this.jugs.includes(jug)) return;
        this.removeJug(jug);
        this.fx.spot("spotanim.zebak_waterjug_break", centre);
        const range = this.invocation("upset_stomach") ? 1 : 2;
        const cleared: Tile[] = [];
        for (let dx = -range; dx <= range; dx++)
            for (let dz = -range; dz <= range; dz++) {
                const t = translate(centre, dx, dz);
                if (!this.poison.has(tileKey(t))) continue;
                cleared.push(t);
                this.fx.projectile(centre, t, "spotanim.zebak_waterjug_splash_travel", 1, { start: 30, end: 0, angle: 20 });
            }
        if (cleared.length === 0) return;
        this.after(1, () => {
            for (const t of cleared) {
                this.removePoison(t);
                this.fx.spot("spotanim.waterstrike_impact", t);
            }
        });
    }

    private removeJug(jug: Jug) {
        const i = this.jugs.indexOf(jug);
        if (i >= 0) this.jugs.splice(i, 1);
        jug.npc.hp = 0;
    }

    // ---- acid

    addPoison(t: Tile, spread: boolean, guaranteed: boolean) {
        if (this.poison.has(tileKey(t)) || !this.isOpenFloor(t) || !inRect(t, GROUND_MIN, GROUND_MAX)) return;
        this.poison.set(tileKey(t), this.fx.addLoc(this.fx.random.pick(POISON_LOCS), t));
        if (!spread) return;
        const range = this.invocation("upset_stomach") ? 2 : 1;
        const spreadTo: Tile[] = [];
        for (let dx = -range; dx <= range; dx++)
            for (let dz = -range; dz <= range; dz++) {
                if (dx === 0 && dz === 0) continue;
                if ((!guaranteed || dz !== 0) && this.fx.random.nextInt(3) !== 0) continue;
                const next = translate(t, dx, dz);
                if (this.poison.has(tileKey(next)) || !this.isOpenFloor(next)) continue;
                this.fx.projectile(t, next, "spotanim.zebak_vomit_projectile0", 1, { start: 0, end: 0, angle: 20, progress: 10 });
                spreadTo.push(next);
            }
        if (spreadTo.length > 0) this.after(1, () => spreadTo.forEach((n) => this.addPoison(n, false, false)));
    }

    removePoison(t: Tile) {
        const loc = this.poison.get(tileKey(t));
        if (!loc) return;
        this.fx.delLoc(loc);
        this.poison.delete(tileKey(t));
    }

    /** Acid under the player hurts every tick, more the longer they stay (wiki), and poisons; a bleed hurts each step. */
    private standing() {
        const p = this.player;
        if (!p.alive) return;
        if (!this.swimming && this.poison.has(tileKey(p.tile))) {
            const range = ACID_DAMAGE[Math.min(this.acidTicks, ACID_DAMAGE.length - 1)];
            this.acidTicks++;
            this.fx.hazard(p, this.scaledRoll(range), 0, "Acid pool");
            p.poison = Math.max(p.poison, ACID_POISON);
        } else this.acidTicks = 0;
        if (this.bleeding && !sameTile(p.tile, this.lastTile)) {
            this.fx.hazard(p, this.scaledRoll(BLEED_MOVING), 0, "Bleed");
            this.splat(this.lastTile);
        }
    }

    private splat(t: Tile) {
        if (this.splats.has(tileKey(t))) return;
        this.splats.set(tileKey(t), { loc: this.fx.addLoc(this.fx.random.pick(SPLATS), t), until: this.ticks + SPLAT_TICKS });
    }

    private tickSplats() {
        for (const [key, s] of [...this.splats]) {
            if (this.ticks < s.until) continue;
            this.fx.delLoc(s.loc);
            this.splats.delete(key);
        }
    }

    // ---- blood magic (Not Just a Head)

    private tickBloodMagic() {
        if (this.bloodCountdown < 0 || this.special !== null || --this.bloodCountdown !== 0) return;
        this.bloodCountdown = this.attackSpeed * (this.enraged ? BLOOD_EVERY_ENRAGED : BLOOD_EVERY) - 1;
        this.bloodCast();
    }

    bloodCast() {
        for (const t of BLOOD_SPELL) this.fx.spot("spotanim.spell_blood_barrage_impact", t);
        this.after(BLOOD_CAST_DELAY, () => {
            if (!this.fighting) return;
            if (this.nextIsBarrage) this.barrage();
            else this.summonClouds();
            this.nextIsBarrage = !this.nextIsBarrage;
        });
    }

    /**
     * Hits through defence (wiki); Protect from Magic blocks it (all but Quiet Prayers' share), else he heals
     * twice the damage, three times with Arterial Spray.
     */
    private barrage() {
        this.fx.spot("spotanim.spell_blood_barrage_impact", this.player);
        const prayed = this.player.protects("magic");
        if (prayed && this.scaling.prayerLeak === 0) return;
        const rolled = this.fx.roll(this.scaling.hazard(BARRAGE_DAMAGE, BARRAGE_SPREAD));
        const damage = prayed ? this.scaling.prayed(rolled) : rolled;
        if (damage > 0) this.fx.hazard(this.player, damage, 1, "Blood barrage", "magic");
        if (!prayed) this.zebak.heal(damage * (this.invocation("arterial_spray") ? ARTERIAL_HEAL_FACTOR : BARRAGE_HEAL_FACTOR));
    }

    private summonClouds() {
        const south = this.cloudsFromSouth;
        const base = south ? BLOOD_CLOUDS.south : BLOOD_CLOUDS.north;
        if (this.invocation("blood_thinners")) {
            const dz = south ? 1 : -1;
            for (let i = 0; i < SMALL_CLOUDS; i++) this.addCloud("npc.toa_zebak_blood_cloud_small", translate(base, i, dz * Math.floor(i / 2)), SMALL_CLOUD_HP, 1);
        } else this.addCloud("npc.toa_zebak_blood_cloud", base, CLOUD_HP, 2);
        this.cloudsFromSouth = !south;
    }

    private addCloud(type: string, at: Tile, hp: number, size: number) {
        this.clouds.push({ npc: new SimNpc(type, at, hp), size, delay: CLOUD_START_DELAY });
    }

    /** Clouds chase the player one tile a tick, lose 2 hp a tick (wiki) and leech 2 when beside. */
    private tickClouds() {
        for (const cloud of [...this.clouds]) {
            cloud.npc.hp = Math.max(0, cloud.npc.hp - CLOUD_DECAY);
            if (cloud.npc.hp <= 0) {
                this.removeCloud(cloud);
                continue;
            }
            if (cloud.delay > 0) cloud.delay--;
            const p = this.player;
            if (!isBeside(cloud.npc.tile, cloud.size, p.tile)) this.stepCloud(cloud);
            if (cloud.delay > 0 || !p.alive || !isBeside(cloud.npc.tile, cloud.size, p.tile)) continue;
            this.fx.hazard(p, LEECH, 0, "Blood cloud");
            cloud.npc.heal(LEECH);
        }
    }

    private stepCloud(cloud: BloodCloud) {
        const at = cloud.npc.tile;
        const p = this.player.tile;
        const dx = Math.sign(p.x - at.x - (p.x >= at.x + cloud.size ? cloud.size - 1 : 0));
        const dz = Math.sign(p.z - at.z - (p.z >= at.z + cloud.size ? cloud.size - 1 : 0));
        const fits = (x: number, z: number) => {
            for (let i = 0; i < cloud.size; i++)
                for (let j = 0; j < cloud.size; j++) if (this.blocked(tile(at.x + x + i, at.z + z + j)) || this.boulderAt(tile(at.x + x + i, at.z + z + j))) return false;
            return true;
        };
        for (const [sx, sz] of [
            [dx, dz],
            [dx, 0],
            [0, dz],
        ]) {
            if ((sx === 0 && sz === 0) || !fits(sx, sz)) continue;
            const next = translate(at, sx, sz);
            if (inside(p, next, cloud.size)) continue;
            cloud.npc.tile = next;
            return;
        }
    }

    removeCloud(cloud: BloodCloud) {
        const i = this.clouds.indexOf(cloud);
        if (i >= 0) this.clouds.splice(i, 1);
        cloud.npc.hp = 0;
    }

    /** A hit on a blood cloud. */
    hitCloud(cloud: BloodCloud, rolled: number): number {
        const damage = Math.min(cloud.npc.hp, Math.max(0, rolled));
        cloud.npc.hp -= damage;
        if (cloud.npc.hp <= 0) this.removeCloud(cloud);
        return damage;
    }
}
