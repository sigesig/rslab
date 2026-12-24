import { CombatStyle, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx, ProjectileHeights, SimLoc } from "../../core/fx.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";
import { ToaScaling } from "../scaling.js";

/**
 * Ba-Ba, the Path of Apmeken boss: melee autos with rockfall, rock throws, shockwaves and baboon
 * discharges between them, a stomp when the player hides under her, and two rolling-stones phases
 * at 66% and 33% where she knocks the player back and rolls rows of boulders down the slope. Port
 * of apmeken/baba/*.kt, checked against the wiki. Tiles are region-local (region 15188, plane 0).
 */

export type BabaPhase = "normal" | "rolling" | "normal_2" | "final";
export type BabaForm = "npc.toa_baba" | "npc.toa_baba_digging" | "npc.toa_baba_coffin";

export const BABA_HP = 380;
export const BABA_SIZE = 5;
export const BABA_TILE = tile(39, 30);
export const BABA_CENTRE = tile(41, 32);
export const CHALLENGE_MIN = tile(23, 25);
export const CHALLENGE_MAX = tile(42, 39);
export const PLAYER_START = tile(25, 32);

export const ATTACK_RATE = 6;
export const FIRST_ATTACK = 7;
export const MELEE_MAX = 24;
const FIRST_ROLL = 0.66;
const SECOND_ROLL = 0.33;
const END_ATTACK_DELAY = 3;

const SPECIAL_AUTOS = 5;
const SPECIAL_MIN = 2;
const SPECIAL_MAX = 5;

const ROCK_EDGE_MIN_X = 27;
const ROCK_EDGE_MAX_X = 34;
const ROCK_NORTH_Z = 38;
const ROCK_SOUTH_Z = 26;
const FALL_TICKS = 6;
const FALL_STEP = 2;
/** When the falling rock is heard to land, in client cycles, by path level tier. */
const ROCK_IMPACT_SOUND = [150, 90, 30];
const SOUND_RANGE = 15;
const IMPACT = 19;
const IMPACT_SPREAD = 5;
const RUBBLE_HP_PER_PLAYER = 10;
export const RUBBLE_SIZE = 3;
export const THROW_DELAY = 13;
export const THROW_LANDS = 6;
const ROCKFALL_COOLDOWN = 50;
const THROW_DAMAGE = 24;
const COVER_RUBBLE = 10;
const COVER_SARCOPHAGUS = 30;
const COVER_BABOON = 12;
export const ROCK_FALLS = ["spotanim.toa_baba_rock_fall", "spotanim.toa_baba_rock_fall_faster", "spotanim.toa_baba_rock_fall_fastest"] as const;
export const THROW_TEXT = "Ba-Ba throws a large boulder at you.";

const SHOCK_REACH = 2;
const SHOCK_REACH_SHAKING = 3;
const SHOCK_WARNING = 5;
const STOMP_WARNING = 2;
const STOMP_UNDER_TICKS = 2;
const STOMP_COOLDOWN = 6;
const SHOCK_DAMAGE = 17;
const SHOCK_SPREAD = 5;
const SHOCK_FALLOFF = 10;
const SHOCK_PAUSE = 3;
export const SHOCK_SHADOWS = ["spotanim.gargboss_debris_shadow_150", "spotanim.gargboss_debris_shadow_120", "spotanim.gargboss_debris_shadow_90", "spotanim.gargboss_debris_shadow_60"] as const;

export const SARCOPHAGUS_HP = 60;
export const SARCOPHAGI: readonly Tile[] = [27, 32, 37, 42].flatMap((x) => [tile(x, 24), tile(x, 40)]);
const BABOON_HP = 10;
const BABOON_RATE = 4;
const BABOON_SHOT = 12;
const SARC_BASH = 20;
const SARC_RAID_PERCENT = 40;
const SPAWN_MIN = tile(27, 27);
const SPAWN_MAX = tile(42, 37);
const ENERGY_INTERVAL = 4;
const ENERGY_LENGTH = 3;
const ENERGY_START = 2;
const ENERGY_DAMAGE = 8;
const ENERGY_SPREAD = 1;
const FAITH_DIVISOR = 5;
const PEEL_DAMAGE = 5;
const PEEL_STUN = 5;
const PIT_MIN_Z = 30;
const PIT_MAX_Z = 34;

