import { CombatStyle, Protection, SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx, ProjectileHeights } from "../../core/fx.js";
import { Tile, sameTile, tile, tileKey, translate } from "../../core/tile.js";

/** Infobox (Cerberus): 600 hitpoints, size 5, max hit 23 in every style, an attack every 6 ticks. */
export const HITPOINTS = 600;
export const SIZE = 5;
export const MAX_HIT = 23;
export const ATTACK_SPEED = 6;
/** How far her ranged and magic reach: the whole chamber ("can perform her attacks from a greater distance"). */
export const ATTACK_REACH = 15;
/** "The triple attack is performed as the first attack, then after every ten normal attacks." */
export const TRIPLE_EVERY = 10;
/** Magic, then ranged 2 ticks later, then the bite 2 ticks after that. */
export const TRIPLE_GAP = 2;
/** "The summoned souls attack is performed every seventh attack, but only after Cerberus has under 400 hitpoints." */
export const SOULS_EVERY = 7;
export const SOULS_BELOW = 400;
/** "The lava pools are deployed every fifth attack, but only after Cerberus has under 200 hitpoints." */
export const LAVA_EVERY = 5;
export const LAVA_BELOW = 200;
/** "A 10% chance that Cerberus will not use the summoned souls or lava pools special attacks when she is supposed to." */
export const SPECIAL_SKIP = 0.1;
/** Summoned souls: 30 damage unprayed (22 with an elysian's 70% proc), 30 prayer drained when prayed (15 with a spectral). */
export const SOUL_DAMAGE = 30;
export const SOUL_ELYSIAN = 22;
export const ELYSIAN_CHANCE = 0.7;
export const SOUL_DRAIN = 30;
export const SOUL_DRAIN_SPECTRAL = 15;
/**
 * Read off two 2026 videos (docs/DEVELOPMENT.md): the souls show 7 ticks after the howl, drift into their row a tile
 * a tick, and the westmost attacks 12 ticks after the howl. The drain or damage comes on that tick, the throw is only
 * drawn after it. Her own next attack comes 8 ticks after the howl. A new npc is drawn a tick late, so they rise at 6.
 */
export const SOUL_RISE = 6;
export const SOUL_FIRST = 12;
export const SOUL_GAP = 2;
export const SOUL_FLIGHT = 3;
export const HOWL_SPEED = 8;
/** Ticks a soul waits after its attack before it drifts back into the skull. */
export const SOUL_LINGER = 2;
/** Lava: 10 damage to anyone on a pool's tile as it lands, then 15 every 2 ticks while stood on. */
export const LAVA_LANDING = 10;
export const LAVA_TICK = 15;
export const LAVA_EVERY_TICKS = 2;
/** Dragonfire protection cuts the standing damage (wiki table): an anti-dragon shield or antifire to 12, a super antifire to 11. */
export const LAVA_SHIELDED = 12;
export const LAVA_SUPER = 11;
/** Guessed: "after a few seconds, the lava pools will dissipate" (10 ticks, as other servers have it). */
export const LAVA_TICKS = 10;
export const LAVA_POOLS = 3;
/** Crossing the flames at the chamber's mouth costs 5 hitpoints each way. */
export const FLAME_DAMAGE = 5;
/** Same videos: she sits 6 ticks more once you are in, can be attacked as she starts to stand, and attacks 2 ticks later. */
export const SIT_TICKS = 6;
export const STAND_TICKS = 2;

/**
 * Cerberus' west chamber (region 4883, local tiles): her south-west tile, the summoned souls' row in front of the
 * skull (wiki map pins 1239-1241, 1256), the flames across the chamber's mouth and where you come in.
 */
export const BOSS_TILE = tile(22, 34);
export const SOUL_ROW: readonly Tile[] = [tile(23, 40), tile(24, 40), tile(25, 40)];
/** Where the souls rise from: inside the Soul Devourer skull behind the row; they drift a tile a tick. */
export const SOUL_SKULL_Z = 44;
export const FLAMES: readonly Tile[] = [tile(23, 27), tile(24, 27), tile(25, 27)];
export const PLAYER_START = tile(24, 23);
/** The chamber floor (x 15-33, z 28-40): south of it you have left her chamber. */
export const ARENA = { minX: 15, maxX: 33, minZ: 28, maxZ: 40 } as const;

export const inArena = (t: Tile) => t.x >= ARENA.minX && t.x <= ARENA.maxX && t.z >= ARENA.minZ && t.z <= ARENA.maxZ;

