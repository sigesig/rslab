import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile, chebyshev, sameTile, tile, tileKey } from "../../core/tile.js";

/**
 * Vorkath (post-quest) on Ungael: six standard attacks, then a special, alternating the acid
 * barrage (acid pools and 25 rapid fireballs) and the freezing breath with its zombified spawn.
 * Numbers from the OSRS wiki (Vorkath, Vorkath/Strategies, Zombified Spawn, Dragonfire/Vorkath);
 * timings the wiki doesn't give are listed in the README. Tiles are region-local (region 9023,
 * plane 0, z north).
 */

export const VORKATH_SIZE = 7;
/** South-west corner of the sleeping Vorkath (the server's ungael.toml spawn). */
export const VORKATH_TILE = tile(29, 30);
export const VORKATH_HP = 750;
/** Just north of the ice chunks the player climbs over. */
export const PLAYER_START = tile(32, 22);
/** The crater floor; [open] trims it to the tiles the cache map lets you stand on. */
export const ARENA = { minX: 21, maxX: 43, minZ: 22, maxZ: 44 } as const;
/** The row along the ice chunks: acid only lands there on the tile you stand on (wiki). */
export const BACK_ROW = 22;

export const ATTACK_SPEED = 5;
export const STANDARD_BEFORE_SPECIAL = 6;
/** seq.ds2_vorkath_spawn, 210 client cycles. */
export const WAKE_TICKS = 7;
/** seq.ds2_vorkath_death, 200 client cycles. */
export const DEATH_TICKS = 7;

export const MELEE_MAX = 32;
export const RANGED_MAX = 32;
export const MAGIC_MAX = 30;

export const BOMB_DAMAGE = range(80, 120);
/** Wiki footage ("Vorkath - deadly dragonfire"): the bomb lands 5 ticks after the throw, as his next attack starts. */
export const BOMB_FLIGHT = 5;

/** His mouth: about 3 tiles in front of his middle and under a tile up (measured on the cache model's attack poses). */
const MOUTH = { start: 100, forward: 3 } as const;
/** Breath and bolts leave as his head lunges, half a second (25 client cycles) into the attack. */
const BREATH = { ...MOUTH, delay: 25 } as const;
/** Firebombs and the spawn are thrown from his raised head. */
const LOB = { start: 128, forward: 3, delay: 25 } as const;

export const ACID_POOLS = 75;
export const ACID_FLIGHT = 2;
export const ACID_DAMAGE = range(1, 10);
/** seq.ds2_vorkath_acid runs 900 client cycles: the spit, then one fireball a tick. */
export const ACID_PHASE_TICKS = 30;
export const RAPID_FIRE_START = 5;
export const RAPID_FIRE_SHOTS = 25;
export const RAPID_FIRE_DAMAGE = range(25, 41);
/** Vorkath takes half damage from the acid spit to the last fireball. */
export const ACID_REDUCTION = 0.5;
/** Hits on Vorkath in one acid phase, untouched, for the "The Walk" combat achievement. */
export const THE_WALK_HITS = 12;

export const SPAWN_HP = 38;
export const SPAWN_MAX = 60;
export const SPAWN_DISTANCE = 10;
const SPAWN_THROW_AFTER = 2;
const SPAWN_FLIGHT = 3;
/** seq.ds2_spawn_egg (30 client cycles) before it starts walking. */
const SPAWN_HATCH = 1;

/** Relative odds of each standard attack (Mod Ash: magic 3, ranged 4; melee takes half of ranged's when you stand beside him). */
const WEIGHTS = { magic: 3, ranged: 4, dragonfire: 1, venom: 1, corrupt: 1, bomb: 1 } as const;
const MELEE_SHARE = 2;

export type Standard = "melee" | "ranged" | "magic" | "dragonfire" | "venom" | "corrupt" | "bomb";
export type Special = "acid" | "spawn";
export type Phase = "asleep" | "waking" | "fighting" | "dying";
export type DamageSource = "melee" | "ranged" | "magic" | "dragonfire" | "bomb" | "acid" | "rapid" | "spawn" | "venom";

export interface DragonfireProtection {
    shield: "none" | "anti" | "wyvern";
    potion: "none" | "antifire" | "super";
    prayer: boolean;
}