export const CASTS = 10;
const CAST_GAP = 8;
const DASH_CASTS = 15;
const DASH_GAP = 6;
export const LANES = 5;
export const LANE_SIZE = 3;
const LANE_BASE_Z = 25;
export const ROW_X = 37;
export const WALL_X = 22;
const PIT_DEPTH = 2;
const KNOCKBACK = 4;
const KNOCKBACK_IMMUNITY = 2;
const FLYBACK_TICKS = 4;
export const TOP_ZONE_X = 39;
const BOULDER_DAMAGE = 14;
const BOULDER_SPREAD = 4;
const BOULDER_HP_BY_PARTY = [25, 36, 47, 55, 62, 70, 77, 85];
const BOULDER_PATH_PERCENT = [100, 110, 125];
const WEAK_LANE_SPREAD = 2;
const ROW_DELAY = 2;
const LANE_OFFSETS = [7, 4, 1, -2, -5];
const JUMP_DELAY = 2;
const SCREAM_DELAY = 2;
const FIRST_CAST_DELAY = 2;
export const SCREAM_TEXT = "Ba-Ba screams and knocks you back!";

/** Her boulder leaves her hands as the throw swings forward and lobs onto the player. */
const ROCK_FLIGHT: ProjectileHeights = { start: 380, end: 31, delay: 60, angle: 40, progress: 64 };
/** The rolling-stones cast: rubble balls tossed up the slope onto each lane's top tile. */
const BALLS_FLIGHT: ProjectileHeights = { start: 200, end: 20, delay: 20, angle: 35 };
/** A baboon's thrown rock (Ba-Ba's baboons and the Path of Apmeken throwers). */
export const BABOON_FLIGHT: ProjectileHeights = { start: 68, end: 146, delay: 20, angle: 14, progress: 32 };
/** An open sarcophagus's energy blasts: each row of the cone launches a little after the one before. */
const ENERGY_FLIGHT = { start: 60, end: 0, angle: 30, progress: 32, travel: 30 };
const ENERGY_STEP_CYCLES = 6;

export interface BabaHooks {
    /** Her melee swing lands next tick: crush, accuracy-rolled, up to [max]; Protect from Melee blocks it. */
    melee(max: number): void;
    /** The player is knocked about: plays [seq] and drops whatever they were doing. */
    knock(seq: string): void;
}

export interface Boulder {
    readonly npc: SimNpc;
    readonly spawned: number;
    readonly cracked: boolean;
    disarmed: boolean;
}

export interface Rubble {
    readonly npc: SimNpc;
}

export interface Sarcophagus {
    readonly npc: SimNpc;
    readonly tile: Tile;
    readonly south: boolean;
    openedAt: number;
    loc: SimLoc | null;
}

export interface BabaBaboon {
    readonly npc: SimNpc;
    raiding: Sarcophagus | null;
    nextPick: number;
    nextBash: number;
    nextShot: number;
}

type Special = "rockfall" | "shockwave" | "discharge";

const inside = (t: Tile, at: Tile, size: number) => t.x >= at.x && t.x < at.x + size && t.z >= at.z && t.z < at.z + size;

export class BabaFight {
    started = false;
    dead = false;
    ticks = 0;
    phase: BabaPhase = "normal";
    form: BabaForm = "npc.toa_baba";
    readonly baba: SimNpc;
    readonly boulders: Boulder[] = [];
    readonly rubble: Rubble[] = [];
    readonly sarcophagi: Sarcophagus[] = [];
    readonly baboons: BabaBaboon[] = [];
    readonly peels = new Map<string, SimLoc>();

    autos = 0;
    rolls = 0;
    /** When her next rock throw replaces an auto, or 0. */
    throwAt = 0;
    /** Ticks she stands still for a shockwave or stomp. */
    busyUntil = 0;
    nextAttack = 0;
    private rows = 0;
    private weakLane = 0;
    private rollExit = false;
    private rockfallReady = 0;
    private lastSpecial: Special | null = null;
    private under = 0;
    private stompReady = 0;
    private immuneUntil = -1;
    private rollId = 0;

    constructor(
        private readonly fx: Fx,
        readonly scaling: ToaScaling,
        private readonly invocation: (key: string) => boolean,
        /** Whether the map lets anything stand on [t]. */
        private readonly floor: (t: Tile) => boolean,
        private readonly player: SimPlayer,
        private readonly hooks: BabaHooks,
        private readonly teamSize = 1,
    ) {
        this.baba = new SimNpc("npc.toa_baba", BABA_TILE, scaling.hitpoints(BABA_HP));
        for (const t of SARCOPHAGI) this.sarcophagi.push({ npc: new SimNpc("npc.toa_baba_sarc_npc", t, SARCOPHAGUS_HP), tile: t, south: t.z < BABA_TILE.z, openedAt: -1, loc: null });
    }

