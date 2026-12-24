import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";

/**
 * The Alchemical Hydra (Karuulm Slayer Dungeon): a 6x6 ranged and magic boss in four phases, one
 * per quarter of its hitpoints. Each of the first three starts behind a 75% damage reduction that
 * only the right chemical vent washes off; each has its own special (poison pools, lightning,
 * fire walls), the fourth alternates styles every attack. Not in the lab server: built from the
 * wiki (Alchemical Hydra, Alchemical Hydra/Strategies, Chemical vent) and the attack bookkeeping of
 * the OpenOSRS hydra helper (special after 3 attacks then every 9, style every 3). Tiles are
 * region-local (region 5536, plane 0), x east and z north.
 */

export type Phase = 1 | 2 | 3 | 4;
export type Style = "ranged" | "magic";
export type Vent = "red" | "green" | "blue";
export type Special = "poison" | "lightning" | "flame";

export const MAX_HP = 1100;
export const SIZE = 6;
/** Its south-west tile when it spawns, in the middle of the chamber; the flame special walks it back here. */
export const SPAWN = tile(20, 25);
export const PLAYER_START = tile(14, 20);
/** The chamber floor's bounding box; [HydraFight.open] says which of its tiles are floor. */
export const ARENA = { minX: 13, maxX: 33, minZ: 17, maxZ: 38 } as const;
/** Where the lightning currents start: the chamber's corners. */
export const CORNERS: readonly Tile[] = [tile(13, 18), tile(33, 18), tile(13, 37), tile(33, 37)];
/** The chemical vents (OpenOSRS hydra helper's world points, region-local). */
export const VENTS: Record<Vent, Tile> = { red: tile(27, 23), green: tile(27, 32), blue: tile(18, 32) };

export interface PhaseRules {
    readonly npc: string;
    /** The npc it turns into while the phase's head falls off. */
    readonly falling: string;
    readonly seqs: { readonly ready: string; readonly walk: string; readonly ranged: string; readonly magic: string; readonly special: string; readonly death: string; readonly spawn: string | null };
    /** The vent that washes off its damage reduction; none in the last phase. */
    readonly vent: Vent | null;
    /** The phase ends at or below this many hitpoints. */
    readonly endsAt: number;
    readonly speed: number;
    /** Max hit of one of its attacks, and how many hit at once (two heads in the first phase). */
    readonly max: number;
    readonly empoweredMax: number;
    readonly hits: number;
    /** Attacks before it switches style. */
    readonly perSwitch: number;
    readonly special: Special;
}

/** Each phase's sequences; the last phase's special is its magic cast (the poison throw). */
export const STAGE_SEQS = {
    1: {
        ready: "seq.hydra_stage_1_ready",
        walk: "seq.hydra_stage_1_walk",
        ranged: "seq.hydra_stage_1_attack_ranged",
        magic: "seq.hydra_stage_1_attack_magic",
        special: "seq.hydra_stage_1_attack_special",
        death: "seq.hydra_stage_1_death",
        spawn: null,
    },
    2: {
        ready: "seq.hydra_stage_2_ready",
        walk: "seq.hydra_stage_2_walk",
        ranged: "seq.hydra_stage_2_attack_ranged",
        magic: "seq.hydra_stage_2_attack_magic",
        special: "seq.hydra_stage_2_attack_special",
        death: "seq.hydra_stage_2_death",
        spawn: "seq.hydra_stage_2_spawn",
    },
    3: {
        ready: "seq.hydra_stage_3_ready",
        walk: "seq.hydra_stage_3_walk",
        ranged: "seq.hydra_stage_3_attack_ranged",
        magic: "seq.hydra_stage_3_attack_magic",
        special: "seq.hydra_stage_3_attack_special",
        death: "seq.hydra_stage_3_death",
        spawn: "seq.hydra_stage_3_spawn",
    },
    4: {
        ready: "seq.hydra_stage_4_ready",
        walk: "seq.hydra_stage_4_walk",
        ranged: "seq.hydra_stage_4_attack_ranged",
        magic: "seq.hydra_stage_4_attack_magic",
        special: "seq.hydra_stage_4_attack_magic",
        death: "seq.hydra_death",
        spawn: "seq.hydra_stage_4_spawn",
    },
} as const satisfies Record<Phase, PhaseRules["seqs"]>;