/**
 * Highest dragonfire hit for a protection setup (Dragonfire/Vorkath table). [burnt] is Vorkath
 * winning the accuracy roll ("You're horribly burnt"), which only matters with no shield or prayer.
 */
export function dragonfireMax(p: DragonfireProtection, burnt: boolean): number {
    if (p.shield === "anti") return { none: 20, antifire: 10, super: 0 }[p.potion];
    if (p.shield === "wyvern") return { none: 25, antifire: 15, super: 5 }[p.potion];
    if (p.prayer) return { none: 30, antifire: 20, super: 10 }[p.potion];
    return burnt ? { none: 80, antifire: 70, super: 60 }[p.potion] : { none: 50, antifire: 40, super: 30 }[p.potion];
}

/** Explosion of a spawn that reaches you: 60 at full health, less as it was hurt. */
export const spawnExplosion = (hp: number) => Math.floor((SPAWN_MAX * Math.max(0, hp)) / SPAWN_HP);

/** OSRS magic projectile flight: 1 + (1 + distance) / 3 ticks. */
export const magicDelay = (distance: number) => 1 + Math.floor((1 + distance) / 3);
/** OSRS ranged projectile flight: 1 + (3 + distance) / 6 ticks. */
export const rangedDelay = (distance: number) => 1 + Math.floor((3 + distance) / 6);

/** What the engine does for the fight: accuracy rolls on the player, prayers, venom, freezes. */
export interface VorkathHooks {
    /** An engine-rolled attack on the player landing after [delay] ticks; returns the damage it will deal. */
    attack(style: "melee" | "ranged" | "magic", max: number, delay: number): number;
    /** Vorkath's magic accuracy roll on the player (dragonfire: "horribly burnt" when it lands). */
    magicAccurate(): boolean;
    protection(): DragonfireProtection;
    disablePrayers(): void;
    /** Envenoms the player; false when they are immune. */
    envenom(): boolean;
    freeze(frozen: boolean): void;
}

/** One kill's record for the training panel. */
export interface KillRecord {
    ticks: number;
    taken: Record<DamageSource, number>;
    acidPhases: number;
    /** Hits you landed on Vorkath during acid phases you got through untouched (the Walk needs THE_WALK_HITS). */
    cleanAcidHits: number[];
    fireballsDodged: number;
    fireballsTaken: number;
    acidSteps: number;
    bombsDodged: number;
    bombsTaken: number;
    /** Ticks from the freezing breath to the player killing the spawn, for each spawn killed (not exploded). */
    spawnTicks: number[];
    spawnExplosions: number;
}

const emptyTaken = (): Record<DamageSource, number> => ({
    melee: 0,
    ranged: 0,
    magic: 0,
    dragonfire: 0,
    bomb: 0,
    acid: 0,
    rapid: 0,
    spawn: 0,
    venom: 0,
});

const newRecord = (): KillRecord => ({
    ticks: 0,
    taken: emptyTaken(),
    acidPhases: 0,
    cleanAcidHits: [],
    fireballsDodged: 0,
    fireballsTaken: 0,
    acidSteps: 0,
    bombsDodged: 0,
    bombsTaken: 0,
    spawnTicks: [],
    spawnExplosions: 0,
});

interface AcidPhase {
    started: number;
    pools: Map<string, Tile>;
    shotsFired: number;
    hits: number;
    hurt: boolean;
}

interface SpawnPhase {
    started: number;
    spawn: SimNpc | null;
    /** Vorkath died after throwing it: it dies harmlessly when it reaches you. */
    harmless: boolean;
}

export class VorkathFight {
    readonly vorkath: SimNpc;
    phase: Phase = "asleep";
    ticks = 0;
    acid: AcidPhase | null = null;
    spawnPhase: SpawnPhase | null = null;
    /** The spawn on the floor, if any (it outlives Vorkath's death). */
    spawn: SimNpc | null = null;
    nextSpecial: Special;
    standardsDone = 0;
    readonly record: KillRecord[] = [];
    current = newRecord();
    private cooldown = 0;
    private phaseTicks = 0;
    private frozen = false;
    private spawnHatching = 0;
    private readonly shots: { at: Tile; lands: number }[] = [];
    private readonly bombs: { at: Tile; lands: number }[] = [];