/** Her standard attacks: magic ball ("lowers her head"), spiky ranged ball ("on her hind legs"), the bite. */
export const STYLE_SEQ: Record<CombatStyle, string> = {
    magic: "seq.cerberus_fire_breath",
    ranged: "seq.cerberus_attack_range",
    melee: "seq.cerberus_bite",
};
export const PROTECTION: Record<CombatStyle, Protection> = { melee: "melee", ranged: "missiles", magic: "magic" };

export const SOUL_NPC: Record<CombatStyle, string> = {
    melee: "npc.cerberus_spectre_melee",
    ranged: "npc.cerberus_spectre_ranged",
    magic: "npc.cerberus_spectre_magic",
};
export const SOUL_SEQ: Record<CombatStyle, string> = {
    melee: "seq.spectre_ghost_melee_attack",
    ranged: "seq.spectre_ghost_range_attack",
    magic: "seq.spectre_ghost_mage_attack",
};
/** The melee soul throws itself at you (spectre_melee_proj is its own model); the others borrow Cerberus' balls. */
export const SOUL_SPOT: Record<CombatStyle, string> = {
    melee: "spotanim.spectre_melee_proj",
    ranged: "spotanim.hh_bone_ball_spin",
    magic: "spotanim.hh_hellfire_burst",
};
export const SOUL_WORDS = ["Join us.", "I obey.", "Steal your soul."] as const;

/**
 * Her balls fly like a magic spell projanim (start 172, end 124 cache units, 51 cycles in, 46 + 10 a tile): the
 * server's npc magic shape; Cerberus has no capture, so this is the closest shared one.
 */
export const BALL_DELAY = 51;
export const BALL_LENGTH = -5;
export const BALL_STEP = 10;
export const ballCycles = (distance: number) => BALL_DELAY + BALL_LENGTH + BALL_STEP * Math.max(1, distance);
/**
 * The hit lands floor(end / 30) ticks after the throw, which is the wiki's magic hit delay (1 + (1 + distance) / 3) and
 * what Scim.GG's captures show for npc shots; the ball is drawn arriving on that tick.
 */
export const ballTicks = (distance: number) => Math.max(1, Math.floor(ballCycles(distance) / 30));
export const ballHeights = (start = 172): ProjectileHeights => ({
    start,
    end: 124,
    delay: BALL_DELAY,
    angle: 16,
    progress: 64,
    forward: 2,
});
/** The lava she spits lands 1 + (1 + distance) / 3 ticks later: beside her there's no time to step off. */
export const lavaTicks = (distance: number) => 1 + Math.floor((1 + distance) / 3);

export type Attack =
    | { kind: "standard"; style: CombatStyle; ticks: number; triple: boolean }
    | { kind: "howl" }
    | { kind: "lava"; tiles: Tile[] }
    | { kind: "soul"; soul: Soul };

export class Soul {
    attacked = false;
    leftAt = -1;
    gone = false;

    constructor(
        readonly style: CombatStyle,
        readonly npc: SimNpc,
        readonly row: Tile,
        readonly roseAt: number,
        readonly attackAt: number,
    ) {}
}

export interface Pool {
    readonly tile: Tile;
    landsAt: number;
    endsAt: number;
    landed: boolean;
    /** Next tick standing on it burns. */
    burnAt: number;
}

export interface CerberusWorld {
    /** The prayer drain a soul's prayed attack costs (15 with a spectral spirit shield). */
    soulDrain(): number;
    /** An unprayed soul's damage after an elysian spirit shield's roll. */
    soulDamage(): number;
    /** What standing on lava hurts with your dragonfire protection: 15, 12 or 11. */
    lavaDamage(): number;
    walkable(t: Tile): boolean;
}

/** Chebyshev distance between two boxes' nearest tiles (0 when they overlap). */
export function edgeDistance(a: Tile, aSize: number, b: Tile, bSize = 1): number {
    const gap = (p: number, ps: number, q: number, qs: number) => Math.max(p - (q + qs - 1), q - (p + ps - 1), 0);
    return Math.max(gap(a.x, aSize, b.x, bSize), gap(a.z, aSize, b.z, bSize));
}

/** Whether [t] is beside the box on one side (not diagonally), where her bite reaches. */
export function besideBox(box: Tile, size: number, t: Tile): boolean {
    const insideX = t.x >= box.x && t.x < box.x + size;
    const insideZ = t.z >= box.z && t.z < box.z + size;
    return (insideZ && (t.x === box.x - 1 || t.x === box.x + size)) || (insideX && (t.z === box.z - 1 || t.z === box.z + size));
}

