import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx, ProjectileHeights, SimLoc } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";
import { ToaScaling } from "../scaling.js";

/**
 * Kephri, the Path of Scabaras boss: fireballs thrown up and dropped on the player's tile, dung strikes
 * and egg clutches while she is shielded, two stuns in which swarms crawl in to recharge her shield
 * while her guardians fight, then a final phase on her real health. Port of scabaras/kephri/*.kt,
 * checked against the wiki. Tiles are region-local (region 14164, plane 0).
 */

export type KephriPhase = "opening" | "stun_1" | "shield_2" | "stun_2" | "shield_3" | "final";
const AFTER_BREAK: Partial<Record<KephriPhase, KephriPhase>> = { opening: "stun_1", shield_2: "stun_2", shield_3: "final" };
const AFTER_STUN: Partial<Record<KephriPhase, KephriPhase>> = { stun_1: "shield_2", stun_2: "shield_3" };
const STUN_TICKS: Partial<Record<KephriPhase, number>> = { stun_1: 54, stun_2: 51 };

export type KephriForm = "npc.toa_kephri_boss_shielded" | "npc.toa_kephri_boss_weak" | "npc.toa_kephri_boss_enrage" | "npc.toa_kephri_boss_dead";

export const KEPHRI_SHIELD_HP = 150;
export const KEPHRI_FINAL_HP = 80;
export const KEPHRI_SIZE = 5;
export const KEPHRI_TILE = tile(29, 30);
export const KEPHRI_CENTRE = tile(31, 32);
export const CHALLENGE_MIN = tile(23, 24);
export const CHALLENGE_MAX = tile(39, 40);
export const PLAYER_START = tile(24, 32);

export const ATTACK_RATE = 6;
const FIRST_ATTACK_DELAY = 5;
const WAKE_ATTACK_DELAY = 7;
const OPENING_AUTOS = range(3, 3);
const SHIELDED_AUTOS = range(4, 5);
const FINAL_AUTOS = range(2, 2);
const OVERHEAL_PERCENT = 115;

/** The fireball: up to its apex over the target, then dropped 3 ticks later on where the target stands then. */
export const BLAST_MAX = 24;
export const AERIAL_MAX = 30;
/** Share of a blast Protect from Magic lets through. */
export const BLAST_PENETRATION = 0.33;
const DROP_DELAY = 3;
const BASE_FLIGHT = 120;
const FLIGHT_STEP = 30;
const MAX_FLIGHT_STEPS = 3;
const CYCLES_PER_TICK = 30;
/** Her auto's fireball climbs to [APEX] over the player, then falls onto them. */
const APEX_FLIGHT: ProjectileHeights = { start: 700, end: 1000, delay: 39, angle: 50, travel: 51 };
const DROP_FLIGHT: ProjectileHeights = { start: 1000, end: 38, angle: 115 };
const BOMB_FLIGHT_SHAPE: ProjectileHeights = { start: 450, end: 38, angle: 115 };
const EGG_FLIGHT_SHAPE: ProjectileHeights = { start: 344, end: 0, delay: 40, angle: 14, progress: 96 };
/** The scarabs' ranged spit (Kephri's spitting guardians, her agile scarabs and the Path of Scabaras swarm). */
export const SCARAB_SHOT: ProjectileHeights = { start: 96, end: 124, delay: 36, angle: 16, progress: 64 };
const HEAL_FLIGHT: ProjectileHeights = { start: 96, end: 96, angle: 16 };
const ARCANE_FLIGHT: ProjectileHeights = { start: 96, end: 38, angle: 16 };
/** The shadow under a falling fireball; the rev 236 cache has no 30-cycle one, so path 6+ reuses 60. */
const SHADOWS = [
    "spotanim.gargboss_debris_shadow_120",
    "spotanim.gargboss_debris_shadow_90",
    "spotanim.gargboss_debris_shadow_60",
    "spotanim.gargboss_debris_shadow_60",
] as const;
export const EXPLOSIONS = [
    "spotanim.vfx_scarab_explosion01",
    "spotanim.vfx_scarab_explosion02",
    "spotanim.vfx_scarab_explosion03",
    "spotanim.vfx_scarab_explosion04",
] as const;

const BOMB_INTERVAL = 12;
const BOMB_WAKE_GRACE = 2;
const BOMB_FLIGHT = 120;

const INDICATOR_DELAY = 5;
const DUNG_ATTACK_GAP = 13;
const TRAVEL_RANGE = 8;
const MAX_LINE = 12;
const FIRST_BATCH = 3;
const PILE_DELAY = 4;
const DROP_GFX_START = 60;
const DROP_GFX_STEP = 10;
const PILE_DAMAGE = 3;
const SHOVE_RADIUS = 10;
const THROWN_STUN = 3;
export const THROWN_TEXT = "Kephri throws you back!";

