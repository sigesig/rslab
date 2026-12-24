import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx, SimLoc } from "../../core/fx.js";
import { Range } from "../../core/rng.js";
import { Tile, chebyshev, sameTile, tile, tileKey, translate } from "../../core/tile.js";
import { DAWN_LIGHTNING, DUSK_LIGHTNING } from "./spots.js";

/**
 * The Grotesque Guardians (Grotesque Guardians, .../Strategies, Dusk, Dawn on the OSRS Wiki). Numbers marked
 * "guess" have no wiki or cache source and are listed in docs/DEVELOPMENT.md.
 */

/** Infobox: 450 hitpoints each; Dawn flies up, and later Dusk calls her back, at 55% ("around 50%" on the main page). */
export const HITPOINTS = 450;
export const HALF = Math.floor(HITPOINTS * 0.55);
/** Below this a rock hammer (or the Gargoyle smasher unlock) finishes a guardian. */
export const SMASH_BELOW = 10;
/** Both attack every 6 ticks (infobox). */
export const ATTACK_SPEED = 6;
export const SIZE = 4;
/** Dusk's last form is a 6x6 monster (cache npc gargboss_dusk_phase4). */
export const ENRAGED_SIZE = 6;

/** Max hits: Dusk's slash 15, Dawn's kick 15 and her two ranged orbs 9 each; Dusk's last form slashes up to 26. */
export const DUSK_MELEE_MAX = 15;
export const DAWN_MELEE_MAX = 15;
export const DAWN_RANGED_MAX = 9;
export const ENRAGED_MELEE_MAX = 26;
/**
 * Dusk's last-form ranged orbs (Mod Ash): on a successful roll the first does 60% of his max outright, the second rolls
 * 0..60% of it and then 0..that; prayer halves each. A 25 max gives the wiki's 15x2 (7x2 prayed).
 */
export const ENRAGED_RANGED_BASE = 25;
export const ORB_SHARE = 0.6;
export const ORB_PRAYED = 0.5;
/** "Protect from Melee will reduce the damage dealt by 80%." */
export const MELEE_PRAYED = 0.2;
/** Dawn's ranged orbs are fully blocked by Protect from Missiles (guess: the wiki only says "pray against"). */
export const DAWN_RANGED_PRAYED = 0;

/** Dawn's Stone Ball: one time in five she throws it (guess), a 3x3 that freezes for 10 ticks and hits up to 15. */
export const STONE_BALL_ODDS = 5;
export const STONE_BALL_MAX = 15;
export const STONE_FREEZE = 10;
/** Next to her, half her attacks are a kick (guess: "occasionally"). */
export const KICK_ODDS = 2;

/**
 * Dusk's blinding attack: the attack after a slash. He charges for 8 ticks after the slash (guess, so a 4- or 5-tick
 * weapon fits three attacks), then bursts 3 ticks into the animation: next to or under him you take 22-33 (guess
 * inside the wiki's "high 20s", infobox max 33), are knocked back and blinded.
 */
export const BLAST_AFTER_SLASH = 8;
export const BLAST_LANDS = 3;
export const BLAST_RECOVER = 7;
export const BLAST_DAMAGE: Range = { min: 22, max: 33 };
export const KNOCKBACK = 2;
export const BLIND_TICKS = 4;
/** Standing under Dusk on his second or last form: "trampled ... 30-40 damage". */
export const TRAMPLE: Range = { min: 30, max: 40 };

/**
 * Rockfall: 9-10 rocks with a shadow each, falling at four speeds (the cache's debris shadows run 90, 120, 150 and
 * 180 client cycles: 3-6 ticks), 3x3 each, up to 22 on the edge; a rock on your own tile also stuns you for 10 ticks.
 * First one 8 ticks into phase two, then every 20 (guess: "occasionally").
 */
export const ROCK_SPEEDS = [3, 4, 5, 6] as const;
export const ROCK_MAX = 22;
export const ROCK_STUN = 10;
export const ROCKFALL_FIRST = 8;
export const ROCKFALL_EVERY = 20;

/**
 * Lightning: eight waves a tick apart, each vortex's graphic (gg_dusk_lightning_1..8 / gg_dawn_lightning_1..8) runs
 * 13..6 ticks so every one ends on the same tick. A vortex warns for 2 ticks ("a one-second warning"), then strikes
 * its tile and the eight around it for 5-10 a tick. Two vortices a wave, one on you (guess from the wiki picture).
 */
export const LIGHTNING_WAVES = 8;
export const LIGHTNING_END = 13;
export const LIGHTNING_WARN = 2;
export const LIGHTNING_DAMAGE: Range = { min: 5, max: 10 };
export const LIGHTNING_PER_WAVE = 2;
/** Dusk's fly-over (seq gg_dusk_fly_transition, 5 ticks) and Dawn's descent (4 ticks) before the lightning. */
export const LIGHTNING_SETTLE = 5;

/**
 * Energy spheres: 3 (one time in four 2, guess) thrown out at the start of phase three and every 40 ticks (guess);
 * each grows small, medium, large 8 ticks a stage (guess: "a few seconds") and then flies back to heal Dawn 90.
 */