    /** Path level tier: every two levels (wiki), at most 2. */
    get tier(): number {
        return Math.min(2, Math.floor(this.scaling.pathLevel / 2));
    }

    get rolling(): boolean {
        return this.phase === "rolling";
    }

    get canMove(): boolean {
        return this.started && !this.dead && !this.rolling && this.ticks >= this.busyUntil;
    }

    open(t: Tile): boolean {
        return t.x >= CHALLENGE_MIN.x && t.x <= CHALLENGE_MAX.x && t.z >= CHALLENGE_MIN.z && t.z <= CHALLENGE_MAX.z && this.floor(t);
    }

    start() {
        if (this.started) return;
        this.started = true;
        this.nextAttack = this.ticks + FIRST_ATTACK;
        this.fx.anim(this.baba, "seq.npc_mandrill_spawn01");
    }

    tick() {
        this.ticks++;
        if (!this.started || this.dead) return;
        this.tickBoulders();
        this.tickBaboons();
        this.tickSarcophagi();
        this.tickPeels();
        this.stompIfDue();
        this.checkRolls();
    }

    // ---- her turn

    /**
     * Her attack when the engine says she may swing ([beside] the player) or the turn falls due:
     * a due rock throw goes first, then an auto. Returns what she did, or null to hold.
     */
    attackTurn(beside: boolean): "auto" | "throw" | null {
        if (!this.started || this.dead || this.rolling || this.ticks < this.busyUntil || this.ticks < this.nextAttack) return null;
        if (this.throwAt !== 0 && this.ticks >= this.throwAt) {
            this.rockThrow();
            this.nextAttack = this.ticks + ATTACK_RATE;
            return "throw";
        }
        if (!beside) return null;
        this.fx.anim(this.baba, "seq.npc_baba_attack_melee");
        this.meleeRoar();
        this.hooks.melee(this.scaling.maxHit(MELEE_MAX));
        this.autos++;
        this.nextAttack = this.ticks + ATTACK_RATE;
        if (this.autos === 1 || this.autos % SPECIAL_AUTOS === 0) {
            const delay = SPECIAL_MIN + this.fx.random.nextInt(SPECIAL_MAX - SPECIAL_MIN + 1);
            this.fx.later(delay, () => this.special());
        }
        return "auto";
    }

    /** Whether a due rock throw lets her attack from anywhere. */
    get throwDue(): boolean {
        return this.throwAt !== 0 && this.ticks >= this.throwAt;
    }

    special() {
        if (this.rolling || this.dead) return;
        if (this.autos === 1) {
            this.rockfall();
            return;
        }
        const options: Special[] = [];
        if (this.ticks >= this.rockfallReady && this.lastSpecial !== "rockfall") options.push("rockfall");
        if (this.lastSpecial !== "shockwave") options.push("shockwave");
        if (this.baboonsAlive === 0 && this.lastSpecial !== "discharge") options.push("discharge");
        if (options.length === 0) return;
        const pick = this.fx.random.pick(options);
        if (pick === "rockfall") this.rockfall();
        else if (pick === "shockwave") {
            this.lastSpecial = "shockwave";
            this.shockwave(this.player.tile, this.invocation("shaking_things_up") ? SHOCK_REACH_SHAKING : SHOCK_REACH, SHOCK_WARNING);
        } else this.discharge();
    }

    // ---- rockfall, rubble and the rock throw

    rockfall() {
        this.lastSpecial = "rockfall";
        this.rockfallReady = this.ticks + ROCKFALL_COOLDOWN;
        this.throwAt = this.ticks + THROW_DELAY;
        this.fx.anim(this.baba, "seq.npc_baba_attack_melee");
        this.meleeRoar();
        this.fx.sound("synth.toa_baba_circular_rocks_falling_01");
        this.fx.sound("synth.toa_baba_circular_rocks_impact_01", undefined, undefined, ROCK_IMPACT_SOUND[this.tier]);
        const edge = (z: number) => tile(ROCK_EDGE_MIN_X + this.fx.random.nextInt(ROCK_EDGE_MAX_X - ROCK_EDGE_MIN_X + 1), z);
        this.marker(this.player.tile, false);
        this.marker(edge(ROCK_NORTH_Z), true);
        this.marker(edge(ROCK_SOUTH_Z), true);
    }

    /** The three sounds her swipe makes a tick after it starts (recorded on her phantom, Scim.GG). */
    private meleeRoar() {
        this.fx.later(1, () => {
            if (this.dead) return;
            for (const roar of ["synth.toa_baba_attack_melee_roar_01", "synth.toa_baba_attack_melee_movement_01", "synth.toa_baba_attack_melee_high_pitched_tone_01"]) this.fx.sound(roar, this.baba, SOUND_RANGE);
        });
    }