const EGG_LAND_DELAY = 4;
const EGG_DETONATE_DELAY = 15;
const EGG_PLACED_DAMAGE = 2;
const EGG_EXPLOSION = 24;
const DARK_PER_PLAYER = 2;
const LIVELY_PER_PLAYER = 4;
const AGILE_CAP_BASE = 4;
export const EGG_HP = 35;
export const EGG_TILES: readonly Tile[] = [
    tile(31, 28),
    tile(29, 26),
    tile(25, 30),
    tile(31, 36),
    tile(29, 38),
    tile(25, 34),
    tile(27, 32),
    tile(33, 26),
    tile(37, 30),
    tile(33, 38),
    tile(35, 32),
    tile(37, 34),
];

export const AGILE_HP = 30;
const AGILE_FLEE_RANGE = 2;
const AGILE_RUN = 2;

export const SWARM_HP = 25;
const FIRST_STUN_SWARMS = [5, 9, 13, 17, 20, 23, 26, 29, 31, 33, 35, 37, ...Array.from({ length: 16 }, (_, i) => 38 + i)];
const SECOND_STUN_SWARMS = [6, 10, 14, 18, 21, 24, 27, 30, 32, 34, 36, 38, ...Array.from({ length: 12 }, (_, i) => 39 + i)];
const FADE_BEFORE_WAKE = 3;
const SWARM_UNTARGETABLE = 4;
const SWARM_STEPS = 2;
const MEDIC_SWARM_STEPS = 1;
const SWARM_ARRIVAL = 3;
const SWARM_REMOVE = 2;
const MEDIC_INTERVAL = 12;
/** Per mille of Kephri's hitpoints one swarm restores. */
const SHIELD_HEAL = range(95, 105);
const MEDIC_HEAL = range(180, 200);
const span = (x0: number, x1: number, z0: number, z1: number): Tile[] => {
    const tiles: Tile[] = [];
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) tiles.push(tile(x, z));
    return tiles;
};
/** The six swarm holes, clockwise from the north-east (wiki: NE, SE, S, SW, NW, N). */
export const SWARM_ANCHORS: readonly Tile[][] = [
    span(39, 39, 35, 37),
    span(39, 39, 27, 29),
    span(31, 33, 24, 24),
    span(23, 23, 27, 29),
    span(23, 23, 35, 37),
    span(31, 33, 40, 40),
];

export type GuardianKind = "spitting" | "soldier" | "arcane";
export const GUARDIAN_HP = 40;
export const GUARDIAN_SIZE = 3;
export const GUARDIAN_NPCS: Record<GuardianKind, string> = {
    spitting: "npc.toa_kephri_guardian_ranged",
    soldier: "npc.toa_kephri_guardian_melee",
    arcane: "npc.toa_kephri_guardian_mage",
};
export const GUARDIAN_TILES: Record<GuardianKind, Tile> = {
    spitting: tile(36, 37),
    soldier: tile(36, 31),
    arcane: tile(36, 25),
};
/** Where the arcane scarab moves each time it relocates (wiki: SE, NW, mid-south, NE). */
export const ARCANE_TILES: readonly Tile[] = [tile(36, 25), tile(24, 37), tile(30, 25), tile(36, 37)];
const GUARDIAN_FIRST_ATTACK = 5;
const SOLDIER_FIRST_HEAL = 7;
const SOLDIER_HEAL_SPEED = 5;
const SOLDIER_HEAL = range(5, 7);
const SPIT_SPEED = 3;
/** Wiki: "attacks all players within 8 tiles of it" (server: 10). */
export const SPIT_RANGE = 8;
export const SPIT_MAX = 10;
const SPIT_POISON = 6;
const SPIT_FLIGHT_BASE = 40;
const SPIT_FLIGHT_PER_TILE = 5;
const CHARGE_START = 5;
export const CHARGE_TICKS = 27;
export const ARCANE_MAX = 65;
const ARCANE_HIT_DELAY = 2;
const RELOCATE_DAMAGE = 39;
const RELOCATE_BASE_HITS = 2;
const RELOCATE_DELAY = 2;

export interface KephriHooks {
    /** One of Kephri's blasts lands on the player next tick: magic, accuracy-rolled, up to [max]. */
    blast(max: number): void;
}

export interface Egg {
    readonly npc: SimNpc;
    readonly dark: boolean;
}

export interface Swarm {
    readonly npc: SimNpc;
    readonly spawned: number;
    readonly medic: boolean;
    arrived: boolean;
    /** The tiles it crossed this tick, for a two-tile step drawn as two. */
    path: Tile[];
}

export interface Guardian {
    readonly npc: SimNpc;
    readonly kind: GuardianKind;
    nextAttack: number;
    nextHeal: number;
    chargeAt: number;
    relocation: number;
    hits: number;
    relocating: boolean;
    poisoned: boolean;
}

export interface Agile {
    readonly npc: SimNpc;
    path: Tile[];
}

const inChallenge = (t: Tile) => t.x >= CHALLENGE_MIN.x && t.x <= CHALLENGE_MAX.x && t.z >= CHALLENGE_MIN.z && t.z <= CHALLENGE_MAX.z;

const inKephri = (t: Tile) =>
    t.x >= KEPHRI_TILE.x && t.x < KEPHRI_TILE.x + KEPHRI_SIZE && t.z >= KEPHRI_TILE.z && t.z < KEPHRI_TILE.z + KEPHRI_SIZE;