export const SPHERE_STAGE = 8;
export const SPHERE_HEAL = 90;
export const SPHERE_EVERY = 40;
export const SPHERE_FLIGHT = 3;
export const SPHERE_LOCS = ["loc.gargboss_healsphere_small", "loc.gargboss_healsphere_med", "loc.gargboss_healsphere_large"] as const;

/**
 * Dawn's essence: her smash (seq gg_dawn_death_smash, 4 ticks), then Dusk rises in his last form (seq
 * gg_dusk_enrage_spawn, 15 ticks) and opens with the prison.
 */
export const DAWN_SMASH = 4;
export const ENRAGE_SPAWN = 15;

/**
 * Prison (seq gg_dusk_enrage_attack_special, 13 ticks): 4 ticks in he drags you somewhere and rings a 3x3 cell with a
 * 5x5 wall of flames missing one; 5 ticks later anyone still in the cell takes 45-65 (guess within "up to 65") and
 * Dusk heals that much. Again every 30 ticks after the first (guess: "periodically").
 */
export const PRISON_DRAG = 4;
export const PRISON_HOLD = 5;
export const PRISON_LENGTH = 13;
export const PRISON_DAMAGE: Range = { min: 45, max: 65 };
export const PRISON_EVERY = 30;
/** First attack of the last form: twice as likely to be the style you aren't praying; then 1/6 a switch, 1/3 when prayed. */
export const SWITCH_ODDS = 6;
export const SWITCH_PRAYED_ODDS = 3;

/** Region 6727: the roof's floor, 16x16, and where things stand (cache map, wiki tile pack). */
export const ARENA = { x0: 25, z0: 23, x1: 40, z1: 38 } as const;
export const BELL_TILE = tile(31, 39);
export const PLAYER_START = tile(31, 37);
/** The statues on their plinths (slayer_roof_plinth_dusk west, _dawn east). */
export const DUSK_PLINTH = tile(21, 29);
export const DAWN_PLINTH = tile(41, 29);
/** Where they land in the arena after waking (guess: in front of their plinths). */
export const DUSK_START = tile(25, 29);
export const DAWN_START = tile(37, 29);
/** Lightning spots: "Dusk will quickly fly over to the west", Dawn comes down in the east (wiki picture of the attack). */
export const DUSK_LIGHTNING_TILE = tile(26, 30);
export const DAWN_LIGHTNING_TILE = tile(36, 30);
/** Ticks from ringing the bell until they fight: both wake (seqs gg_dusk_spawn / gg_dawn_spawn, 10 ticks), then jump and fly in (4). */
export const WAKE_TICKS = 10;
export const ARRIVE_TICKS = 4;

export const inArena = (t: Tile) => t.x >= ARENA.x0 && t.x <= ARENA.x1 && t.z >= ARENA.z0 && t.z <= ARENA.z1;

/** Chebyshev distance between two boxes' nearest tiles (0 when they overlap). */
export function edgeDistance(a: Tile, aSize: number, b: Tile, bSize = 1): number {
    const gap = (p: number, ps: number, q: number, qs: number) => Math.max(p - (q + qs - 1), q - (p + ps - 1), 0);
    return Math.max(gap(a.x, aSize, b.x, bSize), gap(a.z, aSize, b.z, bSize));
}

/** Whether [t] is beside the box on one side (a melee reach, no diagonals). */
export function besideBox(box: Tile, size: number, t: Tile): boolean {
    const inX = t.x >= box.x && t.x < box.x + size;
    const inZ = t.z >= box.z && t.z < box.z + size;
    return (inZ && (t.x === box.x - 1 || t.x === box.x + size)) || (inX && (t.z === box.z - 1 || t.z === box.z + size));
}

export const under = (box: Tile, size: number, t: Tile) => edgeDistance(box, size, t) === 0;

export type Phase = "asleep" | "waking" | "dawn" | "dusk" | "lightning" | "spheres" | "essence" | "enraged" | "dead";

export type Attack =
    | { kind: "dusk-melee" }
    | { kind: "dawn-melee" }
    | { kind: "dawn-ranged" }
    | { kind: "enraged-melee" }
    | { kind: "enraged-ranged" };

export interface Rock {
    tile: Tile;
    lands: number;
    speed: number;
}

export interface Sphere {
    tile: Tile;
    stage: number;
    grows: number;
    loc: SimLoc | null;
}

export interface Prison {
    centre: Tile;
    gap: Tile;
    flames: Tile[];
    shut: number;
    over: number;
}

export interface GuardiansWorld {
    /** Open floor: no wall or scenery on it. */
    walkable(t: Tile): boolean;
    /** The player can't move or act for [ticks] (a rock on their head). */
    stun(ticks: number): void;
    /** A flash of light over the screen. */
    blind(ticks: number): void;
}

/** Tiles of a [size] box at [at]. */
export function boxTiles(at: Tile, size: number): Tile[] {
    const out: Tile[] = [];
    for (let dx = 0; dx < size; dx++) for (let dz = 0; dz < size; dz++) out.push(translate(at, dx, dz));
    return out;
}