/** What attack number [n] (from 1) is when nothing is skipped: the wiki's pattern table. */
export function scheduled(n: number, hp: number): "triple" | "souls" | "lava" | "auto" {
    if ((n - 1) % TRIPLE_EVERY === 0) return "triple";
    if (n % SOULS_EVERY === 0 && hp < SOULS_BELOW) return "souls";
    if (n % LAVA_EVERY === 0 && hp < LAVA_BELOW) return "lava";
    return "auto";
}

/**
 * Cerberus against one player (Cerberus, Cerberus/Strategies, Summoned Soul): she sits until you step into her
 * chamber, opens with the triple attack and repeats it every ten attacks, howls for the three summoned souls every
 * seventh attack below 400 hitpoints and spits lava every fifth below 200. She never walks in after you. Leaving over
 * the flames makes her sit back down with full hitpoints. Engine-neutral: the region rolls the accuracy of her
 * standard attacks and draws the npcs.
 */
export class CerberusFight {
    readonly boss = new SimNpc("npc.cerberus_attacking", BOSS_TILE, HITPOINTS);
    souls: Soul[] = [];
    readonly pools = new Map<string, Pool>();
    ticks = 0;
    /** Sitting (not attackable), standing up (attackable), or fighting. */
    state: "sitting" | "standing" | "fighting" = "sitting";
    stoodAt = -1;
    /** When she starts to stand, once you are in her chamber (-1 before). */
    wakesAt = -1;
    /** Attacks made so far this fight; the next is number [attacks] + 1. */
    attacks = 0;
    nextAttack = 0;
    flamesUp = false;
    killedAt = -1;
    private readonly later: { at: number; run: () => void }[] = [];
    private lastTile: Tile;
    /** Practice score. */
    soulsPrayed = 0;
    soulsTotal = 0;
    lavaHits = 0;
    resets = 0;
    lastSpecial: "triple" | "souls" | "lava" | null = null;

    constructor(
        readonly fx: Fx,
        readonly player: SimPlayer,
        readonly world: CerberusWorld,
    ) {
        this.lastTile = player.tile;
    }

    get dead() {
        return this.killedAt >= 0;
    }

    get attackable() {
        return this.state !== "sitting" && !this.dead;
    }

    distance(): number {
        return edgeDistance(this.boss.tile, SIZE, this.player.tile);
    }

    centre(): Tile {
        return translate(this.boss.tile, 2, 2);
    }

    /** What her next attack will be, as far as it is fixed (the 10% skip is rolled when it comes). */
    get upcoming() {
        return scheduled(this.attacks + 1, this.boss.hp);
    }

    private after(ticks: number, run: () => void) {
        this.later.push({ at: this.ticks + ticks, run });
    }

    tick(): Attack[] {
        this.ticks++;
        const out: Attack[] = [];
        for (const job of this.later.filter((j) => j.at <= this.ticks)) {
            this.later.splice(this.later.indexOf(job), 1);
            if (!this.dead) job.run();
        }
        this.flames();
        if (this.dead) {
            this.lastTile = this.player.tile;
            return out;
        }
        if (!this.boss.alive) {
            this.die();
            return out;
        }
        const here = this.player.tile;
        if (this.state !== "sitting" && !inArena(here) && here.z < ARENA.minZ) this.reset();
        else if (this.state === "sitting") this.wake(inArena(here));
        this.lava();
        this.soulTurns(out);
        if (this.state === "standing" && this.ticks >= this.stoodAt + STAND_TICKS) {
            this.state = "fighting";
            this.nextAttack = this.ticks;
        }
        if (this.state === "fighting") {
            const attack = this.attack();
            if (attack) out.push(attack);
        }
        this.lastTile = this.player.tile;
        return out;
    }

    private wake(inside: boolean) {
        if (!inside) {
            this.wakesAt = -1;
            return;
        }
        if (!this.flamesUp) {
            this.flamesUp = true;
            this.fx.message("A wall of fire roars up behind you.", "ff981f");
        }
        if (this.wakesAt < 0) this.wakesAt = this.ticks + SIT_TICKS;
        if (this.ticks < this.wakesAt) return;
        this.state = "standing";
        this.stoodAt = this.ticks;
        this.wakesAt = -1;
        this.fx.anim(this.boss, "seq.cerberus_idle_to_stand");
    }

    /** You left her chamber: she sits back down, every hitpoint back, the pattern from the start. */
    reset() {
        this.state = "sitting";
        this.boss.hp = HITPOINTS;
        this.attacks = 0;
        this.later.length = 0;
        this.resets++;
        this.lastSpecial = null;
        for (const soul of this.souls) soul.gone = true;
        this.souls = [];
        this.pools.clear();
        this.fx.anim(this.boss, "seq.cerberus_stand_to_sit");
        this.fx.message("Cerberus settles back down. Her wounds have healed.", "ff981f");
    }