const CORNERS = [CHALLENGE_MIN, tile(CHALLENGE_MAX.x, CHALLENGE_MIN.z), CHALLENGE_MAX, tile(CHALLENGE_MIN.x, CHALLENGE_MAX.z)];

export class KephriFight {
    readonly kephri: SimNpc;
    phase: KephriPhase = "opening";
    started = false;
    ticks = 0;
    readonly dung = new Map<string, SimLoc>();
    readonly eggs: Egg[] = [];
    readonly agile: Agile[] = [];
    readonly swarms: Swarm[] = [];
    readonly guardians: Guardian[] = [];
    /** Bumped when Kephri wakes into her final phase: the engine restores her drained Defence. */
    defenceRestores = 0;

    private nextAttack = Number.MAX_SAFE_INTEGER;
    private autos = 0;
    private specialEvery: number;
    private eggsNext = false;
    private dungTargets: SimPlayer[] = [];
    private dungPending = false;
    private wokeAt = -100;
    private spawning = false;
    private faded = false;
    private anchor = 0;
    private nextMedic = -1;
    private generation = 0;
    private eggGeneration = 0;
    private guardianGeneration = 0;
    private maxHp: number;

    constructor(
        private readonly fx: Fx,
        readonly scaling: ToaScaling,
        private readonly invocation: (key: string) => boolean,
        /** Whether the map lets anything stand on [t] (walls, pillars). */
        private readonly floor: (t: Tile) => boolean,
        private readonly player: SimPlayer,
        private readonly hooks: KephriHooks,
        private readonly teamSize = 1,
    ) {
        this.maxHp = scaling.hitpoints(KEPHRI_SHIELD_HP);
        this.kephri = new SimNpc("npc.toa_kephri_boss_shielded", KEPHRI_TILE, this.maxHp);
        this.specialEvery = OPENING_AUTOS.min;
    }

    get form(): KephriForm {
        if (!this.kephri.alive && this.phase === "final") return "npc.toa_kephri_boss_dead";
        if (this.stunned) return "npc.toa_kephri_boss_weak";
        return this.phase === "final" ? "npc.toa_kephri_boss_enrage" : "npc.toa_kephri_boss_shielded";
    }

    get stunned(): boolean {
        return this.phase === "stun_1" || this.phase === "stun_2";
    }

    get dead(): boolean {
        return this.phase === "final" && !this.kephri.alive;
    }

    /** Her hitpoints cap: the shield (overcharged up to 115%) or her final-phase health. */
    get hitpointsMax(): number {
        return this.maxHp;
    }

    get attackable(): boolean {
        return this.started && !this.stunned && !this.dead;
    }

    /** Whether [t] is open arena floor: in the challenge area, not a wall, not under Kephri or dung. */
    open(t: Tile): boolean {
        return inChallenge(t) && !inKephri(t) && this.floor(t) && !this.dung.has(tileKey(t));
    }

    start() {
        if (this.started) return;
        this.started = true;
        this.nextAttack = this.ticks + FIRST_ATTACK_DELAY;
        this.nextMedic = this.invocation("medic") ? this.ticks + MEDIC_INTERVAL : -1;
        this.fx.message("Challenge started: Kephri");
    }

    tick() {
        this.ticks++;
        if (!this.started || this.dead) return;
        this.tickMedic();
        this.tickSwarms();
        this.tickDung();
        this.tickAgile();
        this.tickGuardians();
        if (this.bombWindow() && this.ticks % BOMB_INTERVAL === 0) this.bombs();
        if (!this.stunned && this.ticks >= this.nextAttack) this.attack();
    }

    private later(ticks: number, run: () => void) {
        const generation = this.generation;
        this.fx.later(ticks, () => {
            if (generation === this.generation && !this.dead) run();
        });
    }

    private spawn(type: string, at: Tile, hp: number): SimNpc {
        return new SimNpc(type, at, hp);
    }

    // ---- hits on her

    /** The player's hit on Kephri; returns the damage that lands. */
    hitKephri(damage: number): number {
        if (!this.attackable) return 0;
        const npc = this.kephri;
        if (this.phase === "final") {
            const dealt = Math.min(npc.hp, damage);
            npc.hp -= dealt;
            if (!npc.alive) this.complete();
            return dealt;
        }
        const breaks = damage >= npc.hp;
        const dealt = breaks ? npc.hp - 1 : damage;
        npc.hp -= dealt;
        if (breaks) this.breakShield();
        return dealt;
    }

    private breakShield() {
        const next = AFTER_BREAK[this.phase];
        if (!next) return;
        if (next === "final") this.enterFinal();
        else this.enterStun(next);
    }

    private enterPhase(phase: KephriPhase) {
        this.phase = phase;
        this.autos = 0;
        const autos = phase === "opening" ? OPENING_AUTOS : phase === "final" ? FINAL_AUTOS : SHIELDED_AUTOS;
        this.specialEvery = this.fx.roll(autos);
    }