/** The landed poison splat, by the way the blob flew (eighths of a turn). */
export const POOL_LANDED = [
    "spotanim.hydraboss_pools_landed_0",
    "spotanim.hydraboss_pools_landed_45",
    "spotanim.hydraboss_pools_landed_90",
    "spotanim.hydraboss_pools_landed_135",
    "spotanim.hydraboss_pools_landed_180",
    "spotanim.hydraboss_pools_landed_225",
    "spotanim.hydraboss_pools_landed_270",
    "spotanim.hydraboss_pools_landed_315",
] as const;

/** Infobox max hits (17x2 in the first phase, 35, 35, then 55 enraged) and wiki phase rules. */
export const PHASES: Record<Phase, PhaseRules> = {
    1: { npc: "npc.hydraboss", falling: "npc.hydraboss_p1_transition", seqs: STAGE_SEQS[1], vent: "red", endsAt: 825, speed: 6, max: 17, empoweredMax: 26, hits: 2, perSwitch: 3, special: "poison" },
    2: { npc: "npc.hydraboss_4", falling: "npc.hydraboss_p2_transition", seqs: STAGE_SEQS[2], vent: "green", endsAt: 550, speed: 6, max: 35, empoweredMax: 52, hits: 1, perSwitch: 3, special: "lightning" },
    3: { npc: "npc.hydraboss_3", falling: "npc.hydraboss_p3_transition", seqs: STAGE_SEQS[3], vent: "blue", endsAt: 275, speed: 6, max: 35, empoweredMax: 52, hits: 1, perSwitch: 3, special: "flame" },
    4: { npc: "npc.hydraboss_2", falling: "npc.hydraboss_finaldeath", seqs: STAGE_SEQS[4], vent: null, endsAt: 0, speed: 4, max: 55, empoweredMax: 55, hits: 1, perSwitch: 1, special: "poison" },
};

export const FIRST_ATTACK = 4;
/** Special after the 3rd attack of a phase, then after every 9 more (OpenOSRS hydra helper). */
export const FIRST_SPECIAL = 3;
export const SPECIAL_EVERY = 9;
/** Incoming damage kept while the reduction is up. */
export const REDUCED = 0.25;
/** The vents spray together every 8 ticks (player guides); the spray hits whatever stands on the vent. */
export const VENT_CYCLE = 8;
/** A wrong vent adds one empowerment; two is the wiki's "up to 50%". */
export const EMPOWER_STACKS = 2;
/** The falling head (stage death, 2-3 ticks) and the next phase rising (1 tick). */
export const TRANSITION = 4;
export const DEATH_TICKS = 7;

export const POISON_BLOBS = 5;
/** Where the other blobs land round you. */
export const POISON_SCATTER = 3;
export const POISON_FLIGHT = 3;
export const SPLASH_MAX = 7;
/** A pool is left where each blob lands, as long as its landed spotanim (16 ticks). */
export const POOL_TICKS = 16;
export const POOL_MAX = 12;
export const POISON_TARGETED = 6;
export const POISON_SPLASHED = 4;

/** The ball sits in the middle for its cast (4.8 ticks), then the currents leave the corners. */
export const LIGHTNING_DELAY = 4;
export const LIGHTNING_LIFE = 20;
export const LIGHTNING_MAX = 22;
export const LIGHTNING_BIND = 5;

export const FLAME_STUN = 7;
/** After arriving: the first wall sweeps out, then the second, then the tracking fire leaves. */
export const WALL_A_AT = 1;
export const WALL_B_AT = 4;
export const TRAIL_AT = 6;
export const WALL_DEPTH = 5;
/** Wall tiles appear this many a tick outward from you. */
export const WALL_SPEED = 4;
export const TRAIL_TICKS = 12;
/** It doesn't attack for 7 ticks after the tracking fire leaves (wiki). */
export const TRAIL_REST = 7;
/** Fire stays as long as its spotanim (43 ticks). */
export const FIRE_TICKS = 43;
export const FIRE_MAX = 25;
export const BURN_HITS = 5;
export const BURN_DAMAGE = 5;
export const BURN_INTERVAL = 4;