    constructor(
        private readonly fx: Fx,
        private readonly player: SimPlayer,
        private readonly hooks: VorkathHooks,
        /** Whether a tile is floor you can stand on (cache collision; Vorkath's own tiles excluded by the fight). */
        private readonly open: (t: Tile) => boolean,
    ) {
        this.vorkath = new SimNpc("npc.vorkath", VORKATH_TILE, VORKATH_HP);
        this.nextSpecial = fx.random.bool() ? "acid" : "spawn";
    }

    /** Vorkath takes damage: only while awake, never with a spawn out, half during the acid barrage. */
    get immune(): boolean {
        return this.phase !== "fighting" || this.spawnPhase !== null;
    }

    get awake(): boolean {
        return this.phase === "fighting";
    }

    /** "Poke": wakes him; he attacks once he is up. */
    poke(): boolean {
        if (this.phase !== "asleep") return false;
        this.phase = "waking";
        this.phaseTicks = WAKE_TICKS;
        this.vorkath.hp = VORKATH_HP;
        this.standardsDone = 0;
        this.current = newRecord();
        this.fx.anim(this.vorkath, "seq.ds2_vorkath_spawn");
        return true;
    }

    /** Covers Vorkath's 7x7 body. */
    underVorkath(t: Tile): boolean {
        const v = this.vorkath.tile;
        return t.x >= v.x && t.x < v.x + VORKATH_SIZE && t.z >= v.z && t.z < v.z + VORKATH_SIZE;
    }

    /** Tiles between the player and Vorkath's nearest edge. */
    distance(t: Tile = this.player.tile): number {
        const v = this.vorkath.tile;
        const dx = Math.max(0, v.x - t.x, t.x - (v.x + VORKATH_SIZE - 1));
        const dz = Math.max(0, v.z - t.z, t.z - (v.z + VORKATH_SIZE - 1));
        return Math.max(dx, dz);
    }

    /** Next to him, diagonals included: the only place he can bite. */
    inMelee(t: Tile = this.player.tile): boolean {
        return this.distance(t) === 1;
    }

    /** Whether the arena floor at [t] can take acid or a spawn. */
    floor(t: Tile): boolean {
        return t.x >= ARENA.minX && t.x <= ARENA.maxX && t.z >= ARENA.minZ && t.z <= ARENA.maxZ && !this.underVorkath(t) && this.open(t);
    }

    /**
     * A hit from the player. Returns what Vorkath actually takes: nothing while a spawn is out (or
     * he is asleep), half during the acid barrage.
     */
    hitVorkath(rolled: number): number {
        if (this.immune) return 0;
        let dealt = Math.max(0, rolled);
        if (this.acid) {
            dealt = Math.floor(dealt * ACID_REDUCTION);
            this.acid.hits++;
        }
        dealt = Math.min(this.vorkath.hp, dealt);
        this.vorkath.hp -= dealt;
        if (this.vorkath.hp <= 0) this.die();
        return dealt;
    }

    /** A hit on the spawn; Crumble Undead always kills it outright. */
    hitSpawn(rolled: number, crumbleUndead: boolean): number {
        const spawn = this.spawn;
        if (!spawn || !spawn.alive) return 0;
        const dealt = crumbleUndead ? spawn.hp : Math.min(spawn.hp, Math.max(0, rolled));
        spawn.hp -= dealt;
        if (!spawn.alive) this.spawnGone(false);
        return dealt;
    }