    private enterStun(phase: KephriPhase) {
        this.enterPhase(phase);
        const stun = phase === "stun_1" ? 1 : 2;
        this.fx.anim(this.kephri, "seq.npc_kephri_stunned");
        this.fx.spot("spotanim.kephri_shield_death", KEPHRI_CENTRE);
        this.kephri.hp = 1;
        this.dungPending = false;
        const ticks = STUN_TICKS[phase] ?? 0;
        this.beginSwarms(stun, ticks);
        this.spawnGuardians(stun);
        this.later(ticks, () => this.wake());
    }

    private wake() {
        const next = AFTER_STUN[this.phase];
        if (!next) return;
        this.enterPhase(next);
        this.spawning = false;
        this.fx.anim(this.kephri, "seq.npc_kephri_stunned_wakeup");
        this.fx.spot("spotanim.kephri_shield_reform", KEPHRI_CENTRE);
        this.wokeAt = this.ticks;
        this.nextAttack = this.ticks + WAKE_ATTACK_DELAY;
    }

    private enterFinal() {
        this.enterPhase("final");
        this.fx.spot("spotanim.kephri_shield_death", KEPHRI_CENTRE);
        this.maxHp = this.scaling.hitpoints(KEPHRI_FINAL_HP);
        this.kephri.hp = this.maxHp;
        this.defenceRestores++;
        this.throwBack([this.player]);
        this.nextAttack = this.ticks + ATTACK_RATE;
    }

    private complete() {
        this.generation++;
        this.eggGeneration++;
        this.guardianGeneration++;
        this.spawning = false;
        this.swarms.length = 0;
        this.eggs.length = 0;
        this.agile.length = 0;
        this.guardians.length = 0;
        this.fx.anim(this.kephri, "seq.npc_kephri_death");
        this.fx.message("Challenge complete: Kephri", "00ff00");
    }

    healKephri(amount: number) {
        const npc = this.kephri;
        if (!npc.alive || amount <= 0) return;
        const cap = this.phase === "final" ? this.maxHp : Math.floor((this.maxHp * OVERHEAL_PERCENT) / 100);
        npc.hp = Math.min(cap, npc.hp + amount);
    }

    // ---- attacks

    private attack() {
        if (this.autos >= this.specialEvery) {
            this.autos = 0;
            this.specialEvery = this.fx.roll(this.phase === "opening" ? OPENING_AUTOS : this.phase === "final" ? FINAL_AUTOS : SHIELDED_AUTOS);
            this.special();
            return;
        }
        this.autos++;
        this.nextAttack = this.ticks + ATTACK_RATE;
        this.auto();
    }

    /** Ticks a dropped fireball flies: faster every two path levels. */
    get flightSteps(): number {
        return Math.min(MAX_FLIGHT_STEPS, Math.max(0, Math.floor(this.scaling.pathLevel / 2)));
    }

    private auto() {
        this.fx.anim(this.kephri, "seq.npc_kephri_attack_magic_radial");
        const apex = this.player.tile;
        this.fx.projectile(this.kephri, apex, "spotanim.vorkath_area_travel", DROP_DELAY, APEX_FLIGHT);
        this.later(DROP_DELAY, () => this.drop(apex, this.player.tile, this.flightSteps));
    }

    private drop(apex: Tile, aim: Tile, steps: number) {
        const lands = Math.max(1, (BASE_FLIGHT - FLIGHT_STEP * steps) / CYCLES_PER_TICK - 1);
        for (const t of this.blastTiles(aim)) this.fx.spot(SHADOWS[steps], t);
        this.fx.projectile(apex, aim, "spotanim.vorkath_area_travel_small", lands, DROP_FLIGHT);
        this.later(lands, () => this.blast(aim));
    }

    /** The tiles one blast covers: its own, and the open ring round it under Aerial Assault. */
    blastTiles(centre: Tile): Tile[] {
        if (!this.invocation("aerial_assault")) return [centre];
        const tiles = [centre];
        for (let dx = -1; dx <= 1; dx++)
            for (let dz = -1; dz <= 1; dz++) {
                const t = translate(centre, dx, dz);
                if ((dx || dz) && this.open(t)) tiles.push(t);
            }
        return tiles;
    }

    private blast(centre: Tile) {
        const tiles = this.blastTiles(centre);
        const max = this.scaling.maxHit(this.invocation("aerial_assault") ? AERIAL_MAX : BLAST_MAX);
        this.fx.later(1, () => {
            for (const t of tiles) this.fx.spot(this.fx.random.pick(EXPLOSIONS), t, 38);
        });
        if (tiles.some((t) => sameTile(t, this.player.tile)) && this.player.alive) this.hooks.blast(max);
    }

    private special() {
        if (this.eggsNext && this.agile.length <= AGILE_CAP_BASE + this.teamSize) {
            this.eggsNext = false;
            this.fx.anim(this.kephri, "seq.npc_kephri_attack_special_eggs");
            this.layEggs();
            this.nextAttack = this.ticks + ATTACK_RATE;
            return;
        }
        this.dungStrike();
    }

    /** Whether her bomber scarabs fly: while she is stunned, and just after she wakes. */
    bombWindow(): boolean {
        if (this.phase === "final") return false;
        return this.stunned || (this.ticks - this.wokeAt <= BOMB_WAKE_GRACE && this.wokeAt >= 0);
    }