export const MESSAGES = {
    weakened: "The chemicals neutralise the Alchemical Hydra's defences!",
    empowered: "The chemicals are absorbed by the Alchemical Hydra; empowering it further!",
    stunned: "The Alchemical Hydra temporarily stuns you.",
    roar: "Roaaaaaaaaaaar!",
} as const;

export interface Blob {
    readonly target: Tile;
    readonly targeted: boolean;
    readonly landsAt: number;
    /** Which way it flew, in eighths of a turn from south through west (the landed splat's angle). */
    readonly angle: number;
}

export interface Lightning {
    readonly id: number;
    tile: Tile;
    readonly until: number;
}

export interface Flame {
    stage: "walking" | "breathing";
    /** Tick it reached the middle. */
    at: number;
    /** Which way from the middle you stood when it arrived. */
    sx: 1 | -1;
    sz: 1 | -1;
    trail: Tile | null;
    trailUntil: number;
}

/** Rolls one of its unprayed attacks against the player: accuracy then 0..max (a protection prayer blocks it all, empowered or not). */
export type AttackRoll = (style: Style, max: number) => number;

export function under(sw: Tile, t: Tile, size = SIZE): boolean {
    return t.x >= sw.x && t.x < sw.x + size && t.z >= sw.z && t.z < sw.z + size;
}

/** The 3x3 round [centre]. */
export function splash(centre: Tile): Tile[] {
    const tiles: Tile[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) tiles.push(translate(centre, dx, dz));
    return tiles;
}

const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);

/** One step from [from] towards [to], diagonal first, then along whichever axis is free. */
export function stepToward(from: Tile, to: Tile, free: (t: Tile) => boolean = () => true): Tile {
    const dx = sign(to.x - from.x);
    const dz = sign(to.z - from.z);
    for (const [sx, sz] of [
        [dx, dz],
        [dx, 0],
        [0, dz],
    ]) {
        if (sx === 0 && sz === 0) continue;
        const next = translate(from, sx, sz);
        if (free(next)) return next;
    }
    return from;
}

/**
 * The two fire walls the flame special breathes round you from the middle: [WALL_DEPTH] rows on its
 * side of you running away along x, and as many columns on its side of you running away along z,
 * an L that leaves you a corner to walk out of (wiki footage, "no-movement flames").
 */
export function flameWalls(player: Tile, sx: 1 | -1, sz: 1 | -1): { a: Tile[]; b: Tile[] } {
    const a: Tile[] = [];
    const b: Tile[] = [];
    const xEnd = sx > 0 ? ARENA.maxX : ARENA.minX;
    const zEnd = sz > 0 ? ARENA.maxZ : ARENA.minZ;
    for (let x = player.x; sx > 0 ? x <= xEnd : x >= xEnd; x += sx) for (let d = 1; d <= WALL_DEPTH; d++) a.push(tile(x, player.z - d * sz));
    for (let z = player.z; sz > 0 ? z <= zEnd : z >= zEnd; z += sz) for (let d = 1; d <= WALL_DEPTH; d++) b.push(tile(player.x - d * sx, z));
    return { a, b };
}

export class HydraFight {
    readonly boss: SimNpc;
    phase: Phase = 1;
    ticks = 0;
    style: Style;
    /** The damage reduction is off (the right vent sprayed it; always in the last phase). */
    weakened = false;
    empowered = 0;
    /** Phase change under way: the head falls and the next phase rises. */
    fallingUntil = -1;
    /** Basic attacks this phase. */
    attacks = 0;
    nextSpecial = FIRST_SPECIAL;
    readonly blobs: Blob[] = [];
    /** Poison pool tiles and the tick each dries up. */
    readonly pools = new Map<string, { tile: Tile; until: number }>();
    readonly lightning: Lightning[] = [];
    /** Fire tiles and the tick each goes out. */
    readonly fires = new Map<string, { tile: Tile; until: number }>();
    flame: Flame | null = null;
    /** Vents that sprayed this tick, for the page to animate. */
    sprayed: Vent[] = [];
    lastStyle: Style;