    private marker(at: Tile, rubble: boolean) {
        const fall = FALL_TICKS - FALL_STEP * this.tier;
        this.fx.spot(ROCK_FALLS[this.tier], at);
        const roll = this.rollId;
        this.fx.later(fall, () => {
            if (this.rolling || roll !== this.rollId || this.dead) return;
            if (sameTile(this.player.tile, at) && this.player.alive) this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(IMPACT, IMPACT_SPREAD)), 1, "Falling rock");
            if (rubble) this.spawnRubble(at);
        });
    }

    spawnRubble(marker: Tile) {
        const origin = translate(marker, -1, -1);
        if (this.rubble.some((r) => r.npc.tile.z === origin.z)) return;
        if (inside(this.player.tile, origin, RUBBLE_SIZE)) this.pushOut(origin);
        this.rubble.push({ npc: new SimNpc("npc.toa_baba_rubble", origin, RUBBLE_HP_PER_PLAYER * this.teamSize) });
    }

    private pushOut(origin: Tile) {
        const from = this.player.tile;
        let best: Tile | null = null;
        for (let dx = -1; dx <= RUBBLE_SIZE; dx++)
            for (let dz = -1; dz <= RUBBLE_SIZE; dz++) {
                if (dx >= 0 && dx < RUBBLE_SIZE && dz >= 0 && dz < RUBBLE_SIZE) continue;
                const t = translate(origin, dx, dz);
                if (!this.open(t) || this.rubbleAt(t)) continue;
                if (!best || chebyshev(t, from) < chebyshev(best, from)) best = t;
            }
        if (!best) return;
        this.hooks.knock("seq.human_knockdown");
        this.fx.teleport(this.player, best);
    }

    /** Whether a rubble pile covers [t]; rubble blocks players. */
    rubbleAt(t: Tile): boolean {
        return this.rubble.some((r) => inside(t, r.npc.tile, RUBBLE_SIZE));
    }

    private rockThrow() {
        this.throwAt = 0;
        this.fx.anim(this.baba, "seq.npc_mandrill_attack_ranged_01");
        this.fx.message(THROW_TEXT, "ff289d");
        this.fx.projectile(this.baba, this.player, "spotanim.toa_baba_ranged_travel", THROW_LANDS, ROCK_FLIGHT);
        const roll = this.rollId;
        this.fx.later(THROW_LANDS, () => {
            if (!this.rolling && roll === this.rollId && !this.dead) this.resolveThrow();
        });
    }

    resolveThrow() {
        if (!this.player.alive) return;
        const at = this.player.tile;
        const rubble = this.rubble.find((r) => {
            const dx = at.x - r.npc.tile.x;
            const dz = at.z - r.npc.tile.z;
            return dx >= -1 && dx <= RUBBLE_SIZE && dz >= -1 && dz <= RUBBLE_SIZE;
        });
        if (rubble) {
            this.damageRubble(rubble, COVER_RUBBLE);
            return;
        }
        const baboon = this.baboons.find((b) => b.npc.alive && chebyshev(b.npc.tile, at) <= 1);
        if (baboon) {
            baboon.npc.hp = Math.max(0, baboon.npc.hp - COVER_BABOON);
            return;
        }
        const sarc = this.sarcophagi.find((s) => s.openedAt < 0 && chebyshev(s.tile, at) <= 1);
        if (sarc) {
            this.bashSarcophagus(sarc, COVER_SARCOPHAGUS);
            return;
        }
        this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(THROW_DAMAGE / this.teamSize, 0)), 0, "Thrown rock");
    }

    private damageRubble(r: Rubble, damage: number) {
        r.npc.hp = Math.max(0, r.npc.hp - damage);
        if (r.npc.hp > 0) return;
        this.removeRubble(r);
        if (!this.rolling && this.throwAt === 0) this.rockfall();
    }

    private removeRubble(r: Rubble) {
        const i = this.rubble.indexOf(r);
        if (i >= 0) this.rubble.splice(i, 1);
    }

    // ---- shockwave and stomp

    /** The rings of a shockwave round [centre]: whole squares, the outermost only its cross. */
    static rings(centre: Tile, reach: number): Tile[][] {
        const rings: Tile[][] = [];
        for (let d = 0; d <= reach; d++) {
            const ring: Tile[] = [];
            for (let dx = -d; dx <= d; dx++)
                for (let dz = -d; dz <= d; dz++) {
                    if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
                    if (d === reach && dx !== 0 && dz !== 0) continue;
                    ring.push(translate(centre, dx, dz));
                }
            rings.push(ring);
        }
        return rings;
    }

    shockwave(centre: Tile, reach: number, warning: number) {
        const rings = BabaFight.rings(centre, reach).map((ring) => ring.filter((t) => this.open(t)));
        this.busyUntil = this.ticks + warning + SHOCK_PAUSE + 1;
        this.fx.anim(this.baba, "seq.npc_baba_attack_melee");
        for (let d = 0; d <= reach; d++) {
            const shadow = SHOCK_SHADOWS[Math.min(d, SHOCK_SHADOWS.length - 1)];
            const arms = d === 0 ? [centre] : [translate(centre, d, 0), translate(centre, -d, 0), translate(centre, 0, d), translate(centre, 0, -d)];
            for (const t of arms) if (this.open(t)) this.fx.spot(shadow, t);
        }
        const roll = this.rollId;
        this.fx.later(warning, () => {
            if (this.dead || roll !== this.rollId) return;
            this.fx.anim(this.baba, "seq.npc_baba_attack_melee");
            rings.forEach((ring, d) => {
                const base = Math.floor((SHOCK_DAMAGE * (100 - SHOCK_FALLOFF * d)) / 100);
                for (const t of ring) {
                    this.fx.spot("spotanim.darkbow_smoke_arrow_impact", t);
                    if (sameTile(t, this.player.tile) && this.player.alive) this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(base, SHOCK_SPREAD)), 1, "Shockwave");
                }
            });
        });
    }

    private stompIfDue() {
        if (this.rolling) return;
        this.under = inside(this.player.tile, this.baba.tile, BABA_SIZE) ? this.under + 1 : 0;
        if (this.under < STOMP_UNDER_TICKS || this.ticks < this.stompReady || this.ticks < this.busyUntil) return;
        this.under = 0;
        this.stompReady = this.ticks + STOMP_COOLDOWN;
        this.shockwave(translate(this.baba.tile, 2, 2), SHOCK_REACH_SHAKING, STOMP_WARNING);
    }

    // ---- baboons and sarcophagi

    get baboonsAlive(): number {
        return this.baboons.filter((b) => b.npc.alive).length;
    }

    discharge() {
        if (this.baboonsAlive > 0) return;
        this.lastSpecial = "discharge";
        this.fx.anim(this.baba, "seq.npc_mandrill_attack_magic");
        const count = Math.floor((this.teamSize + 1) / 2);
        const tiles: Tile[] = [];
        for (let x = SPAWN_MIN.x; x <= SPAWN_MAX.x; x++)
            for (let z = SPAWN_MIN.z; z <= SPAWN_MAX.z; z++) {
                const t = tile(x, z);
                const dx = x - this.baba.tile.x;
                const dz = z - this.baba.tile.z;
                if (dx >= -1 && dx <= BABA_SIZE && dz >= -1 && dz <= BABA_SIZE) continue;
                if (this.open(t) && !this.rubbleAt(t) && !sameTile(t, this.player.tile)) tiles.push(t);
            }
        for (const t of this.fx.random.shuffle(tiles).slice(0, count))
            this.baboons.push({ npc: new SimNpc("npc.toa_baba_baboon", t, BABOON_HP), raiding: null, nextPick: this.ticks, nextBash: this.ticks, nextShot: this.ticks + BABOON_RATE });
    }

    /** Any player hit on one of her baboons lands its max: it dies (wiki). */
    hitBaboon(npc: SimNpc): number {
        const dealt = npc.hp;
        npc.hp = 0;
        return dealt;
    }

    /** A baboon's turn when the engine lets it shoot; false while it is off raiding a sarcophagus. */
    baboonShot(npc: SimNpc): boolean {
        const b = this.baboons.find((o) => o.npc === npc);
        if (!b || b.raiding || !npc.alive || this.ticks < b.nextShot) return false;
        b.nextShot = this.ticks + BABOON_RATE;
        const flight = 1 + Math.floor((3 + chebyshev(npc.tile, this.player.tile)) / 6);
        this.fx.anim(npc, "seq.npc_mandrill_attack_ranged_02");
        this.fx.projectile(npc, this.player, "spotanim.toa_baboon_ranged_travel_1", flight, BABOON_FLIGHT);
        this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(BABOON_SHOT, 0)), flight, "Baboon");
        return true;
    }

    isRaiding(npc: SimNpc): boolean {
        return !!this.baboons.find((b) => b.npc === npc)?.raiding;
    }

    private tickBaboons() {
        for (let i = this.baboons.length - 1; i >= 0; i--) {
            const b = this.baboons[i];
            if (b.npc.alive) continue;
            this.baboons.splice(i, 1);
            if (this.invocation("jungle_japes")) this.dropPeels(b.npc.tile);
        }
        const closed = this.sarcophagi.filter((s) => s.openedAt < 0);
        for (const b of this.baboons) {
            if (b.raiding && b.raiding.openedAt >= 0) b.raiding = null;
            if (b.raiding) {
                this.raid(b, b.raiding);
                continue;
            }
            if (this.ticks < b.nextPick) continue;
            b.nextPick = this.ticks + BABOON_RATE;
            if (closed.length > 0 && this.fx.random.nextInt(100) < SARC_RAID_PERCENT) {
                b.raiding = closed.reduce((a, s) => (chebyshev(b.npc.tile, s.tile) < chebyshev(b.npc.tile, a.tile) ? s : a));
            }
        }
    }

    private raid(b: BabaBaboon, sarc: Sarcophagus) {
        if (chebyshev(b.npc.tile, sarc.tile) > 1) {
            const here = b.npc.tile;
            const step = translate(here, Math.sign(sarc.tile.x - here.x), Math.sign(sarc.tile.z - here.z));
            const options = [step, translate(here, step.x - here.x, 0), translate(here, 0, step.z - here.z)];
            const next = options.find((t) => !sameTile(t, here) && !sameTile(t, sarc.tile) && (this.open(t) || chebyshev(t, sarc.tile) <= 1) && !this.rubbleAt(t) && !sameTile(t, this.player.tile));
            if (next) b.npc.tile = next;
            return;
        }
        if (this.ticks < b.nextBash) return;
        b.nextBash = this.ticks + BABOON_RATE;
        this.fx.anim(b.npc, "seq.npc_mandrill_attack_melee");
        this.bashSarcophagus(sarc, SARC_BASH);
        if (sarc.openedAt < 0 && this.fx.random.nextInt(100) >= SARC_RAID_PERCENT) b.raiding = null;
    }

    private bashSarcophagus(sarc: Sarcophagus, damage: number) {
        sarc.npc.hp = Math.max(0, sarc.npc.hp - damage);
        if (sarc.npc.hp <= 0 && sarc.openedAt < 0) this.openSarcophagus(sarc);
    }

    private openSarcophagus(sarc: Sarcophagus) {
        sarc.openedAt = this.ticks;
        sarc.loc = this.fx.addLoc("loc.toa_baba_coffin_open", sarc.tile);
        for (const b of this.baboons) if (b.raiding === sarc) b.raiding = null;
    }

    private tickSarcophagi() {
        for (const sarc of this.sarcophagi) {
            if (sarc.openedAt < 0 || (this.ticks - sarc.openedAt) % ENERGY_INTERVAL !== 0) continue;
            const dz = sarc.south ? 1 : -1;
            const cone: Tile[] = [];
            for (let step = 0; step < ENERGY_LENGTH; step++)
                for (let dx = -this.tier; dx <= this.tier; dx++) {
                    const t = translate(sarc.tile, dx, dz * (ENERGY_START + step));
                    cone.push(t);
                    this.fx.projectile(sarc.tile, t, "spotanim.toa_baba_skull_proj", 1, { ...ENERGY_FLIGHT, delay: step * ENERGY_STEP_CYCLES });
                }
            this.fx.later(1, () => {
                if (this.dead || !this.player.alive) return;
                if (cone.some((t) => sameTile(t, this.player.tile))) this.energyHit();
            });
        }
    }

    private energyHit() {
        let base = ENERGY_DAMAGE;
        if (this.invocation("gotta_have_faith")) base += Math.floor((this.player.baseStats.prayer - this.player.stats.prayer) / FAITH_DIVISOR);
        this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(base, ENERGY_SPREAD)), 0, "Sarcophagus blast");
    }

    private dropPeels(at: Tile) {
        for (const t of [at, translate(at, 1, 0)]) {
            const key = tileKey(t);
            if (this.peels.has(key)) continue;
            this.peels.set(key, this.fx.addLoc("loc.toa_baba_banana_peel", t));
        }
    }

    private tickPeels() {
        const key = tileKey(this.player.tile);
        const peel = this.peels.get(key);
        if (!peel || !this.player.alive) return;
        this.peels.delete(key);
        this.fx.delLoc(peel);
        this.hooks.knock("seq.human_knockdown");
        this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(PEEL_DAMAGE, 0)), 0, "Banana peel");
        this.player.frozenTicks = Math.max(this.player.frozenTicks, PEEL_STUN);
    }

    // ---- rolling stones

    private checkRolls() {
        if (this.rolling) return;
        const left = this.baba.hp / this.baba.maxHp;
        if ((this.phase === "normal" && left < FIRST_ROLL) || (this.phase === "normal_2" && left < SECOND_ROLL)) this.rollEntry();
    }

    private rollEntry() {
        this.rollId++;
        const roll = this.rollId;
        this.phase = "rolling";
        this.throwAt = 0;
        this.rollExit = false;
        this.rows = 0;
        this.rubble.length = 0;
        this.busyUntil = 0;
        this.fx.later(JUMP_DELAY, () => {
            if (roll !== this.rollId) return;
            this.fx.anim(this.baba, "seq.npc_mandrill_attack_special_jump01");
            this.baba.tile = BABA_TILE;
            this.fx.later(SCREAM_DELAY, () => {
                if (roll !== this.rollId) return;
                this.fx.message(SCREAM_TEXT, "ff289d");
                this.form = "npc.toa_baba_digging";
                this.flyback();
                this.fx.later(FIRST_CAST_DELAY, () => this.castLoop(roll, 0));
            });
        });
    }

    private flyback() {
        const p = this.player;
        if (!p.alive) return;
        this.hooks.knock("seq.human_troll_flyback_merge");
        this.fx.spot("spotanim.stunned_thieving", p, 124);
        const intoPit = this.invocation("mind_the_gap") && p.tile.z >= PIT_MIN_Z && p.tile.z <= PIT_MAX_Z;
        const destX = intoPit ? WALL_X - PIT_DEPTH : WALL_X;
        p.frozenTicks = Math.max(p.frozenTicks, FLYBACK_TICKS);
        if (p.tile.x !== destX) this.fx.teleport(p, tile(destX, p.tile.z));
        if (intoPit) this.fx.later(FLYBACK_TICKS, () => this.dropInPit());
    }

    private dropInPit() {
        if (!this.player.alive) return;
        this.fx.message("You fall into the pit!", "ff3045");
        this.fx.hazard(this.player, this.player.hp, 0, "Pit");
    }

    private castLoop(roll: number, cast: number) {
        if (roll !== this.rollId || !this.rolling) return;
        const dash = this.invocation("boulderdash");
        const casts = dash ? DASH_CASTS : CASTS;
        const gap = dash ? DASH_GAP : CAST_GAP;
        if (cast >= casts) {
            this.fx.later(gap, () => roll === this.rollId && this.rollEnd());
            return;
        }
        if (!this.rollExit) {
            this.fx.anim(this.baba, "seq.npc_mandrill_attack_special_ranged01");
            const from = translate(BABA_TILE, 1, 3);
            for (const dz of LANE_OFFSETS) this.fx.projectile(from, translate(BABA_TILE, 0, dz), "spotanim.toa_baba_balls_travel", ROW_DELAY, BALLS_FLIGHT);
            this.fx.later(ROW_DELAY, () => roll === this.rollId && this.rolling && this.spawnRow(this.nextWeakLane()));
        }
        this.fx.later(gap, () => this.castLoop(roll, cast + 1));
    }

    nextWeakLane(): number {
        const lane =
            this.rows === 0
                ? 1 + this.fx.random.nextInt(LANES - 2)
                : Math.max(0, Math.min(LANES - 1, this.weakLane - WEAK_LANE_SPREAD + this.fx.random.nextInt(WEAK_LANE_SPREAD * 2 + 1)));
        this.weakLane = lane;
        this.rows++;
        return lane;
    }

    spawnRow(crackedLane: number) {
        const party = Math.min(BOULDER_HP_BY_PARTY.length - 1, Math.max(0, this.teamSize - 1));
        const hp = Math.floor((BOULDER_HP_BY_PARTY[party] * BOULDER_PATH_PERCENT[this.tier]) / 100);
        for (let lane = 0; lane < LANES; lane++) {
            const cracked = lane === crackedLane;
            const npc = new SimNpc(cracked ? "npc.toa_baba_boulder_weak" : "npc.toa_baba_boulder", tile(ROW_X, LANE_BASE_Z + lane * LANE_SIZE), hp);
            this.boulders.push({ npc, spawned: this.ticks, cracked, disarmed: false });
        }
    }

    /** A player's hit on a boulder; a ranged hit on the cracked one always destroys it. */
    hitBoulder(npc: SimNpc, rolled: number, style: CombatStyle): number {
        const boulder = this.boulders.find((b) => b.npc === npc);
        if (!boulder) return 0;
        const damage = boulder.cracked && style === "ranged" ? npc.hp : Math.min(npc.hp, rolled);
        if (boulder.cracked && style === "ranged") boulder.disarmed = true;
        npc.hp -= damage;
        return damage;
    }

    private tickBoulders() {
        for (let i = this.boulders.length - 1; i >= 0; i--) {
            const b = this.boulders[i];
            if (!b.npc.alive) {
                this.boulders.splice(i, 1);
                continue;
            }
            if (b.spawned === this.ticks) continue;
            this.flatten(b);
            if (b.npc.tile.x <= WALL_X) {
                b.npc.hp = 0;
                this.boulders.splice(i, 1);
                continue;
            }
            b.npc.tile = translate(b.npc.tile, -1, 0);
        }
    }

    private flatten(b: Boulder) {
        const at = b.npc.tile;
        for (const baboon of this.baboons) if (inside(baboon.npc.tile, at, LANE_SIZE)) baboon.npc.hp = 0;
        for (const r of [...this.rubble]) if (Math.abs(r.npc.tile.x - at.x) < RUBBLE_SIZE && Math.abs(r.npc.tile.z - at.z) < RUBBLE_SIZE) this.removeRubble(r);
        if (b.disarmed || !this.player.alive || this.ticks <= this.immuneUntil || !inside(this.player.tile, at, LANE_SIZE)) return;
        this.immuneUntil = this.ticks + KNOCKBACK_IMMUNITY;
        this.knockback();
    }

    private knockback() {
        const p = this.player;
        const landing = p.tile.x - KNOCKBACK;
        const intoPit = this.invocation("mind_the_gap") && landing < WALL_X && p.tile.z >= PIT_MIN_Z && p.tile.z <= PIT_MAX_Z;
        const destX = intoPit ? WALL_X - 1 : Math.max(WALL_X, landing);
        if (!intoPit) this.hooks.knock("seq.human_knockdown");
        if (destX !== p.tile.x) this.fx.teleport(p, tile(destX, p.tile.z));
        if (intoPit) {
            this.dropInPit();
            return;
        }
        this.fx.hazard(p, this.fx.roll(this.scaling.hazard(BOULDER_DAMAGE, BOULDER_SPREAD)), 1, "Rolling boulder");
    }

    private rollEnd() {
        if (!this.rolling) return;
        this.rollId++;
        this.fx.anim(this.baba, "seq.npc_mandrill_attack_special_end01");
        this.rolls++;
        this.rows = 0;
        this.rollExit = false;
        this.phase = this.rolls >= 2 ? "final" : "normal_2";
        this.form = this.rolls >= 2 ? "npc.toa_baba_coffin" : "npc.toa_baba";
        this.nextAttack = this.ticks + END_ATTACK_DELAY;
    }

    // ---- hits on her

    /**
     * A player's hit on Ba-Ba. She can't die before her second roll: hits that would kill her leave
     * her on 1, except a melee hit from the top of the slope that ends the last roll. A melee hit
     * from the top while she rolls stops the boulders early.
     */
    hitBaba(rolled: number, style: CombatStyle, from: Tile): number {
        if (!this.started || this.dead) return 0;
        const fromTop = style === "melee" && from.x >= TOP_ZONE_X;
        const endsLastRoll = this.rolling && this.rolls === 1 && fromTop && this.form === "npc.toa_baba_digging";
        const mustSurvive = this.rolling || this.rolls < 2;
        let damage = Math.min(this.baba.hp, Math.max(0, rolled));
        if (mustSurvive && !endsLastRoll && damage >= this.baba.hp) damage = Math.max(0, this.baba.hp - 1);
        this.baba.hp -= damage;
        if (this.rolling && fromTop && this.form === "npc.toa_baba_digging" && !this.rollExit) {
            this.rollExit = true;
            const roll = this.rollId;
            this.fx.later(1, () => roll === this.rollId && this.rollEnd());
        }
        if (this.baba.hp <= 0) this.die();
        return damage;
    }

    private die() {
        this.dead = true;
        this.rollId++;
        this.boulders.forEach((b) => (b.npc.hp = 0));
        this.boulders.length = 0;
        this.rubble.length = 0;
        this.baboons.forEach((b) => (b.npc.hp = 0));
        this.baboons.length = 0;
        for (const peel of this.peels.values()) this.fx.delLoc(peel);
        this.peels.clear();
        for (const s of this.sarcophagi) if (s.loc) this.fx.delLoc(s.loc);
        this.fx.anim(this.baba, "seq.npc_mandrill_despawn01");
        this.fx.message("Challenge complete: Ba-Ba", "00ff00");
    }
}