    /** One tick. [passed] are the tiles the player crossed since last tick (a run step crosses two). */
    tick(passed: readonly Tile[] = [this.player.tile]): void {
        this.ticks++;
        if (this.phase === "waking") {
            if (--this.phaseTicks <= 0) {
                this.phase = "fighting";
                this.cooldown = 1;
            }
            return;
        }
        if (this.phase === "fighting") this.current.ticks++;
        this.landShots();
        this.landBombs();
        this.burn(passed);
        this.stepSpawn();
        if (this.phase === "dying") {
            if (--this.phaseTicks <= 0) this.sleep();
            return;
        }
        if (this.phase !== "fighting") return;
        if (this.acid) {
            this.runAcid();
            return;
        }
        if (this.cooldown > 0) this.cooldown--;
        if (this.spawnPhase || this.cooldown > 0) return;
        this.cooldown = ATTACK_SPEED;
        if (this.standardsDone >= STANDARD_BEFORE_SPECIAL) {
            this.standardsDone = 0;
            const special = this.nextSpecial;
            this.nextSpecial = special === "acid" ? "spawn" : "acid";
            if (special === "acid") this.startAcid();
            else this.startSpawn();
            return;
        }
        this.standardsDone++;
        this.standard(this.pickStandard());
    }

    /** Weighted pick; melee only when you stand beside him, taking half of ranged's share. */
    pickStandard(): Standard {
        const melee = this.inMelee();
        const table: [Standard, number][] = [
            ["magic", WEIGHTS.magic],
            ["ranged", melee ? WEIGHTS.ranged - MELEE_SHARE : WEIGHTS.ranged],
            ["melee", melee ? MELEE_SHARE : 0],
            ["dragonfire", WEIGHTS.dragonfire],
            ["venom", WEIGHTS.venom],
            ["corrupt", WEIGHTS.corrupt],
            ["bomb", WEIGHTS.bomb],
        ];
        const total = table.reduce((sum, [, w]) => sum + w, 0);
        let roll = this.fx.random.nextInt(total);
        for (const [kind, weight] of table) {
            if (roll < weight) return kind;
            roll -= weight;
        }
        return "magic";
    }

    standard(kind: Standard): void {
        const fx = this.fx;
        const v = this.vorkath;
        const p = this.player;
        const d = this.distance();
        switch (kind) {
            case "melee": {
                fx.anim(v, "seq.ds2_vorkath_attack_melee");
                this.take("melee", this.hooks.attack("melee", MELEE_MAX, 0));
                return;
            }
            case "ranged": {
                const delay = rangedDelay(d);
                fx.anim(v, "seq.ds2_vorkath_ranged");
                fx.sound("synth.vorkath_attack_2", v);
                fx.projectile(v, p, "spotanim.vorkath_ranged_travel", delay, BREATH);
                fx.later(delay, () => fx.spot("spotanim.vorkath_ranged_impact", p));
                this.take("ranged", this.hooks.attack("ranged", RANGED_MAX, delay));
                return;
            }
            case "magic": {
                const delay = magicDelay(d);
                fx.anim(v, "seq.ds2_vorkath_ranged");
                fx.sound("synth.vorkath_attack_2", v);
                fx.projectile(v, p, "spotanim.vorkath_magic_travel", delay, BREATH);
                fx.later(delay, () => fx.spot("spotanim.vorkath_magic_impact", p));
                this.take("magic", this.hooks.attack("magic", MAGIC_MAX, delay));
                return;
            }
            case "dragonfire":
            case "venom":
            case "corrupt":
                this.dragonfire(kind, magicDelay(d));
                return;
            case "bomb": {
                const at = p.tile;
                fx.anim(v, "seq.ds2_vorkath_ranged_up");
                fx.projectile(v, at, "spotanim.vorkath_area_travel", BOMB_FLIGHT, LOB);
                this.bombs.push({ at, lands: this.ticks + BOMB_FLIGHT });
                return;
            }
        }
    }