    private bombs() {
        const target = this.player.tile;
        const corner = CORNERS.reduce((best, c) => (chebyshev(c, target) < chebyshev(best, target) ? c : best));
        this.fx.projectile(corner, target, "spotanim.kephri_kamikaze_scarab", BOMB_FLIGHT / CYCLES_PER_TICK - 1, BOMB_FLIGHT_SHAPE);
        this.later(BOMB_FLIGHT / CYCLES_PER_TICK - 1, () => {
            this.fx.later(1, () => this.fx.spot("spotanim.kephri_kamikaze_scarab_explode", target));
            this.blast(target);
        });
    }

    // ---- dung strike

    private dungStrike() {
        this.eggsNext = true;
        this.dungTargets = this.player.alive ? [this.player] : [];
        this.dungPending = this.dungTargets.length > 0;
        for (const p of this.dungTargets) this.fx.spot("spotanim.kephri_indicate_player_for_dung", p);
        this.later(INDICATOR_DELAY, () => {
            if (!this.dungPending) return;
            this.dungPending = false;
            this.throwBack(this.dungTargets);
        });
        this.nextAttack = this.ticks + DUNG_ATTACK_GAP;
    }

    /** Where a throw from [from] lands, and the direction it goes. */
    throwPath(from: Tile): { landing: Tile; sx: number; sz: number } {
        const dx = from.x - KEPHRI_CENTRE.x;
        const dz = from.z - KEPHRI_CENTRE.z;
        const adx = Math.abs(dx);
        const adz = Math.abs(dz);
        let sx = Math.sign(dx);
        let sz = Math.sign(dz);
        if (Math.abs(adx - adz) > 1) {
            if (adx > adz) sz = 0;
            else sx = 0;
        }
        if (sx === 0 && sz === 0) sz = -1;
        let landing = from;
        for (let i = 0; i < Math.max(0, TRAVEL_RANGE - Math.max(adx, adz)); i++) {
            const next = translate(landing, sx, sz);
            if (!this.open(next)) break;
            landing = next;
        }
        return { landing, sx, sz };
    }

    private throwBack(players: SimPlayer[]) {
        this.fx.anim(this.kephri, "seq.npc_kephri_attack_special_eggs");
        for (const p of players) {
            if (!p.alive) continue;
            this.fx.message(THROWN_TEXT, "ff289d");
            const from = p.tile;
            const { landing, sx, sz } = this.throwPath(from);
            this.fx.spot("spotanim.stunned_thieving", p);
            if (!sameTile(landing, from)) this.fx.teleport(p, landing);
            p.frozenTicks = Math.max(p.frozenTicks, THROWN_STUN);
            this.layLine(from, landing, sx, sz);
        }
    }

    /** The dung piles that fall along a throw, from where the player stood to where they landed. */
    linePath(start: Tile, landing: Tile, sx: number, sz: number): Tile[] {
        const tiles: Tile[] = [];
        let t = start;
        while (tiles.length < MAX_LINE) {
            tiles.push(t);
            if (sameTile(t, landing)) break;
            t = translate(t, sx, sz);
        }
        return tiles;
    }

    private layLine(start: Tile, landing: Tile, sx: number, sz: number) {
        this.linePath(start, landing, sx, sz).forEach((t, i) => {
            this.fx.spot("spotanim.kephri_dung_drop", t, 0, DROP_GFX_START + DROP_GFX_STEP * i);
            this.later(i < FIRST_BATCH ? PILE_DELAY : PILE_DELAY + 1, () => {
                if (this.open(t)) this.dung.set(tileKey(t), this.fx.addLoc("loc.kephri_dung", t));
            });
        });
    }

    private tickDung() {
        const p = this.player;
        if (!p.alive || !this.dung.has(tileKey(p.tile))) return;
        this.fx.say(p, "Ouch!");
        this.fx.hazard(p, Math.max(1, this.scaling.maxHit(PILE_DAMAGE)), 0, "Dung pile");
        this.shove(p);
    }

    /** Shoves a player off a dung pile to a random open tile, the nearest ring that has one. */
    private shove(p: SimPlayer) {
        for (let radius = 1; radius <= SHOVE_RADIUS; radius++) {
            const ring: Tile[] = [];
            for (let x = -radius; x <= radius; x++)
                for (let z = -radius; z <= radius; z++) {
                    if (Math.max(Math.abs(x), Math.abs(z)) !== radius) continue;
                    const t = translate(p.tile, x, z);
                    if (this.open(t)) ring.push(t);
                }
            if (ring.length === 0) continue;
            this.fx.teleport(p, this.fx.random.pick(ring));
            return;
        }
    }

    // ---- eggs and agile scarabs

    private darkCount(): number {
        if (!this.invocation("lively_larvae")) return DARK_PER_PLAYER * this.teamSize;
        return LIVELY_PER_PLAYER * this.teamSize;
    }