    private readyAt = FIRST_ATTACK;
    private sinceSwitch = 0;
    private lightningAt = -1;
    private nextId = 1;
    private burn: { left: number; next: number } | null = null;
    private lastPlayerTile: Tile;
    private deadAt = -1;

    constructor(
        private readonly fx: Fx,
        /** Whether a tile is chamber floor. */
        readonly open: (t: Tile) => boolean,
        private readonly player: SimPlayer,
        private readonly roll: AttackRoll,
        startStyle?: Style,
    ) {
        this.style = startStyle ?? (fx.random.bool() ? "ranged" : "magic");
        this.lastStyle = this.style;
        this.boss = new SimNpc(PHASES[1].npc, SPAWN, MAX_HP);
        this.lastPlayerTile = player.tile;
    }

    get rules(): PhaseRules {
        return PHASES[this.phase];
    }

    get dead(): boolean {
        return this.deadAt >= 0;
    }

    get falling(): boolean {
        return this.ticks < this.fallingUntil;
    }

    /** It is walking to the middle or breathing fire, and won't attack or follow you. */
    get busy(): boolean {
        return this.falling || this.flame !== null || this.dead;
    }

    /** The npc whose model it shows now. */
    get npc(): string {
        if (this.dead) return PHASES[4].falling;
        if (this.falling) return PHASES[(this.phase - 1) as Phase].falling;
        return this.rules.npc;
    }

    /** The most it can hit now: its phase's max, raised by wrong vents (to the most in the last phase). */
    get max(): number {
        const { max, empoweredMax } = this.rules;
        return Math.floor(max + ((empoweredMax - max) * Math.min(this.empowered, EMPOWER_STACKS)) / EMPOWER_STACKS);
    }

    /** Attacks until the next special. */
    get untilSpecial(): number {
        return this.nextSpecial - this.attacks;
    }

    onFire(t: Tile): boolean {
        return this.fires.has(tileKey(t));
    }

    onPool(t: Tile): boolean {
        return this.pools.has(tileKey(t));
    }

    tick(): void {
        this.ticks++;
        this.sprayed = [];
        if (this.ticks % VENT_CYCLE === 0) this.sprayVents();
        this.tickBlobs();
        this.tickLightning();
        this.tickFlame();
        this.tickHazards();
        this.lastPlayerTile = this.player.tile;
        if (this.dead && this.ticks >= this.deadAt + DEATH_TICKS) this.clearHazards();
    }

    /** Its attack turn: a special or an attack when due, else false. */
    attack(): boolean {
        if (this.busy || this.ticks < this.readyAt) return false;
        if (this.attacks === this.nextSpecial) {
            this.nextSpecial += SPECIAL_EVERY;
            this.special();
        } else {
            this.basic();
        }
        this.readyAt = this.ticks + this.rules.speed;
        return true;
    }

    /** A hit on the Hydra: cut by the reduction while it's up. Returns what it took. */
    hitBoss(damage: number): number {
        if (this.dead || damage <= 0) return 0;
        const taken = Math.min(this.boss.hp, this.weakened ? damage : Math.floor(damage * REDUCED));
        this.boss.hp -= taken;
        if (this.boss.hp <= 0) {
            this.die();
        } else if (this.phase < 4 && this.boss.hp <= this.rules.endsAt && !this.falling) {
            this.nextPhase();
        }
        return taken;
    }

    /** Tiles from its nearest edge to you. */
    private distance(): number {
        const { x, z } = this.boss.tile;
        const t = this.player.tile;
        return Math.max(x - t.x, t.x - (x + SIZE - 1), z - t.z, t.z - (z + SIZE - 1), 0);
    }