    /** The flames across the mouth hurt each time you pass them, both ways. */
    private flames() {
        if (!this.flamesUp) return;
        const from = this.lastTile;
        const to = this.player.tile;
        if (sameTile(from, to)) return;
        const onFlames = (t: Tile) => FLAMES.some((f) => sameTile(f, t));
        const crossed = (onFlames(to) && !onFlames(from)) || (!onFlames(from) && !onFlames(to) && Math.sign(from.z - 27) !== Math.sign(to.z - 27) && to.x >= 23 && to.x <= 25 && from.x >= 22 && from.x <= 26);
        if (crossed) this.fx.hazard(this.player, FLAME_DAMAGE, 0, "Flames");
    }

    /** Her lava, the wall of flames and the souls still to throw go with her. */
    private die() {
        this.killedAt = this.ticks;
        this.fx.anim(this.boss, "seq.cerberus_death");
        for (const soul of this.souls) if (!soul.attacked) soul.gone = true;
        this.pools.clear();
        this.flamesUp = false;
        this.later.length = 0;
    }

    private attack(): Attack | null {
        if (this.ticks < this.nextAttack) return null;
        const n = this.attacks + 1;
        let kind = scheduled(n, this.boss.hp);
        if ((kind === "souls" || kind === "lava") && this.fx.random.next() < SPECIAL_SKIP) kind = "auto";
        if (kind !== "triple" && this.distance() === 0) return null;
        this.attacks = n;
        this.nextAttack = this.ticks + ATTACK_SPEED;
        switch (kind) {
            case "triple":
                this.lastSpecial = "triple";
                this.after(TRIPLE_GAP, () => this.pending.push(this.standard("ranged", true)));
                this.after(TRIPLE_GAP * 2, () => this.pending.push(this.standard("melee", true)));
                this.nextAttack = this.ticks + TRIPLE_GAP * 2 + ATTACK_SPEED;
                return this.standard("magic", true);
            case "souls":
                this.lastSpecial = "souls";
                this.nextAttack = this.ticks + HOWL_SPEED;
                return this.howl();
            case "lava":
                this.lastSpecial = "lava";
                return this.spit();
            default:
                return this.standard(besideBox(this.boss.tile, SIZE, this.player.tile) ? this.pick(["melee", "ranged", "magic"]) : this.pick(["ranged", "magic"]), false);
        }
    }

    /** Attacks queued by the triple's later hits; [tick] hands them out with the rest. */
    private readonly pending: Attack[] = [];

    private pick<T>(options: readonly T[]): T {
        return options[this.fx.random.nextInt(options.length)];
    }

    private standard(style: CombatStyle, triple: boolean): Attack {
        this.fx.anim(this.boss, STYLE_SEQ[style]);
        if (style === "melee") return { kind: "standard", style, ticks: 0, triple };
        const distance = Math.max(1, this.distance());
        const ticks = ballTicks(distance);
        this.fx.projectile(this.boss, this.player, style === "magic" ? "spotanim.hh_hellfire_burst" : "spotanim.hh_bone_ball_spin", ticks, ballHeights(style === "magic" ? 150 : 200));
        this.after(ticks, () => this.fx.spot(style === "magic" ? "spotanim.hh_hellfire_hit" : "spotanim.hh_bone_ball_burst", this.player, 0));
        return { kind: "standard", style, ticks, triple };
    }

    private howl(): Attack {
        this.fx.anim(this.boss, "seq.cerberus_howl");
        this.fx.say(this.boss, "Aaarrrooooooo");
        const styles: CombatStyle[] = ["melee", "ranged", "magic"];
        for (let i = styles.length - 1; i > 0; i--) {
            const j = this.fx.random.nextInt(i + 1);
            [styles[i], styles[j]] = [styles[j], styles[i]];
        }
        for (const soul of this.souls) soul.gone = true;
        const at = this.ticks;
        this.after(SOUL_RISE, () => {
            this.souls = styles.map((style, i) => new Soul(style, new SimNpc(SOUL_NPC[style], tile(SOUL_ROW[i].x, SOUL_SKULL_Z), 1), SOUL_ROW[i], this.ticks, at + SOUL_FIRST + SOUL_GAP * i));
        });
        return { kind: "howl" };
    }