    private layEggs() {
        const tiles = this.fx.random.shuffle(EGG_TILES.filter((t) => this.open(t)));
        const dark = Math.min(tiles.length, this.darkCount());
        const launched = this.eggGeneration;
        tiles.forEach((t, i) => {
            const isDark = i < dark;
            this.fx.projectile(this.kephri, t, isDark ? "spotanim.projectile_dungball01" : "spotanim.projectile_dungball02", EGG_LAND_DELAY, EGG_FLIGHT_SHAPE);
            this.later(EGG_LAND_DELAY, () => {
                if (launched === this.eggGeneration) this.landEgg(t, isDark);
            });
        });
    }

    private landEgg(at: Tile, dark: boolean) {
        const npc = this.spawn(dark ? "npc.kephri_egg_hatch" : "npc.kephri_egg_explode", at, EGG_HP);
        const egg = { npc, dark };
        this.eggs.push(egg);
        this.fx.anim(npc, "seq.nightmare_infection_spotanim_spawn");
        if (sameTile(this.player.tile, at)) this.fx.hazard(this.player, Math.max(1, this.scaling.maxHit(EGG_PLACED_DAMAGE)), 0, "Falling egg");
        this.later(EGG_DETONATE_DELAY, () => this.detonate(egg));
    }

    /** Any player hit breaks an egg outright. */
    hitEgg(npc: SimNpc): number {
        const egg = this.eggs.find((e) => e.npc === npc);
        if (!egg) return 0;
        this.eggs.splice(this.eggs.indexOf(egg), 1);
        const dealt = npc.hp;
        npc.hp = 0;
        this.fx.spot("spotanim.spotanim_dungball_explosion01", npc.tile);
        return dealt;
    }

    private detonate(egg: Egg) {
        const index = this.eggs.indexOf(egg);
        if (index < 0) return;
        this.eggs.splice(index, 1);
        egg.npc.hp = 0;
        if (egg.dark) {
            this.fx.spot("spotanim.spotanim_dungball_explosion01", egg.npc.tile);
            const npc = this.spawn("npc.toa_kephri_scarab_rangekite", egg.npc.tile, AGILE_HP);
            this.agile.push({ npc, path: [] });
            this.fx.anim(npc, "seq.npc_scarab_spawn");
            return;
        }
        for (let dx = -1; dx <= 1; dx++)
            for (let dz = -1; dz <= 1; dz++) this.fx.spot(this.fx.random.pick(EXPLOSIONS), translate(egg.npc.tile, dx, dz), 38);
        if (chebyshev(this.player.tile, egg.npc.tile) <= 1)
            this.fx.hazard(this.player, this.fx.roll(range(0, this.scaling.maxHit(EGG_EXPLOSION))), 0, "Exploding egg");
    }

    hitAgile(npc: SimNpc, damage: number): number {
        const dealt = Math.min(npc.hp, damage);
        npc.hp -= dealt;
        if (!npc.alive) this.agile.splice(this.agile.findIndex((a) => a.npc === npc), 1);
        return dealt;
    }

    /** Agile scarabs run from a player who comes close, two tiles a tick; a dung pile kills one. */
    private tickAgile() {
        for (const scarab of [...this.agile]) {
            scarab.path = [];
            const npc = scarab.npc;
            if (this.dung.has(tileKey(npc.tile))) {
                npc.hp = 0;
                this.agile.splice(this.agile.indexOf(scarab), 1);
                continue;
            }
            if (chebyshev(npc.tile, this.player.tile) > AGILE_FLEE_RANGE) continue;
            const sx = Math.sign(npc.tile.x - this.player.tile.x);
            const sz = Math.sign(npc.tile.z - this.player.tile.z);
            for (let i = 0; i < AGILE_RUN; i++) {
                const options = [translate(npc.tile, sx, sz), translate(npc.tile, sx, 0), translate(npc.tile, 0, sz)].filter(
                    (t) => !sameTile(t, npc.tile) && this.open(t),
                );
                if (options.length === 0) break;
                npc.tile = options[0];
                scarab.path.push(npc.tile);
            }
        }
    }

    // ---- swarms

    private beginSwarms(stun: number, stunTicks: number) {
        const offsets = stun === 1 ? FIRST_STUN_SWARMS : SECOND_STUN_SWARMS;
        this.spawning = true;
        this.faded = false;
        this.anchor = this.fx.random.nextInt(SWARM_ANCHORS.length);
        const triple = this.tripleEvery();
        offsets.forEach((offset, i) => {
            const triples = triple > 0 && (i + 1) % triple === 0;
            this.later(offset, () => {
                if (this.spawning) this.spawnSwarm(triples, false);
            });
        });
        this.later(stunTicks - FADE_BEFORE_WAKE, () => this.fadeSwarms());
    }

    /** Every so many swarms come as a trio at path level 2+, more often higher up. */
    tripleEvery(): number {
        const path = this.scaling.pathLevel;
        return path <= 1 ? 0 : path <= 3 ? 8 : path <= 5 ? 6 : 4;
    }