/** The 16 wall tiles of the 5x5 around [centre], clockwise from the south-west corner. */
export function prisonRing(centre: Tile): Tile[] {
    const out: Tile[] = [];
    for (let dz = -2; dz <= 2; dz++) out.push(translate(centre, -2, dz));
    for (let dx = -1; dx <= 2; dx++) out.push(translate(centre, dx, 2));
    for (let dz = 1; dz >= -2; dz--) out.push(translate(centre, 2, dz));
    for (let dx = 1; dx >= -1; dx--) out.push(translate(centre, dx, -2));
    return out;
}

/**
 * Dusk and Dawn against one player. Engine-neutral: the region moves the npcs the engine's way, rolls the
 * accuracy-based [Attack]s and draws the effects; everything else (rocks, lightning, spheres, the blinding burst, the
 * prison, trampling) lands here through [Fx].
 */
export class GuardiansFight {
    readonly dusk = new SimNpc("npc.gargboss_dusk_phase1_defensive", DUSK_PLINTH, HITPOINTS);
    readonly dawn = new SimNpc("npc.gargboss_dawn_phase1", DAWN_PLINTH, HITPOINTS);
    phase: Phase = "asleep";
    ticks = 0;
    /** Tick the phase began. */
    since = 0;
    duskNext = 0;
    dawnNext = 0;
    /** Dusk's second form: whether his next attack is the blinding burst, and when it bursts. */
    blastNext = false;
    blastAt = -1;
    rockNext = 0;
    readonly rocks: Rock[] = [];
    lightning: { tile: Tile; dusk: boolean; wave: number; strikes: number }[] = [];
    readonly spheres: Sphere[] = [];
    sphereNext = 0;
    prison: Prison | null = null;
    prisonNext = 0;
    /** The first prison comes as he rises: he can't be hurt until it ends. */
    shielded = false;
    /** Last form: the style he uses (melee or ranged) and whether he has attacked yet. */
    enragedStyle: "melee" | "ranged" = "melee";
    enragedAttacks = 0;
    /** Ticks a guardian stands still (a special, a fly-over). */
    duskLocked = 0;
    dawnLocked = 0;
    /** Where the region should move each guardian this tick (a jump, a fly-over, the drag), not walked. */
    readonly moves: { npc: SimNpc; to: Tile }[] = [];
    /** Whether Dawn is in the arena (she flies off in phase two and dies before the last). */
    dawnHere = false;
    killedAt = -1;
    /** Practice score. */
    absorbed = 0;
    healed = 0;
    rockHits = 0;
    blastHits = 0;
    lightningDamage = 0;
    prisonHits = 0;
    private readonly later: { at: number; run: () => void }[] = [];

    constructor(
        readonly fx: Fx,
        readonly player: SimPlayer,
        readonly world: GuardiansWorld,
        /** Smash at under 10 hitpoints by itself (Gargoyle smasher) rather than waiting for a rock hammer. */
        readonly smasher = true,
    ) {}

    get dead() {
        return this.killedAt >= 0;
    }

    get duskSize() {
        return this.phase === "enraged" || this.phase === "dead" ? ENRAGED_SIZE : SIZE;
    }

    /** Which of the two the player can hurt now, and how. */
    duskVulnerable(): boolean {
        return (this.phase === "dusk" || this.phase === "enraged") && !this.shielded;
    }

    dawnVulnerable(): boolean {
        return this.dawnHere && (this.phase === "dawn" || this.phase === "spheres");
    }

    /** Whether a guardian may walk this tick. */
    duskMoves(): boolean {
        return this.duskLocked === 0 && ["dawn", "dusk", "spheres", "enraged"].includes(this.phase) && !(this.phase === "enraged" && this.enragedStyle === "ranged");
    }

    private after(ticks: number, run: () => void) {
        this.later.push({ at: this.ticks + ticks, run });
    }

    private takeDue() {
        const at = this.later.findIndex((j) => j.at <= this.ticks);
        return at < 0 ? undefined : this.later.splice(at, 1)[0];
    }

    private enter(phase: Phase) {
        this.phase = phase;
        this.since = this.ticks;
    }

    /** Rings the Cloister Bell: both statues wake. */
    ring(): boolean {
        if (this.phase !== "asleep") {
            this.fx.message("Concentrate on your fight!");
            return false;
        }
        this.enter("waking");
        this.fx.sound("synth.godwars_gong");
        this.fx.anim(this.dusk, "seq.gg_dusk_spawn");
        this.fx.anim(this.dawn, "seq.gg_dawn_spawn");
        this.after(WAKE_TICKS, () => {
            this.fx.anim(this.dusk, "seq.gg_dusk_spawn_jump");
            this.fx.anim(this.dawn, "seq.gg_dawn_spawn_fly");
            this.moves.push({ npc: this.dusk, to: DUSK_START }, { npc: this.dawn, to: DAWN_START });
            this.dusk.tile = DUSK_START;
            this.dawn.tile = DAWN_START;
            this.dawnHere = true;
        });
        this.after(WAKE_TICKS + ARRIVE_TICKS, () => {
            this.enter("dawn");
            this.duskNext = this.ticks + 2;
            this.dawnNext = this.ticks + 1;
        });
        return true;
    }