    private dragonfire(kind: "dragonfire" | "venom" | "corrupt", delay: number) {
        const fx = this.fx;
        const p = this.player;
        const protection = this.hooks.protection();
        const exposed = protection.shield === "none" && !protection.prayer;
        const burnt = this.hooks.magicAccurate();
        const damage = fx.roll(range(0, dragonfireMax(protection, burnt)));
        const travel = { dragonfire: "spotanim.dragon_ranged_fire_attack", venom: "spotanim.dragon_ranged_venom_attack", corrupt: "spotanim.dragon_ranged_corrupting_attack" }[kind];
        fx.anim(this.vorkath, "seq.ds2_vorkath_ranged");
        fx.sound(kind === "dragonfire" ? "synth.dragonbreath" : "synth.toxicbreath", this.vorkath);
        fx.projectile(this.vorkath, p, travel, delay, BREATH);
        fx.hazard(p, damage, delay, kind === "dragonfire" ? "Dragonfire" : kind === "venom" ? "Venom dragonfire" : "Corrupted dragonfire");
        this.take("dragonfire", damage);
        fx.later(delay, () => {
            if (exposed) fx.message(burnt ? "You're horribly burnt by the dragon fire!" : "You manage to resist some of the dragon fire!");
            if (kind === "venom") {
                fx.spot("spotanim.dragon_venom_impact", p);
                this.hooks.envenom();
            } else if (kind === "corrupt") {
                fx.spot("spotanim.dragon_corrupting_impact", p);
                this.hooks.disablePrayers();
                fx.message("Your prayers have been disabled!", "ff0000");
            }
        });
    }

    private startAcid() {
        const fx = this.fx;
        const v = this.vorkath;
        this.current.acidPhases++;
        const candidates: Tile[] = [];
        for (let x = ARENA.minX; x <= ARENA.maxX; x++)
            for (let z = BACK_ROW + 1; z <= ARENA.maxZ; z++) if (this.floor(tile(x, z))) candidates.push(tile(x, z));
        const pools = new Map<string, Tile>();
        const own = this.player.tile;
        pools.set(tileKey(own), own);
        for (const t of fx.random.shuffle(candidates)) {
            if (pools.size >= ACID_POOLS) break;
            pools.set(tileKey(t), t);
        }
        this.acid = { started: this.ticks, pools: new Map(), shotsFired: 0, hits: 0, hurt: false };
        fx.anim(v, "seq.ds2_vorkath_acid");
        for (const t of pools.values()) fx.projectile(v, t, "spotanim.vorkath_acid_travel", ACID_FLIGHT, MOUTH);
        fx.later(ACID_FLIGHT, () => {
            if (!this.acid) return;
            for (const [key, t] of pools) {
                this.acid.pools.set(key, t);
                fx.addLoc("loc.vorkath_acid", t);
            }
        });
    }

    private runAcid() {
        const acid = this.acid!;
        const elapsed = this.ticks - acid.started;
        if (elapsed >= RAPID_FIRE_START && acid.shotsFired < RAPID_FIRE_SHOTS) {
            acid.shotsFired++;
            const at = this.player.tile;
            this.fx.projectile(this.vorkath, at, "spotanim.vorkath_area_small_travel", 1, MOUTH);
            this.shots.push({ at, lands: this.ticks + 1 });
        }
        if (elapsed >= ACID_PHASE_TICKS) this.endAcid();
    }

    private endAcid() {
        const acid = this.acid;
        if (!acid) return;
        this.acid = null;
        for (const loc of this.fx.liveLocs) if (loc.type === "loc.vorkath_acid") this.fx.delLoc(loc);
        if (this.phase !== "fighting") return;
        this.cooldown = ATTACK_SPEED;
        if (!acid.hurt) {
            this.current.cleanAcidHits.push(acid.hits);
            this.fx.message(`Acid phase: ${acid.hits} hit${acid.hits === 1 ? "" : "s"} on Vorkath, no damage taken.`, acid.hits >= THE_WALK_HITS ? "00ff00" : "ffff00");
        } else this.fx.message(`Acid phase: ${acid.hits} hit${acid.hits === 1 ? "" : "s"} on Vorkath, but you were hit.`, "ff981f");
    }

    /** Acid under the player (or crossed in a run step) burns them and heals him. */
    private burn(passed: readonly Tile[]) {
        if (!this.acid || this.acid.pools.size === 0) return;
        if (!passed.some((t) => this.acid!.pools.has(tileKey(t)))) return;
        const damage = this.fx.roll(ACID_DAMAGE);
        const dealt = Math.min(damage, this.player.hp);
        this.fx.hazard(this.player, damage, 0, "acid");
        this.vorkath.heal(dealt);
        this.acid.hurt = true;
        this.current.acidSteps++;
        this.take("acid", dealt);
    }