    private spawnSwarm(triple: boolean, medic: boolean) {
        if (!medic && !this.stunned) return;
        const spanTiles = SWARM_ANCHORS[this.anchor];
        this.anchor = (this.anchor + this.fx.roll(range(1, 2))) % SWARM_ANCHORS.length;
        const tiles = triple ? spanTiles : [this.fx.random.pick(spanTiles)];
        for (const t of tiles) {
            const npc = this.spawn("npc.toa_kephri_shield_scarab", t, SWARM_HP);
            const swarm = { npc, spawned: this.ticks, medic, arrived: false, path: [] };
            this.swarms.push(swarm);
            this.fx.anim(npc, "seq.npc_swarm01_scarab01_spawn01");
            if (this.faded && !medic) this.fade(swarm);
        }
    }

    swarmTargetable(swarm: Swarm): boolean {
        return !swarm.arrived && this.ticks - swarm.spawned >= SWARM_UNTARGETABLE;
    }

    /** Any player hit kills a swarm. */
    hitSwarm(npc: SimNpc): number {
        const swarm = this.swarms.find((s) => s.npc === npc);
        if (!swarm || !this.swarmTargetable(swarm)) return 0;
        this.swarms.splice(this.swarms.indexOf(swarm), 1);
        const dealt = npc.hp;
        npc.hp = 0;
        return dealt;
    }

    private tickMedic() {
        if (this.nextMedic < 0 || this.ticks < this.nextMedic) return;
        this.nextMedic += MEDIC_INTERVAL;
        if (!this.stunned) this.spawnSwarm(false, true);
    }

    private tickSwarms() {
        for (const swarm of [...this.swarms]) {
            swarm.path = [];
            if (swarm.arrived || this.ticks - swarm.spawned < SWARM_UNTARGETABLE) continue;
            const npc = swarm.npc;
            if (chebyshev(npc.tile, KEPHRI_CENTRE) <= SWARM_ARRIVAL) {
                this.arrive(swarm);
                continue;
            }
            const steps = swarm.medic ? MEDIC_SWARM_STEPS : SWARM_STEPS;
            for (let i = 0; i < steps && chebyshev(npc.tile, KEPHRI_CENTRE) > SWARM_ARRIVAL; i++) {
                npc.tile = translate(npc.tile, Math.sign(KEPHRI_CENTRE.x - npc.tile.x), Math.sign(KEPHRI_CENTRE.z - npc.tile.z));
                swarm.path.push(npc.tile);
            }
        }
    }

    private arrive(swarm: Swarm) {
        swarm.arrived = true;
        this.fx.anim(swarm.npc, "seq.npc_swarm01_scarab01_integrate01");
        const perMille = this.fx.roll(swarm.medic ? MEDIC_HEAL : SHIELD_HEAL);
        this.healKephri(Math.floor((this.maxHp * perMille) / 1000));
        this.later(SWARM_REMOVE, () => this.removeSwarm(swarm));
    }

    private removeSwarm(swarm: Swarm) {
        const index = this.swarms.indexOf(swarm);
        if (index >= 0) this.swarms.splice(index, 1);
        swarm.npc.hp = 0;
    }

    /**
     * Swarms still crawling when she is about to wake fall apart without healing her, and so do the
     * last few that come up after (wiki: 28 swarms in the first stun, only the first 18 heal).
     */
    private fadeSwarms() {
        this.faded = true;
        for (const swarm of this.swarms) if (!swarm.arrived && !swarm.medic) this.fade(swarm);
    }

    private fade(swarm: Swarm) {
        swarm.arrived = true;
        this.fx.anim(swarm.npc, "seq.npc_swarm01_scarab01_death01");
        this.later(SWARM_REMOVE, () => this.removeSwarm(swarm));
    }

    // ---- guardians

    private spawnGuardians(stun: number) {
        const overlords = this.invocation("more_overlords");
        const kinds: GuardianKind[] =
            stun === 1 ? ["spitting", ...(overlords ? (["soldier"] as const) : [])] : ["soldier", "arcane", ...(overlords ? (["spitting"] as const) : [])];
        const launched = this.guardianGeneration;
        kinds.forEach((kind, i) => {
            const run = () => {
                if (launched === this.guardianGeneration) this.spawnGuardian(kind);
            };
            if (i === 0) run();
            else this.later(i, run);
        });
    }

    spawnGuardian(kind: GuardianKind): Guardian {
        const npc = this.spawn(GUARDIAN_NPCS[kind], GUARDIAN_TILES[kind], this.scaling.hitpoints(GUARDIAN_HP));
        this.fx.anim(npc, kind === "arcane" ? "seq.npc_scarab_flying_spawn" : "seq.npc_scarab_spawn");
        const guardian: Guardian = {
            npc,
            kind,
            nextAttack: this.ticks + GUARDIAN_FIRST_ATTACK,
            nextHeal: this.ticks + SOLDIER_FIRST_HEAL,
            chargeAt: this.ticks + CHARGE_START,
            relocation: 0,
            hits: 0,
            relocating: false,
            poisoned: false,
        };
        this.guardians.push(guardian);
        return guardian;
    }