    /** Practice: start straight at a later phase, both guardians already where that phase has them. */
    skipTo(start: "dusk" | "lightning" | "enraged") {
        this.later.length = 0;
        this.dawnHere = false;
        this.dusk.tile = DUSK_START;
        this.moves.push({ npc: this.dusk, to: DUSK_START });
        if (start === "dusk") {
            this.dawn.hp = HALF;
            this.dawnFlyOff();
            return;
        }
        this.dawn.hp = HALF;
        this.dusk.hp = HALF;
        if (start === "lightning") {
            this.startLightning();
            return;
        }
        this.dawn.hp = 0;
        this.dusk.hp = HALF;
        this.dusk.tile = DUSK_LIGHTNING_TILE;
        this.moves.push({ npc: this.dusk, to: DUSK_LIGHTNING_TILE });
        this.rise();
    }

    tick(): Attack[] {
        this.ticks++;
        const attacks: Attack[] = [];
        // One at a time, so a job due now that an earlier one adds still runs this tick.
        for (let job = this.takeDue(); job; job = this.takeDue()) if (!this.dead) job.run();
        if (this.dead) return attacks;
        if (this.duskLocked > 0) this.duskLocked--;
        if (this.dawnLocked > 0) this.dawnLocked--;
        this.rocksTick();
        this.lightningTick();
        this.spheresTick();
        this.prisonTick();
        this.blastTick();
        this.checkPhase();
        if (this.dead) return attacks;
        switch (this.phase) {
            case "dawn":
            case "spheres":
                this.push(attacks, this.dawnTurn());
                this.push(attacks, this.duskDefensiveTurn());
                if (this.phase === "spheres" && this.ticks >= this.sphereNext) this.throwSpheres();
                break;
            case "dusk":
                this.push(attacks, this.duskTurn());
                if (this.ticks >= this.rockNext) this.rockfall();
                break;
            case "enraged":
                this.push(attacks, this.enragedTurn());
                break;
            default:
                break;
        }
        return attacks;
    }

    private push(attacks: Attack[], attack: Attack | null) {
        if (attack) attacks.push(attack);
    }

    /** Phase changes driven by hitpoints and the smash. */
    private checkPhase() {
        if (this.phase === "dawn" && this.dawn.hp <= HALF) this.dawnFlyOff();
        else if (this.phase === "dusk" && this.dusk.hp <= HALF) this.startLightning();
        else if (this.phase === "spheres" && this.dawn.hp < SMASH_BELOW && this.smasher) this.smashDawn();
        else if (this.phase === "enraged" && this.dusk.hp < SMASH_BELOW && this.smasher) this.smashDusk();
    }

    /** A rock hammer used on a guardian: works only once it is weak enough. */
    smash(which: "dusk" | "dawn"): boolean {
        const npc = which === "dusk" ? this.dusk : this.dawn;
        const ready = which === "dusk" ? this.phase === "enraged" : this.phase === "spheres";
        if (!ready || npc.hp >= SMASH_BELOW) {
            this.fx.message(`${which === "dusk" ? "Dusk" : "Dawn"} isn't weak enough to be harmed by the hammer.`);
            return false;
        }
        if (which === "dawn") this.smashDawn();
        else this.smashDusk();
        return true;
    }

    // Phase one and three: Dawn ranged and kicks, Dusk walks up and slashes through his guard.

    private dawnTurn(): Attack | null {
        if (!this.dawnHere || this.dawnLocked > 0 || this.ticks < this.dawnNext) return null;
        this.dawnNext = this.ticks + ATTACK_SPEED;
        if (this.fx.random.nextInt(STONE_BALL_ODDS) === 0) {
            this.stoneBall();
            return null;
        }
        if (besideBox(this.dawn.tile, SIZE, this.player.tile) && this.fx.random.nextInt(KICK_ODDS) === 0) {
            this.fx.anim(this.dawn, "seq.gg_dawn_attack_slash");
            return { kind: "dawn-melee" };
        }
        this.fx.anim(this.dawn, "seq.gg_dawn_attack_ranged");
        return { kind: "dawn-ranged" };
    }

    private duskDefensiveTurn(): Attack | null {
        if (this.duskLocked > 0 || this.ticks < this.duskNext) return null;
        if (!besideBox(this.dusk.tile, SIZE, this.player.tile)) return null;
        this.duskNext = this.ticks + ATTACK_SPEED;
        this.fx.anim(this.dusk, "seq.gg_dusk_attack_slash_defensive");
        return { kind: "dusk-melee" };
    }

    /** The Stone Ball: thrown at your tile, its shadow there, lands 2 ticks later on the 3x3 around it (guess). */
    private stoneBall() {
        const at = this.player.tile;
        const flight = 2;
        this.fx.anim(this.dawn, "seq.gg_dawn_attack_stun");
        this.fx.projectile(this.dawn, at, "spotanim.gargboss_stun_ranged_projectile", flight, { start: 230, end: 0, delay: 30, angle: 20 });
        this.fx.spot("spotanim.gargboss_debris_shadow_60", at);
        this.after(flight, () => {
            this.fx.spot("spotanim.gargboss_exploding_projectile", at);
            if (chebyshev(this.player.tile, at) > 1) return;
            this.fx.hazard(this.player, this.fx.roll({ min: 0, max: STONE_BALL_MAX }), 0, "stone");
            this.player.frozenTicks = STONE_FREEZE;
            this.fx.message("You've been encased in stone!");
        });
    }