    private basic() {
        const style = this.style;
        const rules = this.rules;
        this.fx.anim(this.boss, rules.seqs[style]);
        const flight = 1 + Math.floor((3 + this.distance()) / 4);
        const prayed = this.player.protects(style === "magic" ? "magic" : "missiles");
        for (let i = 0; i < rules.hits; i++) {
            this.fx.projectile(this.boss, this.player, style === "magic" ? "spotanim.hydraboss_magic_proj" : "spotanim.hydraboss_ranged_proj", flight);
            this.fx.hazard(this.player, prayed ? 0 : this.roll(style, this.max), flight, style === "magic" ? "Magic attacks" : "Ranged attacks", style === "magic" ? "magic" : "missiles");
        }
        this.lastStyle = style;
        this.attacks++;
        if (++this.sinceSwitch >= rules.perSwitch) {
            this.style = style === "magic" ? "ranged" : "magic";
            this.sinceSwitch = 0;
        }
    }

    private special() {
        const kind = this.rules.special;
        this.fx.anim(this.boss, this.rules.seqs.special);
        if (kind === "poison") this.poison();
        else if (kind === "lightning") this.castLightning();
        else this.flame = { stage: "walking", at: -1, sx: 1, sz: 1, trail: null, trailUntil: -1 };
    }

    /** Five blobs (one in the last phase while fire still burns): one at you, the rest round you. */
    private poison() {
        const count = this.phase === 4 && this.fires.size > 0 ? 1 : POISON_BLOBS;
        const at = this.player.tile;
        const targets = [at];
        const spots: Tile[] = [];
        for (let dx = -POISON_SCATTER; dx <= POISON_SCATTER; dx++)
            for (let dz = -POISON_SCATTER; dz <= POISON_SCATTER; dz++) {
                const t = translate(at, dx, dz);
                if ((dx !== 0 || dz !== 0) && this.open(t)) spots.push(t);
            }
        targets.push(...this.fx.random.shuffle(spots).slice(0, count - 1));
        const cx = this.boss.tile.x + (SIZE - 1) / 2;
        const cz = this.boss.tile.z + (SIZE - 1) / 2;
        targets.forEach((target, i) => {
            const turn = Math.atan2(-(target.x - cx), -(target.z - cz)) / (2 * Math.PI);
            const angle = ((Math.round(turn * 8) % 8) + 8) % 8;
            this.blobs.push({ target, targeted: i === 0, landsAt: this.ticks + POISON_FLIGHT, angle });
            this.fx.projectile(this.boss, target, "spotanim.hydraboss_pools_proj", POISON_FLIGHT);
        });
    }

    private tickBlobs() {
        const landing = this.blobs.filter((b) => b.landsAt <= this.ticks);
        if (!landing.length) return;
        let poison = 0;
        for (const blob of landing) {
            this.blobs.splice(this.blobs.indexOf(blob), 1);
            if (this.open(blob.target)) this.pools.set(tileKey(blob.target), { tile: blob.target, until: this.ticks + POOL_TICKS });
            this.fx.spot(POOL_LANDED[blob.angle], blob.target);
            if (splash(blob.target).some((t) => sameTile(t, this.player.tile))) {
                const damage = this.fx.roll({ min: 0, max: SPLASH_MAX });
                this.fx.hazard(this.player, damage, 0, "Poison splash");
                if (damage > 0) poison = Math.max(poison, blob.targeted ? POISON_TARGETED : POISON_SPLASHED);
            }
        }
        if (poison > 0) this.player.poison = Math.max(this.player.poison, poison);
    }

    private castLightning() {
        this.lightningAt = this.ticks + LIGHTNING_DELAY;
        this.fx.spot("spotanim.hydraboss_lightning_caster", translate(SPAWN, 3, 3));
    }

    private tickLightning() {
        if (this.lightningAt === this.ticks) {
            this.lightningAt = -1;
            for (const corner of CORNERS) this.lightning.push({ id: this.nextId++, tile: corner, until: this.ticks + LIGHTNING_LIFE });
            return;
        }
        for (const bolt of [...this.lightning]) {
            if (this.ticks >= bolt.until) {
                this.lightning.splice(this.lightning.indexOf(bolt), 1);
                continue;
            }
            bolt.tile = stepToward(bolt.tile, this.player.tile, this.open);
            if (sameTile(bolt.tile, this.player.tile)) {
                this.lightning.splice(this.lightning.indexOf(bolt), 1);
                this.fx.spot("spotanim.hydraboss_shockwave", this.player.tile);
                this.fx.hazard(this.player, this.fx.roll({ min: 0, max: LIGHTNING_MAX }), 0, "Lightning");
                this.player.frozenTicks = Math.max(this.player.frozenTicks, LIGHTNING_BIND);
            }
        }
    }