    private landShots() {
        for (const shot of [...this.shots]) {
            if (shot.lands > this.ticks) continue;
            this.shots.splice(this.shots.indexOf(shot), 1);
            if (!this.player.alive) continue;
            if (sameTile(this.player.tile, shot.at)) {
                const damage = this.fx.roll(RAPID_FIRE_DAMAGE);
                this.fx.hazard(this.player, damage, 0, "rapid");
                this.take("rapid", Math.min(damage, this.player.hp));
                this.current.fireballsTaken++;
                if (this.acid) this.acid.hurt = true;
            } else this.current.fireballsDodged++;
        }
    }

    private landBombs() {
        for (const bomb of [...this.bombs]) {
            if (bomb.lands > this.ticks) continue;
            this.bombs.splice(this.bombs.indexOf(bomb), 1);
            this.fx.sound("synth.vorkath_area", bomb.at);
            const away = chebyshev(this.player.tile, bomb.at);
            if (away > 1 || !this.player.alive) {
                this.current.bombsDodged++;
                continue;
            }
            const roll = this.fx.roll(BOMB_DAMAGE);
            const damage = away === 0 ? roll : Math.floor(roll / 2);
            this.fx.hazard(this.player, damage, 0, "bomb");
            this.take("bomb", Math.min(damage, this.player.hp));
            this.current.bombsTaken++;
        }
    }

    private startSpawn() {
        const fx = this.fx;
        const v = this.vorkath;
        const p = this.player;
        const phase: SpawnPhase = { started: this.ticks, spawn: null, harmless: false };
        this.spawnPhase = phase;
        const breath = magicDelay(this.distance());
        fx.anim(v, "seq.ds2_vorkath_ranged");
        fx.sound("synth.kingicebreath", v);
        fx.projectile(v, p, "spotanim.dragon_ranged_ice_attack", breath, BREATH);
        fx.later(breath, () => {
            if (this.spawnPhase !== phase) return;
            this.frozen = true;
            this.hooks.freeze(true);
            fx.message("You have been frozen!");
        });
        fx.later(SPAWN_THROW_AFTER, () => {
            if (this.phase !== "fighting") return;
            const at = this.spawnLanding();
            fx.anim(v, "seq.ds2_vorkath_ranged_up");
            fx.projectile(v, at, "spotanim.vorkath_spawn_travel", SPAWN_FLIGHT, LOB);
            fx.later(SPAWN_FLIGHT, () => {
                const spawn = new SimNpc("npc.vorkath_spawn", at, SPAWN_HP);
                this.spawn = spawn;
                this.spawnHatching = SPAWN_HATCH;
                phase.spawn = spawn;
                if (this.phase !== "fighting") phase.harmless = true;
                fx.anim(spawn, "seq.ds2_spawn_egg");
            });
        });
    }

    /**
     * A floor tile ten tiles from the player, or the farthest one closer than that, from which the spawn's
     * walk reaches the frozen player: one behind Vorkath would leave it stuck against him for good.
     */
    spawnLanding(): Tile {
        const p = this.player.tile;
        for (let reach = SPAWN_DISTANCE; reach > 1; reach--) {
            const ring: Tile[] = [];
            for (let x = p.x - reach; x <= p.x + reach; x++)
                for (let z = p.z - reach; z <= p.z + reach; z++) {
                    const t = tile(x, z);
                    if (chebyshev(t, p) === reach && this.floor(t) && this.spawnReaches(t)) ring.push(t);
                }
            if (ring.length > 0) return this.fx.random.pick(ring);
        }
        return p;
    }

    /** Whether a spawn walking from [from] (stepSpawn's steps) ends up beside the player. */
    private spawnReaches(from: Tile): boolean {
        const p = this.player.tile;
        let at = from;
        for (let steps = 0; steps <= SPAWN_DISTANCE * 2; steps++) {
            if (chebyshev(at, p) <= 1) return true;
            const next = this.spawnStep(at, p);
            if (!next) return false;
            at = next;
        }
        return false;
    }

    /** The spawn's next tile from [at] towards [p]: diagonal first, then either straight step; null when blocked. */
    private spawnStep(at: Tile, p: Tile): Tile | null {
        const dx = Math.sign(p.x - at.x);
        const dz = Math.sign(p.z - at.z);
        const options = [tile(at.x + dx, at.z + dz), tile(at.x + dx, at.z), tile(at.x, at.z + dz)];
        return options.find((t) => !sameTile(t, at) && !sameTile(t, p) && this.floor(t)) ?? null;
    }