    // Phase two: Dusk alone, Dawn's rocks from above.

    private dawnFlyOff() {
        this.enter("dusk");
        this.fx.anim(this.dawn, "seq.gg_dawn_fly_up");
        this.dawnLocked = 2;
        this.after(2, () => {
            this.dawnHere = false;
        });
        this.blastNext = false;
        this.duskNext = this.ticks + 2;
        this.rockNext = this.ticks + ROCKFALL_FIRST;
        this.fx.message("Dawn flies up out of reach. Dusk's armour opens up!", "ff981f");
    }

    private duskTurn(): Attack | null {
        if (this.duskLocked > 0 || this.ticks < this.duskNext) return null;
        const size = SIZE;
        if (under(this.dusk.tile, size, this.player.tile)) {
            this.trample();
            this.duskNext = this.ticks + ATTACK_SPEED;
            return null;
        }
        if (this.blastNext) {
            this.blastNext = false;
            this.fx.anim(this.dusk, "seq.gg_dusk_attack_forcefield");
            this.duskLocked = BLAST_RECOVER;
            this.blastAt = this.ticks + BLAST_LANDS;
            this.duskNext = this.ticks + BLAST_RECOVER;
            return null;
        }
        if (!besideBox(this.dusk.tile, size, this.player.tile)) return null;
        this.fx.anim(this.dusk, "seq.gg_dusk_attack_slash");
        this.blastNext = true;
        this.duskNext = this.ticks + BLAST_AFTER_SLASH;
        return { kind: "dusk-melee" };
    }

    private blastTick() {
        if (this.blastAt !== this.ticks) return;
        this.blastAt = -1;
        if (edgeDistance(this.dusk.tile, this.duskSize, this.player.tile) > 1) return;
        this.blastHits++;
        this.fx.hazard(this.player, this.fx.roll(BLAST_DAMAGE), 0, "blast");
        this.world.blind(BLIND_TICKS);
        this.fx.teleport(this.player, this.pushedBack(this.dusk.tile, this.duskSize, KNOCKBACK));
    }

    /** Up to [tiles] straight away from the box's middle, stopping at a wall. */
    private pushedBack(box: Tile, size: number, tiles: number): Tile {
        const cx = box.x + (size - 1) / 2;
        const cz = box.z + (size - 1) / 2;
        const p = this.player.tile;
        const dx = Math.sign(Math.round(p.x - cx)) || 0;
        const dz = Math.sign(Math.round(p.z - cz)) || (dx === 0 ? -1 : 0);
        let at = p;
        for (let i = 0; i < tiles; i++) {
            const next = translate(at, dx, dz);
            if (!this.world.walkable(next) || !inArena(next)) break;
            at = next;
        }
        return at;
    }

    private trample() {
        this.fx.anim(this.dusk, this.phase === "enraged" ? "seq.gg_dusk_enrage_attack_slash" : "seq.gg_dusk_attack_sweep");
        this.fx.hazard(this.player, this.fx.roll(TRAMPLE), 0, "trample");
        this.fx.message("Dusk tramples you!");
    }

    private rockfall() {
        this.rockNext = this.ticks + ROCKFALL_EVERY;
        const count = 9 + this.fx.random.nextInt(2);
        const taken = new Set<string>();
        const tiles: Tile[] = [this.player.tile];
        taken.add(tileKey(this.player.tile));
        for (let tries = 0; tiles.length < count && tries < 200; tries++) {
            const t = tile(ARENA.x0 + this.fx.random.nextInt(ARENA.x1 - ARENA.x0 + 1), ARENA.z0 + this.fx.random.nextInt(ARENA.z1 - ARENA.z0 + 1));
            if (taken.has(tileKey(t)) || !this.world.walkable(t)) continue;
            taken.add(tileKey(t));
            tiles.push(t);
        }
        this.fx.sound("synth.l5_gg_dusk_falling_rocks_01");
        for (const t of tiles) {
            const speed = this.fx.random.pick(ROCK_SPEEDS);
            this.rocks.push({ tile: t, lands: this.ticks + speed, speed });
            this.fx.spot(ROCK_SHADOWS[speed], t);
        }
    }

    private rocksTick() {
        for (const rock of this.rocks.filter((r) => r.lands <= this.ticks)) {
            this.rocks.splice(this.rocks.indexOf(rock), 1);
            this.fx.spot("spotanim.gargboss_exploding_projectile", rock.tile);
            const d = chebyshev(this.player.tile, rock.tile);
            if (d > 1) continue;
            this.rockHits++;
            this.fx.hazard(this.player, this.fx.roll({ min: 0, max: ROCK_MAX }), 0, "rocks");
            if (d === 0) {
                this.world.stun(ROCK_STUN);
                this.fx.message("You've been knocked out by the falling debris!");
            }
        }
    }

