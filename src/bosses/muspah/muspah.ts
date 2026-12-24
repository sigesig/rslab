import { Protection, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";

/**
 * The Phantom Muspah (Ghorrock Dungeon): a 5x5 boss that swaps between a ranged form and a melee
 * form as it takes damage, slams spikes into the arena on every swap, uses Lightning Clouds and
 * Homing Spikes at 75% and 50%, and below 127 hitpoints teleports to the centre for a shockwave
 * only spikes stop before raising a Soul Split prayer shield. Port of the lab server's
 * content/bosses/muspah checked against the wiki (Phantom Muspah, Phantom Muspah/Strategies,
 * Corruption (status)); where they differ the wiki wins. Tiles are region-local (region 11330,
 * plane 0), x east and z north.
 */

export type Form = "ranged" | "melee" | "teleport" | "shield" | "final";

export type AttackStyle = "ranged" | "magic" | "melee";

export type Special = "clouds" | "homing";

export const MAX_HP = 850;
export const SIZE = 5;
/** Its south-west tile in the middle of the arena; the 8 wiki "shockwave" tiles ring its centre. */
export const HOME = tile(29, 32);
export const CENTRE = translate(HOME, 2, 2);
export const PLAYER_START = tile(31, 25);
/** The arena floor's bounding box; [MuspahFight.open] says which of its tiles are floor. */
export const ARENA = { minX: 20, maxX: 43, minZ: 23, maxZ: 44 } as const;

export interface FormRules {
    readonly npc: string;
    readonly speed: number;
    readonly rangedMax: number;
    readonly magicMax: number;
    readonly meleeMax: number;
}

/** Infobox: attack speeds and max hits per form. */
export const FORMS: Record<Form, FormRules> = {
    ranged: { npc: "npc.muspah", speed: 6, rangedMax: 61, magicMax: 72, meleeMax: 0 },
    melee: { npc: "npc.muspah_melee", speed: 5, rangedMax: 0, magicMax: 0, meleeMax: 34 },
    teleport: { npc: "npc.muspah_teleport", speed: 5, rangedMax: 0, magicMax: 0, meleeMax: 0 },
    shield: { npc: "npc.muspah_soulsplit", speed: 5, rangedMax: 72, magicMax: 79, meleeMax: 0 },
    final: { npc: "npc.muspah_final", speed: 5, rangedMax: 72, magicMax: 79, meleeMax: 0 },
};

export const RANGED_SWITCH_DAMAGE = 100;
export const MELEE_SWITCH_DAMAGE = 80;
/** After its first swap a form also needs this many damaging hits before the next (wiki, July 2026). */
export const SWITCH_HITS = 4;
export const SPECIAL_HP = [637, 425] as const;
/** Ticks after a swap or special before a special can start (server: 1 + 5). */
export const SPECIAL_GAP = 6;
export const FINAL_HP = 127;
export const SHIELD_POINTS = 75;
export const SHIELD_DRAIN_PER_ATTACK = 2;
/** Enchanted sapphire bolts' Clear Mind: 1 time in 4, a tenth of the shielded form's 336 Ranged (wiki: about 33). */
export const CLEAR_MIND_CHANCE = 4;
export const CLEAR_MIND_DRAIN = 33;
/** Defence drains stop at 125 and the shield resets it to 200 (wiki strategies). */
export const DEFENCE = 200;
export const DEFENCE_FLOOR = 125;
export const RANGED_REACH = 10;
/** Its ranged and magic attacks, 5 to 1 (server weights). */
export const MAGIC_CHANCE = 6;
export const RANGED_FLIGHT = 3;
/**
 * Projectile launch points from the server's projectile configs (heights x4 into cache units, 128 a
 * tile): the spit leaves its mouth 1 tile up and 244 units in front of its middle, the orb 400 up over it.
 */
export const RANGED_PROJECTILE = { start: 128, end: 100, delay: 26, travel: 34, angle: 5 } as const;
export const SPIT_FORWARD = 244;
export const MAGIC_PROJECTILE = { start: 400, end: 96, delay: 24, travel: 30, angle: 5 } as const;
/** Magic: the orb leaves 2 ticks into the cast and lands 2 later; Protect from Magic counts on tick 3 (wiki shield cycle). */
export const MAGIC_LAUNCH = 2;
export const MAGIC_CHECK = 3;
export const MAGIC_LAND = 4;
/** Its melee lands as it swings (the step-back method's tick list). */
export const MELEE_DELAY = 0;

/** Each tick it stands still adds 1 to the melee max hit and 5% that gets through Protect from Melee. */
export const STILL_DAMAGE_CAP = 20;
export const STILL_PENETRATION_CAP = 50;

export const SPIKE_WARNING = 2;
export const SPIKE_RISE = 1;
export const SPIKE_DAMAGE = { min: 15, max: 25 } as const;
export const SPIKE_HEAL = 0.75;
export const SPIKE_SCATTER = { min: 2, max: 4 } as const;
export const SPIKE_RADIUS = 8;

export const HOMING_COUNT = { min: 2, max: 4 } as const;
export const HOMING_STEP = 2;
export const HOMING_LIFETIME = 34;
export const HOMING_DAMAGE = { min: 8, max: 16 } as const;

export const TELEPORT_WINDUP = 4;
/** Where it blinks to during Lightning Clouds, from its home tile (server), then the north-east. */
export const TELEPORT_HOPS: readonly (readonly [number, number])[] = [
    [10, -1],
    [-4, 5],
    [1, -9],
    [8, 5],
    [-6, -1],
    [7, -7],
    [2, 4],
    [-5, -8],
];
export const TELEPORT_RETURN: readonly [number, number] = [6, 5];
export const CLOUDS_PER_HOP = { min: 2, max: 4 } as const;
export const CLOUD_LIFETIME = { min: 3, max: 6 } as const;
export const CLOUD_MAX = 20;
/** The wiki's tile markers: the "optimal" tile no lightning cloud crosses. */
export const CLOUD_SAFE_TILES: readonly Tile[] = [tile(28, 29)];

/** Shockwave: arrive, wind up, release 3 ticks after arriving, shield 2 later (the wiki's 5-tick window). */
export const SHOCKWAVE_ARRIVE = 4;
export const SHOCKWAVE_RELEASE = 3;
export const SHOCKWAVE_SHIELD = 5;
export const SHOCKWAVE_RADIUS = 20;
export const SHOCKWAVE_MAX = 80;

/** Corruption: 3, 6 and 9 prayer 10, 20 and 30 ticks after a magic hit; the shockwave's is twice that (guess). */
export const CORRUPTION_BASE = 3;
export const SHOCKWAVE_CORRUPTION_BASE = 6;
export const CORRUPTION_INTERVAL = 10;

/** Post-shield: spikes grow every 4 attacks; the shield breaking grows a large batch. */
export const FINAL_SPIKE_EVERY = 4;
export const FINAL_GROWTH = { min: 3, max: 5 } as const;
export const SHIELD_BREAK_GROWTH = { min: 6, max: 8 } as const;
export const DEATH_CLEANUP = 5;

export const MESSAGES = {
    corrupted: "You have been corrupted!",
    shield: "The Phantom Muspah's prayer shield flares up!",
    shieldBreak: "The Phantom Muspah's prayer shield shatters!",
    skip: "The Phantom Muspah fails to raise its shield!",
} as const;

export type SpikeStage = "warning" | "rising" | "solid" | "homing";

export interface Spike {
    readonly id: number;
    tile: Tile;
    stage: SpikeStage;
    /** Tick the current stage ends (warning, rising), or the homing spike hardens. */
    until: number;
    nextMove: number;
}

export interface Cloud {
    readonly id: number;
    tile: Tile;
    readonly dir: readonly [number, number];
    ticksLeft: number;
}

/** A due prayer drain from corruption. */
interface Drain {
    at: number;
    amount: number;
}

/** Rolls one of its attacks against the player: accuracy then 0..max, as the engine does. */
export type AttackRoll = (style: AttackStyle, max: number) => number;

export const DIRECTIONS: readonly (readonly [number, number])[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
];

/** The tiles [sw] covers as a 5x5. */
export function footprint(sw: Tile, size = SIZE): Tile[] {
    const tiles: Tile[] = [];
    for (let dx = 0; dx < size; dx++) for (let dz = 0; dz < size; dz++) tiles.push(translate(sw, dx, dz));
    return tiles;
}

export function under(sw: Tile, t: Tile, size = SIZE): boolean {
    return t.x >= sw.x && t.x < sw.x + size && t.z >= sw.z && t.z < sw.z + size;
}

/**
 * The tiles of one shockwave ray from [centre] to [end]: Bresenham, plus both side tiles of every
 * diagonal step so a ray can't slip between two spikes touching at a corner (server).
 */
export function rayTiles(centre: Tile, end: Tile): Tile[] {
    const tiles: Tile[] = [centre];
    let { x, z } = centre;
    const dx = Math.abs(end.x - x);
    const dz = Math.abs(end.z - z);
    const sx = x < end.x ? 1 : -1;
    const sz = z < end.z ? 1 : -1;
    let err = dx - dz;
    while (x !== end.x || z !== end.z) {
        const e2 = 2 * err;
        const stepX = e2 > -dz;
        const stepZ = e2 < dx;
        if (stepX) {
            err -= dz;
            x += sx;
        }
        if (stepZ) {
            err += dx;
            z += sz;
        }
        if (stepX && stepZ) tiles.push(tile(x - sx, z), tile(x, z - sz));
        tiles.push(tile(x, z));
    }
    return tiles;
}

/** Every tile on the square ring [radius] round [centre]: where the shockwave's rays end. */
export function ring(centre: Tile, radius: number): Tile[] {
    const tiles: Tile[] = [];
    for (let d = -radius; d <= radius; d++) tiles.push(translate(centre, d, -radius), translate(centre, d, radius));
    for (let d = -radius + 1; d < radius; d++) tiles.push(translate(centre, -radius, d), translate(centre, radius, d));
    return tiles;
}

/**
 * The tiles the shockwave reaches: rays out from the centre that stop at the first wall or spike
 * (the spike's own tile is still hit). Spikes under the Muspah block too (wiki: the 8 centre tiles).
 */
export function shockwaveTiles(centre: Tile, blocked: (t: Tile) => boolean): Map<string, { tile: Tile; distance: number }> {
    const hit = new Map<string, { tile: Tile; distance: number }>();
    for (const end of ring(centre, SHOCKWAVE_RADIUS)) {
        for (const t of rayTiles(centre, end)) {
            const key = tileKey(t);
            if (!hit.has(key)) hit.set(key, { tile: t, distance: chebyshev(centre, t) });
            if (blocked(t)) break;
        }
    }
    return hit;
}

export class MuspahFight {
    readonly boss: SimNpc;
    form: Form;
    readonly spawnForm: "ranged" | "melee";
    ticks = 0;
    readonly spikes = new Map<number, Spike>();
    readonly clouds: Cloud[] = [];
    /** Shield points while the prayer shield is up. */
    shield = 0;
    /** Ticks the Muspah is in the middle of something (a swap, a teleport, the shockwave) and won't move or attack. */
    busyUntil = 0;
    finalTriggered = false;
    /** The shockwave happened (or is under way); the shield comes or came after it. */
    shockwaveStarted = false;
    shieldDone = false;
    /** Spikes on tiles the shockwave was released over, for the page to draw. */
    lastShockwave: { tile: Tile; distance: number }[] = [];
    shockwaveAt = -1;
    /** What spikes healed it this tick, for the page to show as heal splats. */
    readonly spikeHeals: number[] = [];

    private readyAt = 3;
    private switched = false;
    private damageSinceSwitch = 0;
    private hitsSinceSwitch = 0;
    private specialsDone: Special[] = [];
    private specialAfter = 0;
    private attacksInPhase = 0;
    private preShieldHp = 0;
    private zeroed = false;
    private skipFailed = false;
    private drains: Drain[] = [];
    private nextId = 1;
    private homingUntil = 0;
    private deadAt = -1;

    constructor(
        private readonly fx: Fx,
        /** Whether a tile is arena floor. */
        readonly open: (t: Tile) => boolean,
        private readonly player: SimPlayer,
        private readonly roll: AttackRoll,
        spawnForm?: "ranged" | "melee",
    ) {
        this.spawnForm = spawnForm ?? (fx.random.bool() ? "ranged" : "melee");
        this.form = this.spawnForm;
        this.boss = new SimNpc("npc.muspah", HOME, MAX_HP);
    }

    get rules(): FormRules {
        return FORMS[this.form];
    }

    get dead(): boolean {
        return this.deadAt >= 0;
    }

    get busy(): boolean {
        return this.ticks < this.busyUntil || this.form === "teleport";
    }

    get spikesCleared(): boolean {
        return this.dead && this.ticks >= this.deadAt + DEATH_CLEANUP;
    }

    /** Whether something other than a plain attack is due, which it starts from wherever it stands. */
    get specialDue(): boolean {
        return this.nextSpecial() !== null || this.switchDue;
    }

    /** Tiles it attacks from: melee form only from beside you, but specials from anywhere. */
    get reach(): number {
        if (this.specialDue) return 30;
        return this.form === "melee" ? 1 : RANGED_REACH;
    }

    /** The specials it has used, in order. */
    get specials(): readonly Special[] {
        return this.specialsDone;
    }

    hasSpike(t: Tile, stages: readonly SpikeStage[] = ["solid", "homing"]): boolean {
        for (const s of this.spikes.values()) if (sameTile(s.tile, t) && stages.includes(s.stage)) return true;
        return false;
    }

    tick(): void {
        this.ticks++;
        this.spikeHeals.length = 0;
        this.tickSpikes();
        this.tickClouds();
        this.tickCorruption();
        if (this.dead && this.ticks === this.deadAt + DEATH_CLEANUP) this.spikes.clear();
    }

    /**
     * Its attack turn: a special, a swap or an attack when due, else false (not ready yet, or the
     * melee form not beside you). [still] is how many ticks it has stood still, for the melee hit.
     */
    attack(beside: boolean, still: number): boolean {
        if (this.dead || this.busy || this.ticks < this.readyAt) return false;
        const special = this.nextSpecial();
        if (special === "shockwave") {
            this.shockwave();
            return true;
        }
        if (special) {
            if (special === "homing") this.homing();
            else this.lightningClouds();
            return true;
        }
        if (this.switchDue) {
            this.transform(this.form === "ranged" ? "melee" : "ranged");
            return true;
        }
        if (this.form === "melee") {
            if (!beside) return false;
            this.melee(still);
        } else if (this.form === "ranged" || this.form === "shield" || this.form === "final") {
            this.attacksInPhase++;
            if (this.fx.random.nextInt(MAGIC_CHANCE) === 0) this.magic();
            else this.ranged();
            if ((this.form === "shield" || this.form === "final") && this.attacksInPhase % FINAL_SPIKE_EVERY === 0) {
                if (this.form === "final") this.growSpikes(this.fx.roll(FINAL_GROWTH));
                else this.slam([this.player.tile]);
            }
        } else {
            return false;
        }
        this.readyAt = this.ticks + this.rules.speed;
        return true;
    }

    /**
     * The player's hit on it; returns the damage it takes. With the shield up hits do nothing but
     * Smite drains a quarter of the hit from the shield. Below 127 nothing stops the hits until the
     * shield goes up; at 0 it skips the shield unless hit again.
     */
    hitBoss(rolled: number, smite = false, sapphire = false): number {
        if (this.dead) return 0;
        if (this.form === "shield") {
            if (smite && rolled > 0) this.drainShield(Math.floor(rolled / 4));
            if (sapphire && rolled > 0 && this.fx.random.nextInt(CLEAR_MIND_CHANCE) === 0) this.drainShield(CLEAR_MIND_DRAIN);
            return 0;
        }
        const boss = this.boss;
        if (this.finalTriggered && !this.shieldDone) {
            if (boss.hp === 0) {
                if (rolled > 0) this.skipFailed = true;
                return 0;
            }
            const dealt = Math.min(boss.hp, rolled);
            boss.hp -= dealt;
            if (boss.hp === 0) this.zeroed = true;
            return dealt;
        }
        const dealt = Math.min(boss.hp, Math.max(0, rolled));
        boss.hp -= dealt;
        if (dealt > 0 && (this.form === "ranged" || this.form === "melee")) {
            this.damageSinceSwitch += dealt;
            this.hitsSinceSwitch++;
        }
        if (!this.shieldDone && !this.finalTriggered && boss.hp < FINAL_HP) {
            this.finalTriggered = true;
            if (boss.hp === 0) this.zeroed = true;
        }
        if (this.shieldDone && boss.hp <= 0) this.die();
        return dealt;
    }

    private die(): void {
        this.deadAt = this.ticks;
        this.clouds.length = 0;
        for (const s of this.spikes.values()) if (s.stage !== "solid") this.spikes.delete(s.id);
        this.fx.anim(this.boss, "seq.npc_muspah_death_01");
    }

    private get switchDue(): boolean {
        if (this.finalTriggered) return false;
        if (this.switched && this.hitsSinceSwitch < SWITCH_HITS) return false;
        if (this.form === "ranged") return this.damageSinceSwitch >= RANGED_SWITCH_DAMAGE;
        if (this.form === "melee") return this.damageSinceSwitch >= MELEE_SWITCH_DAMAGE;
        return false;
    }

    /** The special due now: the shockwave below 127, else the 75% special (by spawn form) and then the other at 50%. */
    private nextSpecial(): Special | "shockwave" | null {
        if (this.dead || this.shieldDone || this.shockwaveStarted) return null;
        if (this.form !== "ranged" && this.form !== "melee") return null;
        if (this.finalTriggered) return "shockwave";
        if (this.ticks < this.specialAfter) return null;
        const order: Special[] = this.spawnForm === "ranged" ? ["clouds", "homing"] : ["homing", "clouds"];
        const done = this.specialsDone.length;
        if (done >= 2 || this.boss.hp >= SPECIAL_HP[done]) return null;
        return order[done];
    }

    /** Practice: both specials done and one hitpoint above the shield, so the next hit sends the shockwave. */
    skipToShield(): void {
        this.boss.hp = FINAL_HP + 1;
        for (const special of ["clouds", "homing"] as Special[]) if (!this.specialsDone.includes(special)) this.specialsDone.push(special);
    }

    private resetSwitch(): void {
        this.damageSinceSwitch = 0;
        this.hitsSinceSwitch = 0;
    }

    private transform(to: "ranged" | "melee"): void {
        this.resetSwitch();
        this.switched = true;
        this.fx.anim(this.boss, "seq.npc_muspah_transform_disappear_02");
        this.busyUntil = this.ticks + 2;
        this.specialAfter = Math.max(this.specialAfter, this.ticks + SPECIAL_GAP);
        this.readyAt = this.ticks + FORMS[to].speed;
        this.fx.later(1, () => {
            this.form = to;
            this.fx.anim(this.boss, "seq.npc_muspah_transform_appear_02");
            this.fx.spot("spotanim.vfx_muspah_teleport_appear_01", this.boss.tile);
            this.slam(this.scatter());
        });
    }

    /** The tile under the player plus 2-4 random floor tiles within 8 of the centre (server). */
    private scatter(): Tile[] {
        const tiles = [this.player.tile];
        const count = this.fx.roll(SPIKE_SCATTER);
        for (let i = 0; i < count; i++) {
            const t = this.randomFloor(CENTRE, SPIKE_RADIUS);
            if (t) tiles.push(t);
        }
        return tiles;
    }

    private randomFloor(around: Tile, radius: number): Tile | null {
        for (let attempt = 0; attempt < 8; attempt++) {
            const t = translate(around, this.fx.random.nextInt(radius * 2 + 1) - radius, this.fx.random.nextInt(radius * 2 + 1) - radius);
            if (this.open(t) && !this.hasSpike(t, ["warning", "rising", "solid", "homing"])) return t;
        }
        return null;
    }

    /** Spikes on [tiles]: a warning, then rising, then solid; anyone on a tile as it hardens is hurt and thrown aside. */
    slam(tiles: readonly Tile[]): void {
        const seen = new Set<string>();
        for (const t of tiles) {
            const key = tileKey(t);
            if (seen.has(key) || !this.open(t) || this.hasSpike(t, ["warning", "rising", "solid", "homing"])) continue;
            seen.add(key);
            const spike: Spike = { id: this.nextId++, tile: t, stage: "warning", until: this.ticks + SPIKE_WARNING, nextMove: 0 };
            this.spikes.set(spike.id, spike);
            this.fx.spot("spotanim.vfx_muspah_spike_warning_01", t);
        }
    }

    /** New spikes next to existing ones, plus one under the player (post-shield). */
    private growSpikes(count: number): void {
        const tiles: Tile[] = [this.player.tile];
        const solid = [...this.spikes.values()].filter((s) => s.stage === "solid");
        for (let i = 0; i < count && solid.length > 0; i++) {
            const from = this.fx.random.pick(solid);
            const options = DIRECTIONS.slice(0, 4)
                .map(([dx, dz]) => translate(from.tile, dx, dz))
                .filter((t) => this.open(t) && !this.hasSpike(t, ["warning", "rising", "solid", "homing"]) && !tiles.some((o) => sameTile(o, t)));
            if (options.length) tiles.push(this.fx.random.pick(options));
        }
        if (solid.length === 0) tiles.push(...this.scatter().slice(1));
        this.slam(tiles);
    }

    private tickSpikes(): void {
        for (const spike of [...this.spikes.values()]) {
            if (spike.stage === "warning" && this.ticks >= spike.until) {
                spike.stage = "rising";
                spike.until = this.ticks + SPIKE_RISE;
                this.fx.spot("spotanim.vfx_muspah_spike_spawn_01", spike.tile);
            } else if (spike.stage === "rising" && this.ticks >= spike.until) {
                spike.stage = "solid";
                if (sameTile(spike.tile, this.player.tile)) this.impale(spike.tile, SPIKE_DAMAGE);
            } else if (spike.stage === "homing") {
                if (this.ticks >= spike.until || this.form === "shield" || this.dead) {
                    spike.stage = "solid";
                } else if (this.ticks >= spike.nextMove) {
                    spike.nextMove = this.ticks + HOMING_STEP;
                    const next = this.homingStep(spike);
                    if (next) {
                        spike.tile = next;
                        if (sameTile(next, this.player.tile)) this.impale(next, HOMING_DAMAGE);
                    }
                }
            }
        }
    }

    /** One orthogonal step towards the player along the longer axis, or the other if a spike is in the way. */
    private homingStep(spike: Spike): Tile | null {
        const dx = Math.sign(this.player.tile.x - spike.tile.x);
        const dz = Math.sign(this.player.tile.z - spike.tile.z);
        const xFirst = Math.abs(this.player.tile.x - spike.tile.x) >= Math.abs(this.player.tile.z - spike.tile.z);
        const candidates = (xFirst ? [[dx, 0], [0, dz]] : [[0, dz], [dx, 0]]).filter(([a, b]) => a !== 0 || b !== 0);
        for (const [a, b] of candidates) {
            const t = translate(spike.tile, a, b);
            if (this.open(t) && !this.hasSpike(t)) return t;
        }
        return null;
    }

    /** A spike or homing spike hits the player on [at]: damage, the Muspah heals 75%, the player is thrown to a clear tile. */
    private impale(at: Tile, damage: { min: number; max: number }): void {
        const dealt = this.fx.roll(damage);
        this.fx.hazard(this.player, dealt, 0, "Spikes");
        const healed = Math.floor(dealt * SPIKE_HEAL);
        if (this.form === "shield") this.shield = Math.min(SHIELD_POINTS, this.shield + healed);
        else if (!this.dead) this.boss.heal(healed);
        if (healed > 0 && !this.dead) this.spikeHeals.push(healed);
        const clear = DIRECTIONS.map(([dx, dz]) => translate(at, dx, dz)).filter(
            (t) => this.open(t) && !this.hasSpike(t, ["warning", "rising", "solid", "homing"]) && !under(this.boss.tile, t),
        );
        if (clear.length) this.fx.teleport(this.player, this.fx.random.pick(clear));
    }

    private ranged(): void {
        const { boss, player } = this;
        this.fx.anim(boss, "seq.npc_muspah_attack_ranged_01");
        const mouth = launchTile(boss.tile, player.tile, SPIT_FORWARD);
        this.fx.projectile(mouth, player, "spotanim.projectile_muspah_attack_ranged_01", RANGED_FLIGHT, RANGED_PROJECTILE);
        const damage = player.protects("missiles") ? 0 : this.roll("ranged", this.rules.rangedMax);
        this.landed(damage, RANGED_FLIGHT, "missiles");
    }

    private magic(): void {
        const { boss, player } = this;
        const max = this.rules.magicMax;
        this.fx.anim(boss, "seq.npc_muspah_attack_magic_01");
        this.fx.spot("spotanim.vfx_muspah_attack_magic_01", CENTRE_OF(boss.tile));
        this.fx.later(MAGIC_LAUNCH, () => {
            if (this.dead) return;
            this.fx.projectile(CENTRE_OF(boss.tile), player, "spotanim.projectile_muspah_attack_magic_01", MAGIC_LAND - MAGIC_LAUNCH, MAGIC_PROJECTILE);
        });
        this.fx.later(MAGIC_CHECK, () => {
            if (this.dead) return;
            if (player.protects("magic")) {
                this.landedLater(0, MAGIC_LAND - MAGIC_CHECK, false);
                return;
            }
            const rolled = this.roll("magic", max);
            this.fx.later(MAGIC_LAND - MAGIC_CHECK, () => {
                const damage = player.protects("magic") ? Math.floor(rolled / 2) : rolled;
                this.fx.spot("spotanim.impact_muspah_attack_magic_01", player);
                this.landed(damage, 0, "magic");
                this.corrupt(CORRUPTION_BASE);
            });
        });
    }

    private landedLater(damage: number, delay: number, corrupt: boolean): void {
        this.fx.later(delay, () => {
            this.landed(damage, 0, "magic");
            if (corrupt) this.corrupt(CORRUPTION_BASE);
        });
    }

    private melee(still: number): void {
        const stillTicks = Math.min(still, STILL_DAMAGE_CAP);
        const max = this.rules.meleeMax + stillTicks;
        const penetration = Math.min(stillTicks * 5, STILL_PENETRATION_CAP);
        this.fx.anim(this.boss, "seq.npc_muspah_attack_melee_01");
        const rolled = this.roll("melee", max);
        const damage = this.player.protects("melee") ? Math.floor((rolled * penetration) / 100) : rolled;
        this.landed(damage, MELEE_DELAY, "melee");
    }

    /** One of its attacks lands for [damage] after [delay]; in the shield phase Soul Split heals the shield and each attack drains it. */
    private landed(damage: number, delay: number, need: Protection): void {
        this.fx.hazard(this.player, damage, delay, "Phantom Muspah", need);
        if (this.form !== "shield") return;
        const run = () => {
            if (this.form !== "shield") return;
            this.drainShield(SHIELD_DRAIN_PER_ATTACK);
            if (this.form === "shield") this.shield = Math.min(SHIELD_POINTS, this.shield + Math.floor(damage / 2));
        };
        if (delay > 0) this.fx.later(delay, run);
        else run();
    }

    private corrupt(base: number): void {
        this.fx.message(MESSAGES.corrupted, "ff0000");
        for (let step = 1; step <= 3; step++) this.drains.push({ at: this.ticks + step * CORRUPTION_INTERVAL, amount: base * step });
    }

    private tickCorruption(): void {
        const due = this.drains.filter((d) => d.at <= this.ticks);
        if (!due.length) return;
        this.drains = this.drains.filter((d) => d.at > this.ticks);
        for (const d of due) this.player.drain("prayer", d.amount);
    }

    /** Prayer the player will still lose to corruption. */
    get corruptionLeft(): number {
        return this.drains.reduce((sum, d) => sum + d.amount, 0);
    }

    private homing(): void {
        this.specialsDone.push("homing");
        this.specialAfter = this.ticks + SPECIAL_GAP;
        this.fx.anim(this.boss, "seq.npc_muspah_attack_summon_01");
        this.busyUntil = this.ticks + 2;
        this.readyAt = this.ticks + this.rules.speed;
        const count = this.fx.roll(HOMING_COUNT);
        const eligible = [...this.spikes.values()].filter(
            (s) => s.stage === "solid" && chebyshev(s.tile, this.player.tile) > 1 && !under(this.boss.tile, s.tile),
        );
        const chosen = this.fx.random.shuffle([...eligible]).slice(0, count);
        while (chosen.length < count) {
            const t = this.randomFloor(this.player.tile, 6);
            if (!t || chebyshev(t, this.player.tile) <= 1) break;
            const spike: Spike = { id: this.nextId++, tile: t, stage: "solid", until: 0, nextMove: 0 };
            this.spikes.set(spike.id, spike);
            chosen.push(spike);
        }
        this.homingUntil = this.ticks + HOMING_LIFETIME;
        for (const spike of chosen) {
            spike.stage = "homing";
            spike.until = this.homingUntil;
            spike.nextMove = this.ticks + HOMING_STEP;
            this.fx.spot("spotanim.vfx_muspah_spike_spawn_02", spike.tile);
        }
    }

    /** The 5x5 [sw] nearest [want] that stands on floor. */
    private fit(want: Tile): Tile {
        const fits = (sw: Tile) => footprint(sw).every((t) => this.open(t));
        if (fits(want)) return want;
        for (let r = 1; r <= 6; r++)
            for (let dx = -r; dx <= r; dx++)
                for (let dz = -r; dz <= r; dz++) {
                    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
                    const sw = translate(want, dx, dz);
                    if (fits(sw)) return sw;
                }
        return HOME;
    }

    /** Lightning Clouds: it vanishes, blinks round the arena leaving drifting clouds, and comes back in the north-east in melee form. */
    private lightningClouds(): void {
        this.specialsDone.push("clouds");
        this.resetSwitch();
        this.switched = true;
        const boss = this.boss;
        this.form = "teleport";
        this.fx.anim(boss, "seq.npc_muspah_teleport_disappear_01");
        this.fx.spot("spotanim.vfx_muspah_teleport_disappear_01", CENTRE_OF(boss.tile));
        TELEPORT_HOPS.forEach(([dx, dz], i) => {
            this.fx.later(TELEPORT_WINDUP + i, () => {
                if (this.dead) return;
                boss.tile = this.fit(translate(HOME, dx, dz));
                this.fx.anim(boss, "seq.npc_muspah_teleport_attack_01");
                this.fx.spot("spotanim.vfx_muspah_teleport_attack_01", CENTRE_OF(boss.tile));
                this.spawnClouds();
            });
        });
        const back = TELEPORT_WINDUP + TELEPORT_HOPS.length;
        this.fx.later(back, () => {
            if (this.dead) return;
            boss.tile = this.fit(translate(HOME, TELEPORT_RETURN[0], TELEPORT_RETURN[1]));
            this.fx.anim(boss, "seq.npc_muspah_teleport_appear_01");
            this.fx.spot("spotanim.vfx_muspah_teleport_appear_01", CENTRE_OF(boss.tile));
            this.form = "melee";
            this.resetSwitch();
            this.busyUntil = this.ticks + 3;
            this.readyAt = this.ticks + 3;
            this.specialAfter = this.ticks + SPECIAL_GAP;
        });
    }

    private spawnClouds(): void {
        const count = this.fx.roll(CLOUDS_PER_HOP);
        for (let i = 0; i < count; i++) {
            const at = this.randomCloudTile();
            if (!at) continue;
            const cloud: Cloud = { id: this.nextId++, tile: at, dir: this.fx.random.pick(DIRECTIONS), ticksLeft: this.fx.roll(CLOUD_LIFETIME) };
            this.clouds.push(cloud);
            this.cloudHits(cloud);
        }
    }

    private randomCloudTile(): Tile | null {
        for (let attempt = 0; attempt < 8; attempt++) {
            const t = translate(CENTRE, this.fx.random.nextInt(SPIKE_RADIUS * 2 + 1) - SPIKE_RADIUS, this.fx.random.nextInt(SPIKE_RADIUS * 2 + 1) - SPIKE_RADIUS);
            if (this.cloudFloor(t)) return t;
        }
        return null;
    }

    private cloudFloor(t: Tile): boolean {
        return this.open(t) && !CLOUD_SAFE_TILES.some((safe) => sameTile(safe, t));
    }

    private cloudHits(cloud: Cloud): void {
        if (sameTile(cloud.tile, this.player.tile)) this.fx.hazard(this.player, this.fx.roll({ min: 0, max: CLOUD_MAX }), 0, "Clouds");
    }

    private tickClouds(): void {
        for (const cloud of [...this.clouds]) {
            if (--cloud.ticksLeft < 0) {
                this.clouds.splice(this.clouds.indexOf(cloud), 1);
                continue;
            }
            const next = translate(cloud.tile, cloud.dir[0], cloud.dir[1]);
            if (!this.cloudFloor(next)) {
                this.clouds.splice(this.clouds.indexOf(cloud), 1);
                continue;
            }
            cloud.tile = next;
            this.cloudHits(cloud);
        }
    }

    /**
     * Below 127: it vanishes, comes back in the middle, and 3 ticks later sends a shockwave out over
     * the arena that only spikes (and walls) stop; 2 ticks after that its prayer shield goes up,
     * unless its hitpoints reached 0 in between and nothing hit it again (the shield skip).
     */
    private shockwave(): void {
        this.shockwaveStarted = true;
        for (const s of this.spikes.values()) if (s.stage === "homing") s.stage = "solid";
        const boss = this.boss;
        this.busyUntil = this.ticks + SHOCKWAVE_ARRIVE + SHOCKWAVE_SHIELD + 1;
        this.fx.anim(boss, "seq.npc_muspah_teleport_disappear_01");
        this.fx.spot("spotanim.vfx_muspah_teleport_disappear_01", CENTRE_OF(boss.tile));
        this.fx.later(SHOCKWAVE_ARRIVE, () => {
            boss.tile = HOME;
            this.fx.anim(boss, "seq.npc_muspah_teleport_appear_01");
            this.fx.spot("spotanim.vfx_muspah_teleport_appear_01", CENTRE);
        });
        this.fx.later(SHOCKWAVE_ARRIVE + 1, () => {
            this.fx.anim(boss, "seq.npc_muspah_attack_explosion_01");
            this.fx.spot("spotanim.vfx_muspah_attack_explosion_01", CENTRE);
        });
        this.fx.later(SHOCKWAVE_ARRIVE + SHOCKWAVE_RELEASE, () => this.releaseShockwave());
        this.fx.later(SHOCKWAVE_ARRIVE + SHOCKWAVE_SHIELD, () => this.raiseShield());
    }

    private releaseShockwave(): void {
        this.fx.spot("spotanim.vfx_muspah_attack_explosion_02", CENTRE);
        const reached = shockwaveTiles(CENTRE, (t) => !this.open(t) || this.hasSpike(t, ["solid", "homing"]));
        this.lastShockwave = [...reached.values()].filter((r) => this.open(r.tile) && !under(HOME, r.tile));
        this.shockwaveAt = this.ticks;
        const mine = reached.get(tileKey(this.player.tile));
        if (mine && !under(HOME, this.player.tile)) {
            this.fx.hazard(this.player, this.fx.roll({ min: 0, max: SHOCKWAVE_MAX }), 1, "Shockwave");
            this.corrupt(SHOCKWAVE_CORRUPTION_BASE);
        }
    }

    private raiseShield(): void {
        this.shieldDone = true;
        this.attacksInPhase = 0;
        this.readyAt = this.ticks + 1;
        if (this.zeroed && !this.skipFailed) {
            this.boss.hp = 1;
            this.form = "final";
            this.fx.message(MESSAGES.skip, "00ff00");
            return;
        }
        this.preShieldHp = Math.max(1, this.boss.hp);
        this.form = "shield";
        this.shield = SHIELD_POINTS;
        this.fx.message(MESSAGES.shield, "ff981f");
    }

    private drainShield(amount: number): void {
        if (this.form !== "shield" || amount <= 0) return;
        this.shield = Math.max(0, this.shield - amount);
        if (this.shield > 0) return;
        this.form = "final";
        this.boss.hp = this.preShieldHp;
        this.attacksInPhase = 0;
        this.fx.message(MESSAGES.shieldBreak, "00ff00");
        this.growSpikes(this.fx.roll(SHIELD_BREAK_GROWTH));
    }
}

/**
 * The tile a projectile leaves from: [forward] cache units from the middle of the 5x5 on [sw] towards
 * [target], so the spit comes out of its front rather than its middle or a corner.
 */
export function launchTile(sw: Tile, target: Tile, forward: number): Tile {
    const centre = CENTRE_OF(sw);
    const dx = target.x - centre.x;
    const dz = target.z - centre.z;
    const length = Math.hypot(dx, dz);
    if (length === 0) return centre;
    const reach = Math.min(forward / 128, length, (SIZE - 1) / 2);
    return translate(centre, Math.round((dx / length) * reach), Math.round((dz / length) * reach));
}

/** The middle tile of a 5x5 standing on [sw]. */
export function CENTRE_OF(sw: Tile): Tile {
    return translate(sw, 2, 2);
}