    /** A player hit on a guardian; the arcane scarab moves off after a heavy hit or a few hits. */
    hitGuardian(npc: SimNpc, damage: number): number {
        const guardian = this.guardians.find((g) => g.npc === npc);
        if (!guardian || guardian.relocating) return 0;
        const dealt = Math.min(npc.hp, damage);
        npc.hp -= dealt;
        if (!npc.alive) {
            this.guardians.splice(this.guardians.indexOf(guardian), 1);
            return dealt;
        }
        if (guardian.kind === "arcane") {
            guardian.hits++;
            if (damage >= RELOCATE_DAMAGE || guardian.hits >= RELOCATE_BASE_HITS + this.teamSize) this.relocate(guardian);
        }
        return dealt;
    }

    private tickGuardians() {
        for (const guardian of [...this.guardians]) {
            if (!guardian.npc.alive) {
                this.guardians.splice(this.guardians.indexOf(guardian), 1);
                continue;
            }
            if (guardian.kind === "spitting") this.spit(guardian);
            else if (guardian.kind === "soldier") this.soldierHeal(guardian);
            else this.arcane(guardian);
        }
    }

    /** Distance from a 3x3 guardian's nearest tile to [t]. */
    private guardianDistance(guardian: Guardian, t: Tile): number {
        const g = guardian.npc.tile;
        const dx = Math.max(0, g.x - t.x, t.x - (g.x + GUARDIAN_SIZE - 1));
        const dz = Math.max(0, g.z - t.z, t.z - (g.z + GUARDIAN_SIZE - 1));
        return Math.max(dx, dz);
    }

    private spit(guardian: Guardian) {
        if (this.ticks < guardian.nextAttack) return;
        const p = this.player;
        const distance = this.guardianDistance(guardian, p.tile);
        if (!p.alive || distance > SPIT_RANGE) return;
        guardian.nextAttack = this.ticks + SPIT_SPEED;
        this.fx.anim(guardian.npc, "seq.npc_scarab_ranged_attack");
        const flight = Math.max(1, Math.floor((SPIT_FLIGHT_BASE + SPIT_FLIGHT_PER_TILE * distance) / CYCLES_PER_TICK));
        this.fx.projectile(guardian.npc, p, "spotanim.toa_scarab_ranged_projectile01", flight, SCARAB_SHOT);
        this.fx.hazard(p, this.fx.roll(range(0, this.scaling.maxHit(SPIT_MAX))), flight, "Spitting scarab");
        if (!guardian.poisoned) {
            guardian.poisoned = true;
            this.later(flight, () => {
                p.poison = SPIT_POISON;
                this.fx.message("You have been poisoned!");
            });
        }
    }

    private soldierHeal(guardian: Guardian) {
        if (this.ticks < guardian.nextHeal) return;
        guardian.nextHeal = this.ticks + SOLDIER_HEAL_SPEED;
        if (!this.kephri.alive) return;
        const npc = guardian.npc;
        this.fx.projectile(npc, KEPHRI_CENTRE, "spotanim.toa_kephri_melee_heal", 3, HEAL_FLIGHT);
        const share = npc.hp / Math.max(1, npc.maxHp);
        const percent = this.fx.roll(SOLDIER_HEAL);
        this.healKephri(Math.floor(((this.maxHp * percent) / 100) * share));
    }

    private arcane(guardian: Guardian) {
        if (guardian.relocating) return;
        const npc = guardian.npc;
        if (this.ticks === guardian.chargeAt) this.fx.spot("spotanim.toa_kephri_mage_charge", translate(npc.tile, 1, 1));
        if (this.ticks < guardian.chargeAt + CHARGE_TICKS) return;
        const p = this.player;
        if (p.alive) {
            this.fx.projectile(npc, p, "spotanim.toa_kephri_mage_charge", ARCANE_HIT_DELAY, ARCANE_FLIGHT);
            const max = this.scaling.maxHit(ARCANE_MAX);
            let damage = this.fx.roll(range(Math.floor(max / 2), max));
            const prayed = p.protects("magic");
            this.later(ARCANE_HIT_DELAY, () => {
                if (prayed || p.protects("magic")) damage = this.scaling.prayed(damage, BLAST_PENETRATION);
                this.fx.hazard(p, damage, 0, "Arcane scarab", "magic");
            });
        }
        this.relocate(guardian);
    }

    /** Ticks until the arcane scarab's swarm goes off, or null when it isn't charging. */
    arcaneCountdown(guardian: Guardian): number | null {
        if (guardian.relocating || this.ticks < guardian.chargeAt) return null;
        return guardian.chargeAt + CHARGE_TICKS - this.ticks;
    }

    private relocate(guardian: Guardian) {
        if (guardian.relocating) return;
        guardian.relocating = true;
        this.fx.anim(guardian.npc, "seq.npc_scarab_flying_death02");
        const launched = this.guardianGeneration;
        this.later(RELOCATE_DELAY, () => {
            if (launched !== this.guardianGeneration || !guardian.npc.alive) return;
            guardian.relocating = false;
            guardian.relocation = (guardian.relocation + 1) % ARCANE_TILES.length;
            guardian.hits = 0;
            guardian.chargeAt = this.ticks + CHARGE_START;
            guardian.npc.tile = ARCANE_TILES[guardian.relocation];
            this.fx.anim(guardian.npc, "seq.npc_scarab_flying_spawn");
        });
    }
}