    // Phase three: lightning, then Dawn and her spheres.

    private startLightning() {
        this.enter("lightning");
        this.blastAt = -1;
        this.rocks.length = 0;
        this.dawnHere = true;
        this.dawn.tile = DAWN_LIGHTNING_TILE;
        this.moves.push({ npc: this.dawn, to: DAWN_LIGHTNING_TILE });
        this.fx.anim(this.dawn, "seq.gg_dawn_fly_down");
        this.fx.anim(this.dusk, "seq.gg_dusk_fly_transition");
        this.dusk.tile = DUSK_LIGHTNING_TILE;
        this.moves.push({ npc: this.dusk, to: DUSK_LIGHTNING_TILE });
        this.duskLocked = LIGHTNING_SETTLE + LIGHTNING_END;
        this.dawnLocked = LIGHTNING_SETTLE + LIGHTNING_END;
        this.fx.message("Dawn descends: the guardians gather lightning!", "ff981f");
        this.after(LIGHTNING_SETTLE, () => {
            this.fx.anim(this.dawn, "seq.gg_dawn_attack_special");
            this.fx.anim(this.dusk, "seq.gg_dusk_attack_special");
            for (let wave = 1; wave <= LIGHTNING_WAVES; wave++) this.after(wave - 1, () => this.lightningWave(wave));
        });
        this.after(LIGHTNING_SETTLE + LIGHTNING_END, () => {
            this.lightning = [];
            this.enter("spheres");
            this.dawnNext = this.ticks + 2;
            this.duskNext = this.ticks + 4;
            this.sphereNext = this.ticks + 1;
        });
    }

    private lightningWave(wave: number) {
        const taken = new Set(this.lightning.map((l) => tileKey(l.tile)));
        const tiles: Tile[] = [];
        if (!taken.has(tileKey(this.player.tile))) tiles.push(this.player.tile);
        for (let tries = 0; tiles.length < LIGHTNING_PER_WAVE && tries < 100; tries++) {
            const t = tile(ARENA.x0 + this.fx.random.nextInt(ARENA.x1 - ARENA.x0 + 1), ARENA.z0 + this.fx.random.nextInt(ARENA.z1 - ARENA.z0 + 1));
            if (taken.has(tileKey(t)) || tiles.some((o) => sameTile(o, t)) || !this.world.walkable(t)) continue;
            tiles.push(t);
        }
        tiles.forEach((t, i) => {
            const dusk = (wave + i) % 2 === 0;
            this.lightning.push({ tile: t, dusk, wave, strikes: this.ticks + LIGHTNING_WARN });
            this.fx.spot((dusk ? DUSK_LIGHTNING : DAWN_LIGHTNING)[wave - 1], t);
        });
        if (wave === 1) this.fx.sound("synth.l5_gg_dusk_att_special_electric_01");
    }

    private lightningTick() {
        if (this.phase !== "lightning") return;
        let damage = 0;
        for (const l of this.lightning) {
            if (this.ticks < l.strikes) continue;
            if (chebyshev(this.player.tile, l.tile) <= 1) damage += this.fx.roll(LIGHTNING_DAMAGE);
        }
        if (damage > 0) {
            this.lightningDamage += damage;
            this.fx.hazard(this.player, damage, 0, "lightning");
        }
    }

    private throwSpheres() {
        this.sphereNext = this.ticks + SPHERE_EVERY;
        const count = this.fx.random.nextInt(4) === 0 ? 2 : 3;
        this.fx.anim(this.dawn, "seq.gg_dawn_attack_stun");
        const taken = new Set(this.spheres.map((s) => tileKey(s.tile)));
        for (let tries = 0, made = 0; made < count && tries < 100; tries++) {
            const t = tile(ARENA.x0 + 1 + this.fx.random.nextInt(ARENA.x1 - ARENA.x0 - 1), ARENA.z0 + 1 + this.fx.random.nextInt(ARENA.z1 - ARENA.z0 - 1));
            if (taken.has(tileKey(t)) || !this.world.walkable(t) || under(this.dawn.tile, SIZE, t) || under(this.dusk.tile, SIZE, t) || sameTile(t, this.player.tile)) continue;
            taken.add(tileKey(t));
            made++;
            const sphere: Sphere = { tile: t, stage: -1, grows: this.ticks + SPHERE_FLIGHT, loc: null };
            this.spheres.push(sphere);
            this.fx.projectile(this.dawn, t, "spotanim.gargboss_healing_sphere_small", SPHERE_FLIGHT, { start: 200, end: 0, delay: 30, angle: 24 });
        }
    }