    /** Walk to the middle, stun you, breathe the two walls, then send the tracking fire. */
    private tickFlame() {
        const flame = this.flame;
        if (!flame) return;
        if (flame.stage === "walking") {
            if (!sameTile(this.boss.tile, SPAWN)) {
                this.boss.tile = stepToward(this.boss.tile, SPAWN);
                return;
            }
            flame.stage = "breathing";
            flame.at = this.ticks;
            const centreX = SPAWN.x + (SIZE - 1) / 2;
            const centreZ = SPAWN.z + (SIZE - 1) / 2;
            flame.sx = this.player.tile.x >= centreX ? 1 : -1;
            flame.sz = this.player.tile.z >= centreZ ? 1 : -1;
            if (under(SPAWN, this.player.tile)) this.pushOut();
            this.player.frozenTicks = Math.max(this.player.frozenTicks, FLAME_STUN);
            this.fx.message(MESSAGES.stunned);
            return;
        }
        const since = this.ticks - flame.at;
        const walls = flameWalls(this.player.tile, flame.sx, flame.sz);
        if (since >= WALL_A_AT && since < WALL_B_AT) this.sweep(walls.a, since - WALL_A_AT);
        if (since >= WALL_B_AT && since < TRAIL_AT) this.sweep(walls.b, since - WALL_B_AT);
        if (since === TRAIL_AT) {
            flame.trail = translate(SPAWN, flame.sx > 0 ? SIZE - 1 : 0, flame.sz > 0 ? SIZE - 1 : 0);
            flame.trailUntil = this.ticks + TRAIL_TICKS;
            this.readyAt = Math.max(this.readyAt, this.ticks + TRAIL_REST);
            this.fx.projectile(this.boss, flame.trail, "spotanim.hydraboss_fire_travel", 1);
        }
        if (flame.trail && since > TRAIL_AT) this.moveTrail(flame);
        if (since > TRAIL_AT && (this.ticks >= flame.trailUntil || !flame.trail)) this.flame = null;
    }

    /** Wall tiles out to [WALL_SPEED] x (ticks into the sweep + 1) tiles from you. */
    private sweep(wall: Tile[], step: number) {
        const reach = (step + 1) * WALL_SPEED;
        const from = this.player.tile;
        for (const t of wall) {
            const d = chebyshev(from, t);
            if (d <= reach && d > reach - WALL_SPEED) this.ignite(t);
        }
    }

    /** The tracking fire: a tile a tick, two when you're far or ran; it stops when it reaches you. */
    private moveTrail(flame: Flame) {
        const ran = chebyshev(this.player.tile, this.lastPlayerTile) >= 2;
        const steps = ran || chebyshev(flame.trail!, this.player.tile) > 4 ? 2 : 1;
        const free = (t: Tile) => this.open(t) && !under(SPAWN, t) && !Object.values(VENTS).some((v) => sameTile(v, t));
        for (let i = 0; i < steps && flame.trail; i++) {
            const next = stepToward(flame.trail, this.player.tile, free);
            if (sameTile(next, flame.trail)) break;
            flame.trail = next;
            this.ignite(next);
            if (sameTile(next, this.player.tile)) flame.trail = null;
        }
    }

    private ignite(t: Tile) {
        if (!this.open(t) || under(SPAWN, t)) return;
        this.fires.set(tileKey(t), { tile: t, until: this.ticks + FIRE_TICKS });
        this.fx.spot("spotanim.hydraboss_fire", t);
    }

    /** Off the Hydra's tiles to the nearest free tile, a random one of those (wiki: "a random direction"). */
    private pushOut() {
        for (let r = 1; r <= SIZE; r++) {
            const ring: Tile[] = [];
            for (let dx = -r; dx <= r; dx++)
                for (let dz = -r; dz <= r; dz++) {
                    const t = translate(this.player.tile, dx, dz);
                    if (chebyshev(t, this.player.tile) === r && this.open(t) && !under(SPAWN, t)) ring.push(t);
                }
            if (ring.length) {
                this.fx.teleport(this.player, this.fx.random.pick(ring));
                return;
            }
        }
    }