    /** The spawn walks a tile a tick at the frozen player and explodes once beside them. */
    private stepSpawn() {
        const spawn = this.spawn;
        if (!spawn || !spawn.alive) return;
        if (this.spawnHatching > 0) {
            this.spawnHatching--;
            return;
        }
        const p = this.player.tile;
        if (chebyshev(spawn.tile, p) > 1) {
            const next = this.spawnStep(spawn.tile, p);
            if (next) spawn.tile = next;
        }
        if (chebyshev(spawn.tile, p) > 1) return;
        const harmless = this.spawnPhase?.harmless ?? true;
        const damage = harmless ? 0 : spawnExplosion(spawn.hp);
        this.fx.anim(spawn, "seq.ds2_spawn_attack");
        spawn.hp = 0;
        if (damage > 0) {
            this.fx.hazard(this.player, damage, 0, "spawn");
            this.take("spawn", Math.min(damage, this.player.hp));
        }
        this.current.spawnExplosions++;
        this.spawnGone(true);
    }

    private spawnGone(exploded: boolean) {
        const phase = this.spawnPhase;
        if (phase && !phase.harmless && !exploded) this.current.spawnTicks.push(this.ticks - phase.started);
        if (!exploded && this.spawn) this.fx.anim(this.spawn, "seq.ds2_spawn_death");
        this.spawnPhase = null;
        this.unfreeze();
        this.cooldown = Math.max(this.cooldown, 2);
    }

    private unfreeze() {
        if (!this.frozen) return;
        this.frozen = false;
        this.hooks.freeze(false);
    }

    private die() {
        this.phase = "dying";
        this.phaseTicks = DEATH_TICKS;
        this.fx.cancelHits();
        this.fx.anim(this.vorkath, "seq.ds2_vorkath_death");
        this.endAcid();
        this.shots.length = 0;
        this.bombs.length = 0;
        if (this.spawnPhase) this.spawnPhase.harmless = true;
        this.spawnPhase = null;
        this.unfreeze();
        this.record.push(this.current);
        const seconds = (this.current.ticks * 0.6).toFixed(1);
        this.fx.message(`Vorkath killed in ${seconds}s (kill ${this.record.length}).`, "00ff00");
    }

    private sleep() {
        this.phase = "asleep";
        this.vorkath.hp = VORKATH_HP;
        this.standardsDone = 0;
        this.nextSpecial = this.fx.random.bool() ? "acid" : "spawn";
    }

    private take(source: DamageSource, damage: number) {
        if (damage > 0) this.current.taken[source] += damage;
    }

    /** Venom ticks land through the fight so the panel can count them. */
    venomHit(damage: number) {
        this.take("venom", damage);
    }
}

/**
 * Venom on one player (wiki): the first hit 30 ticks after it takes, 6, then 2 more each hit up to
 * 20, every 30 ticks. Anti-venom cures it and keeps it off for a while.
 */
export class Venom {
    /** Damage of the next hit; 0 when not envenomed. */
    damage = 0;
    immune = 0;
    private ticks = 0;

    static readonly FIRST = 6;
    static readonly STEP = 2;
    static readonly CAP = 20;
    static readonly INTERVAL = 30;

    get active(): boolean {
        return this.damage > 0;
    }

    apply(): boolean {
        if (this.immune > 0) return false;
        if (this.damage === 0) {
            this.damage = Venom.FIRST;
            this.ticks = 0;
        }
        return true;
    }

    cure(immunity = 0): void {
        this.damage = 0;
        this.immune = Math.max(this.immune, immunity);
    }

    /** Damage dealt this tick (0 between hits). */
    tick(): number {
        if (this.immune > 0) this.immune--;
        if (this.damage === 0) return 0;
        if (++this.ticks < Venom.INTERVAL) return 0;
        this.ticks = 0;
        const hit = this.damage;
        this.damage = Math.min(Venom.CAP, this.damage + Venom.STEP);
        return hit;
    }
}