    private spheresTick() {
        for (const sphere of [...this.spheres]) {
            if (sphere.stage >= 0 && sameTile(this.player.tile, sphere.tile)) {
                this.absorb(sphere);
                continue;
            }
            if (this.ticks < sphere.grows) continue;
            if (sphere.stage < SPHERE_LOCS.length - 1) {
                sphere.stage++;
                sphere.grows = this.ticks + SPHERE_STAGE;
                if (sphere.loc) this.fx.delLoc(sphere.loc);
                sphere.loc = this.fx.addLoc(SPHERE_LOCS[sphere.stage], sphere.tile);
                continue;
            }
            this.removeSphere(sphere);
            if (!this.dawnHere || this.phase !== "spheres") continue;
            this.fx.projectile(sphere.tile, tile(this.dawn.tile.x + SIZE / 2, this.dawn.tile.z + SIZE / 2), "spotanim.gargboss_healing_sphere_large", SPHERE_FLIGHT, { start: 40, end: 200, delay: 0 });
            this.after(SPHERE_FLIGHT, () => {
                if (this.phase !== "spheres" || !this.dawnHere) return;
                const before = this.dawn.hp;
                this.dawn.heal(SPHERE_HEAL);
                this.healed += this.dawn.hp - before;
                this.npcHeals.push({ npc: this.dawn, amount: this.dawn.hp - before });
                this.fx.spot("spotanim.gargboss_healing_sphere_large_impact", this.dawn.tile);
            });
        }
    }

    /** Walking onto (or clicking) a grown sphere takes it in: no damage since 2021. */
    absorb(sphere: Sphere) {
        if (sphere.stage < 0 || !this.spheres.includes(sphere)) return;
        this.absorbed++;
        this.fx.spot(SPHERE_IMPACTS[sphere.stage], this.player);
        this.removeSphere(sphere);
    }

    private removeSphere(sphere: Sphere) {
        if (sphere.loc) this.fx.delLoc(sphere.loc);
        this.spheres.splice(this.spheres.indexOf(sphere), 1);
    }

    /** Heals the region shows on an npc (a sphere reaching Dawn, the prison feeding Dusk). */
    readonly npcHeals: { npc: SimNpc; amount: number }[] = [];

    private smashDawn() {
        this.enter("essence");
        for (const sphere of [...this.spheres]) this.removeSphere(sphere);
        this.fx.anim(this.dawn, "seq.gg_dawn_death_smash");
        this.fx.message("Dawn crumbles!", "ff981f");
        this.dawnLocked = 1_000;
        this.duskLocked = 1_000;
        this.after(1, () => {
            this.fx.spot("spotanim.gg_dawn_lightning_death", this.dawn.tile);
            this.fx.spot("spotanim.gg_dusk_lightning_dawn_death", this.dusk.tile);
        });
        this.after(DAWN_SMASH, () => {
            this.dawn.hp = 0;
            this.dawnHere = false;
            this.rise();
        });
    }

    /** Dusk takes in Dawn's essence: his last form rises (6x6, stronger) and opens with the prison. */
    private rise() {
        this.enter("enraged");
        this.shielded = true;
        this.duskLocked = ENRAGE_SPAWN;
        this.fx.anim(this.dusk, "seq.gg_dusk_enrage_spawn");
        this.fx.message("Dusk absorbs Dawn's essence!", "ff3045");
        this.enragedAttacks = 0;
        this.nextStyle = null;
        this.after(ENRAGE_SPAWN, () => this.startPrison());
    }

    private enragedTurn(): Attack | null {
        if (this.duskLocked > 0 || this.prison || this.ticks < this.duskNext) return null;
        if (this.ticks >= this.prisonNext) {
            this.startPrison();
            return null;
        }
        const p = this.player.tile;
        if (under(this.dusk.tile, ENRAGED_SIZE, p)) {
            this.trample();
            this.duskNext = this.ticks + ATTACK_SPEED;
            return null;
        }
        const beside = besideBox(this.dusk.tile, ENRAGED_SIZE, p);
        this.nextStyle ??= this.pickStyle(beside);
        const style = this.nextStyle;
        this.enragedStyle = style;
        if (style === "melee" && !beside) return null;
        this.nextStyle = null;
        this.enragedAttacks++;
        this.duskNext = this.ticks + ATTACK_SPEED;
        if (style === "melee") {
            this.fx.anim(this.dusk, "seq.gg_dusk_enrage_attack_slash");
            return { kind: "enraged-melee" };
        }
        this.fx.anim(this.dusk, "seq.gg_dusk_enrage_attack_ranged");
        return { kind: "enraged-ranged" };
    }

    /**
     * Mod Ash: his first attack is twice as likely to be the style you aren't praying (2/3); after that he switches
     * one time in six, one in three while you pray against the style he used last. "Unless the player is at least one
     * tile away from him, in which case his first attack will always be Ranged."
     */
    private pickStyle(beside: boolean): "melee" | "ranged" {
        const opposite = (s: "melee" | "ranged") => (s === "melee" ? "ranged" : "melee");
        if (this.enragedAttacks === 0) {
            if (!beside) return "ranged";
            const prayed = this.player.overhead === "melee" ? "melee" : this.player.overhead === "missiles" ? "ranged" : null;
            if (!prayed) return this.fx.random.bool() ? "melee" : "ranged";
            return this.fx.random.nextInt(3) < 2 ? opposite(prayed) : prayed;
        }
        const last = this.enragedStyle;
        const prayed = (last === "melee" && this.player.overhead === "melee") || (last === "ranged" && this.player.overhead === "missiles");
        return this.fx.random.nextInt(prayed ? SWITCH_PRAYED_ODDS : SWITCH_ODDS) === 0 ? opposite(last) : last;
    }