    /** Fire and pools under you, and the burn. */
    private tickHazards() {
        for (const [key, fire] of this.fires) if (this.ticks >= fire.until) this.fires.delete(key);
        for (const [key, pool] of this.pools) if (this.ticks >= pool.until) this.pools.delete(key);
        if (!this.player.alive) return;
        const at = this.player.tile;
        if (this.onFire(at)) {
            this.fx.hazard(this.player, this.fx.roll({ min: 0, max: FIRE_MAX }), 0, "Fire");
            this.burn = { left: BURN_HITS, next: this.ticks + BURN_INTERVAL };
        }
        if (this.onPool(at)) this.fx.hazard(this.player, this.fx.roll({ min: 1, max: POOL_MAX }), 0, "Poison pools");
        if (this.burn && this.ticks >= this.burn.next) {
            this.fx.hazard(this.player, BURN_DAMAGE, 0, "Burn");
            this.burn.left--;
            this.burn.next = this.ticks + BURN_INTERVAL;
            if (this.burn.left <= 0) this.burn = null;
        }
    }

    /** Wiki: "for the duration of the side fires, the Hydra also becomes a solid NPC". */
    get solid(): boolean {
        const flame = this.flame;
        return flame !== null && flame.stage === "breathing" && this.ticks - flame.at < TRAIL_AT;
    }

    get burning(): boolean {
        return this.burn !== null;
    }

    private sprayVents() {
        for (const vent of Object.keys(VENTS) as Vent[]) {
            this.sprayed.push(vent);
            if (this.dead || this.falling || !under(this.boss.tile, VENTS[vent])) continue;
            const right = this.rules.vent;
            if (right === null) continue;
            if (vent === right) {
                if (this.weakened) continue;
                this.weakened = true;
                this.fx.say(this.boss, MESSAGES.roar);
                this.fx.message(MESSAGES.weakened, "00ff00");
            } else if (this.empowered < EMPOWER_STACKS) {
                this.empowered++;
                this.fx.message(MESSAGES.empowered, "ff0000");
            }
        }
    }

    /** Practice: starts in [phase] on the hitpoints the phase before it ends at, with no head falling. */
    skipTo(phase: Phase) {
        if (phase <= this.phase) return;
        this.phase = phase;
        this.boss.hp = PHASES[(phase - 1) as Phase].endsAt;
        this.attacks = 0;
        this.nextSpecial = FIRST_SPECIAL;
        this.weakened = phase === 4;
        if (phase === 4) {
            this.empowered = EMPOWER_STACKS;
            this.style = this.lastStyle === "magic" ? "ranged" : "magic";
            this.sinceSwitch = 0;
        }
    }

    private nextPhase() {
        this.fx.anim(this.boss, this.rules.seqs.death);
        this.phase = (this.phase + 1) as Phase;
        this.fallingUntil = this.ticks + TRANSITION;
        this.attacks = 0;
        this.nextSpecial = FIRST_SPECIAL;
        this.flame = null;
        this.lightning.length = 0;
        this.lightningAt = -1;
        this.weakened = this.phase === 4;
        if (this.phase === 4) {
            this.empowered = EMPOWER_STACKS;
            this.style = this.lastStyle === "magic" ? "ranged" : "magic";
            this.sinceSwitch = 0;
        }
        this.readyAt = Math.max(this.readyAt, this.fallingUntil + 1);
        const spawn = this.rules.seqs.spawn;
        if (spawn) this.fx.later(TRANSITION, () => this.fx.anim(this.boss, spawn));
    }

    private die() {
        this.deadAt = this.ticks;
        this.fx.anim(this.boss, PHASES[4].seqs.death);
        this.flame = null;
        this.blobs.length = 0;
        this.lightning.length = 0;
        this.lightningAt = -1;
    }

    private clearHazards() {
        this.fires.clear();
        this.pools.clear();
        this.burn = null;
    }
}