    private soulTurns(out: Attack[]) {
        out.push(...this.pending.splice(0));
        for (const soul of this.souls) {
            if (soul.gone) continue;
            const t = soul.npc.tile;
            if (!soul.attacked && t.z > soul.row.z && this.ticks > soul.roseAt) soul.npc.tile = translate(t, 0, -1);
            if (!soul.attacked && this.ticks >= soul.attackAt) {
                soul.attacked = true;
                soul.leftAt = this.ticks + SOUL_LINGER;
                this.fx.anim(soul.npc, SOUL_SEQ[soul.style]);
                this.fx.projectile(soul.npc, this.player, SOUL_SPOT[soul.style], SOUL_FLIGHT, { start: 60, end: 64, delay: 25, travel: 60 });
                const prayed = this.player.protects(PROTECTION[soul.style]);
                this.soulsTotal++;
                if (prayed) this.soulsPrayed++;
                if (prayed) this.player.drain("prayer", this.world.soulDrain());
                else this.fx.hazard(this.player, this.world.soulDamage(), 0, "Summoned soul", PROTECTION[soul.style]);
                out.push({ kind: "soul", soul });
            } else if (soul.attacked && this.ticks === soul.leftAt) this.fx.say(soul.npc, this.pick(SOUL_WORDS));
            else if (soul.attacked && this.ticks > soul.leftAt) {
                if (t.z >= SOUL_SKULL_Z) soul.gone = true;
                else soul.npc.tile = translate(t, 0, 1);
            }
        }
        this.souls = this.souls.filter((s) => !s.gone);
    }

    private spit(): Attack {
        this.fx.anim(this.boss, "seq.cerberus_special_attack_spray");
        this.fx.say(this.boss, "Grrrrrrrrrrrrrr");
        const tiles = [this.player.tile];
        for (let attempt = 0; tiles.length < LAVA_POOLS && attempt < 60; attempt++) {
            const t = tile(ARENA.minX + this.fx.random.nextInt(ARENA.maxX - ARENA.minX + 1), ARENA.minZ + this.fx.random.nextInt(ARENA.maxZ - ARENA.minZ + 1));
            if (!this.world.walkable(t) || edgeDistance(this.boss.tile, SIZE, t) === 0 || tiles.some((o) => sameTile(o, t))) continue;
            tiles.push(t);
        }
        for (const t of tiles) {
            const distance = Math.max(1, edgeDistance(this.boss.tile, SIZE, t));
            const ticks = lavaTicks(distance);
            this.fx.projectile(this.boss, t, "spotanim.cerberus_special_attack_flame", ticks, { start: 150, end: 0, delay: 30, travel: ticks * 30 - 30, angle: 32, forward: 2 });
            this.pools.set(tileKey(t), { tile: t, landsAt: this.ticks + ticks, endsAt: this.ticks + ticks + LAVA_TICKS, landed: false, burnAt: this.ticks + ticks + LAVA_EVERY_TICKS });
        }
        return { kind: "lava", tiles };
    }

    private lava() {
        const here = this.player.tile;
        for (const [key, pool] of this.pools) {
            if (this.ticks >= pool.endsAt) {
                this.pools.delete(key);
                continue;
            }
            if (!pool.landed && this.ticks >= pool.landsAt) {
                pool.landed = true;
                this.fx.spot("spotanim.fire_liquid", pool.tile);
                if (sameTile(here, pool.tile)) {
                    this.fx.hazard(this.player, LAVA_LANDING, 0, "Lava");
                    this.lavaHits++;
                }
                continue;
            }
            if (!pool.landed) continue;
            if ((this.ticks - pool.landsAt) % 4 === 0) this.fx.spot("spotanim.fire_liquid", pool.tile);
            if (sameTile(here, pool.tile)) {
                if (this.ticks >= pool.burnAt) {
                    this.fx.hazard(this.player, this.world.lavaDamage(), 0, "Lava");
                    this.lavaHits++;
                    pool.burnAt = this.ticks + LAVA_EVERY_TICKS;
                }
            } else pool.burnAt = Math.max(pool.burnAt, this.ticks + 1);
        }
    }

    /** A hit on Cerberus from the player. */
    bossHit(damage: number): number {
        const dealt = Math.min(this.boss.hp, damage);
        this.boss.hp -= dealt;
        return dealt;
    }

    /** Pools still burning (landed or on their way), for the renderer. */
    get lavaTiles(): Pool[] {
        return [...this.pools.values()];
    }

    /** Ticks until her next attack, for the live card. */
    get nextIn() {
        return Math.max(0, this.nextAttack - this.ticks);
    }
}