    /** The style of his next attack, picked once per attack and kept while he walks up to you for a slash. */
    private nextStyle: "melee" | "ranged" | null = null;

    private startPrison() {
        this.fx.anim(this.dusk, "seq.gg_dusk_enrage_attack_special");
        this.duskLocked = PRISON_LENGTH;
        this.prisonNext = this.ticks + PRISON_LENGTH + PRISON_EVERY;
        this.rocks.length = 0;
        this.after(PRISON_DRAG, () => this.drag());
        this.after(PRISON_LENGTH, () => {
            this.shielded = false;
            this.duskNext = this.ticks + 2;
        });
    }

    /** Pulls you to a tile at least 1 in from the arena's edge, clear of Dusk, and builds the cell around it. */
    private drag() {
        let centre = this.player.tile;
        for (let tries = 0; tries < 100; tries++) {
            const t = tile(ARENA.x0 + 1 + this.fx.random.nextInt(ARENA.x1 - ARENA.x0 - 1), ARENA.z0 + 1 + this.fx.random.nextInt(ARENA.z1 - ARENA.z0 - 1));
            if (edgeDistance(this.dusk.tile, ENRAGED_SIZE, t) < 2 || !this.world.walkable(t)) continue;
            centre = t;
            break;
        }
        const ring = prisonRing(centre);
        const gap = this.fx.random.pick(ring);
        const flames = ring.filter((t) => !sameTile(t, gap) && inArena(t) && this.world.walkable(t));
        this.fx.teleport(this.player, centre);
        this.prison = { centre, gap, flames, shut: this.ticks + PRISON_HOLD, over: this.ticks + PRISON_LENGTH - PRISON_DRAG };
        for (const t of flames) this.fx.spot("spotanim.gg_dusk_lightning_enraged", t);
        this.fx.message("Dusk drags you into a prison of flames! Find the gap.", "ff3045");
    }

    private prisonTick() {
        const prison = this.prison;
        if (!prison) return;
        if (this.ticks === prison.shut) {
            for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) this.fx.spot("spotanim.gg_dusk_lightning_8", translate(prison.centre, dx, dz));
            if (chebyshev(this.player.tile, prison.centre) <= 1) {
                const damage = Math.min(this.player.hp, this.fx.roll(PRISON_DAMAGE));
                this.prisonHits++;
                this.fx.hazard(this.player, damage, 0, "prison");
                const before = this.dusk.hp;
                this.dusk.heal(damage);
                this.npcHeals.push({ npc: this.dusk, amount: this.dusk.hp - before });
            }
        }
        if (this.ticks >= prison.over) this.prison = null;
    }

    /** Whether the prison's flames stand on [t] (they block your path while it holds). */
    flameAt(t: Tile): boolean {
        return !!this.prison && this.ticks < this.prison.over && this.prison.flames.some((f) => sameTile(f, t));
    }

    private smashDusk() {
        this.enter("dead");
        this.killedAt = this.ticks;
        this.dusk.hp = 0;
        this.rocks.length = 0;
        this.prison = null;
        this.fx.anim(this.dusk, "seq.gg_dusk_death_smash");
        this.fx.message("Dusk crumbles: the Grotesque Guardians are defeated!", "00ff00");
    }

    /**
     * Takes a player's hit off [which] and returns the damage (the region already rolled it): Dusk shrugs off ranged and magic and
     * can't be hurt while guarded, only a halberd reaches Dawn in melee, Dusk's first form has -1 flat armour, and
     * neither drops below 1 until smashed.
     */
    hit(which: "dusk" | "dawn", rolled: number, style: "melee" | "ranged" | "magic", halberd: boolean): number {
        const npc = which === "dusk" ? this.dusk : this.dawn;
        if (which === "dusk") {
            if (style !== "melee") {
                this.fx.message("Dusk's stone armour absorbs all magic and ranged based attacks.");
                return 0;
            }
            if (!this.duskVulnerable()) return 0;
        } else {
            if (!this.dawnVulnerable()) return 0;
            if (style === "melee" && !halberd) {
                this.fx.message("Dawn is flying too high for you to reach with that weapon.");
                return 0;
            }
        }
        let damage = Math.max(0, rolled);
        if (which === "dusk" && this.phase === "dusk" && damage > 0) damage += 1;
        damage = Math.max(0, Math.min(damage, npc.hp - 1));
        npc.hp -= damage;
        return damage;
    }
}

const ROCK_SHADOWS: Record<number, string> = {
    3: "spotanim.gargboss_debris_shadow_90",
    4: "spotanim.gargboss_debris_shadow_120",
    5: "spotanim.gargboss_debris_shadow_150",
    6: "spotanim.gargboss_debris_shadow_180",
};

const SPHERE_IMPACTS = [
    "spotanim.gargboss_healing_sphere_small_impact",
    "spotanim.gargboss_healing_sphere_med_impact",
    "spotanim.gargboss_healing_sphere_large_impact",
];
