import { SimNpc, SimPlayer } from "../../../core/actors.js";
import { Fx, ProjectileHeights, SimLoc } from "../../../core/fx.js";
import { range } from "../../../core/rng.js";
import { Tile, chebyshev, tile } from "../../../core/tile.js";
import {
    Act,
    CLOUD_PAIRS,
    CLOUD_SITES,
    Form,
    OPENING,
    OPENING_CLOUDS,
    PILLARS,
    Phase,
    RESTART,
    ROTATIONS,
    Rotation,
    SPOTS,
    STAND,
    ZULRAH_SIZE,
} from "./rotations.js";

export const MAX_HP = 500;
/*
 * Timings below are measured in Scim.GG's four Zulrah packet captures
 * (github.com/scimgg/scimgg, docs/encounters/zulrah-facts-spec.md, MIT).
 */

/** Ticks between Zulrah's acts (attack speed 3). */
export const ACT_TICKS = 3;
/** Ranged and magic attacks land 3 ticks after the spit at every distance. */
export const ATTACK_FLIGHT = 3;
/** Cloud orbs land 3 (first) and 4 (second) ticks after the spit, a snakeling orb 4. */
export const CLOUD_FLIGHT = [3, 4] as const;
export const SNAKELING_FLIGHT = 4;
/** The phase's last barrage or snakeling orb: Zulrah dives 4 ticks later, not 3. */
export const LAST_ORB_DIVE = 4;
/** TAIL_LEFT lands 6 ticks after the stare starts, TAIL_RIGHT 5. */
export const WHIP_DELAY = { left: 6, right: 5 } as const;
/** The next stare starts 2 ticks after a tail lands; after the phase's last one Zulrah dives 3 ticks later. */
export const WHIP_RECOVER = 2;
export const WHIP_DAMAGE = range(20, 30);
/** A tail hit on t stuns t..t+6: the player moves again on t+7. */
export const STUN_TICKS = 7;
/** A due attack waits this many ticks for the player to come out from behind a pillar before giving up the phase's attacks (Scim.GG policy, unverified). */
export const SIGHT_GIVE_UP = 8;
/** The first barrage of the fight, from the tick Zulrah starts to rise. */
export const OPENING_TICKS = 11;
/** Zulrah takes attacks from this many ticks after it starts to rise or resurface, until the tick it sinks. */
export const ATTACKABLE_AFTER = 4;
/** SINKFAST on S, moves and plays EMERGEFAST on S+3, first act on S+6. */
export const DIVE_TICKS = 2;
export const UNDER_TICKS = 1;
export const EMERGE_TICKS = 3;
export const CLOUD_TICKS = 30;
export const CLOUD_DAMAGE = range(1, 5);
/** Snakelings left alone die 50-53 ticks after appearing, 51 most often. */
export const SNAKELING_LIFE = 51;
/** Zulrah resurfaces looking at this tile, the foot of the island, whatever its spot. */
export const SURFACE_LOOK: Tile = tile(28, 30);
/*
 * Projectiles in client cycles, launch and landing as captured: attacks fly 40 to 90, the cloud orbs 40 to 90 and
 * 45 to 120, a snakeling orb 40 to 120. The end heights are the simulator's own.
 */
const SPIT_FLIGHT: ProjectileHeights = { end: 100, delay: 40, travel: 50, angle: 16, progress: 64 };
const CLOUD_ORBS: readonly ProjectileHeights[] = [
    { delay: 40, travel: 50, angle: 32, progress: 64 },
    { delay: 45, travel: 75, angle: 32, progress: 64 },
];
const SNAKELING_ORB: ProjectileHeights = { delay: 40, travel: 80, angle: 32, progress: 64 };
/** Hits over 50 become 45-50 (Mod Ash). */
export const DAMAGE_CAP = 50;
export const CAPPED_DAMAGE = range(45, 50);
/** Tanzanite's attacks: 33 of 50 captured were magic. */
export const TANZANITE_MAGIC = 2 / 3;

export type ZulrahState = "waiting" | "spawning" | "active" | "diving" | "under" | "emerging" | "dead";
export type SnakelingKind = "melee" | "magic";

export const ZULRAH_NPCS: Record<Form, string> = {
    serpentine: "npc.snakeboss_boss_ranged",
    magma: "npc.snakeboss_boss_melee",
    tanzanite: "npc.snakeboss_boss_magic",
};

export const SNAKELING_NPCS: Record<SnakelingKind, string> = {
    melee: "npc.snakeboss_minion_melee",
    magic: "npc.snakeboss_minion_magic",
};

export interface Cloud {
    /** Centre of its 3x3. */
    readonly centre: Tile;
    readonly loc: SimLoc;
    readonly gone: number;
}

export interface Snakeling {
    readonly npc: SimNpc;
    readonly kind: SnakelingKind;
    readonly born: number;
}

export interface ZulrahStats {
    attacks: number;
    /** Attacks launched while the matching protection prayer was up. */
    prayed: number;
    /** Attacks a pillar stopped. */
    blocked: number;
    whipsDodged: number;
    whipsTaken: number;
    cloudDamage: number;
    snakelings: number;
}

/** What the engine does for the fight: rolls Zulrah's attacks, hurts and stuns, envenoms. */
export interface ZulrahHooks {
    /** Rolls an attack now (accuracy, damage, the prayer up now) and lands it after [delay] ticks. */
    attack(style: "ranged" | "magic", delay: number): { hit: boolean; damage: number };
    /** Whether Zulrah can see the player to spit at them. */
    canSee(): boolean;
    whip(damage: number, stunTicks: number): void;
    /** Where the player is guided to stand for [phase], if not the strategy guides' tile: clouds keep it clear. */
    stand?(phase: Phase): Tile;
    cloud(damage: number): void;
    envenom(): void;
}

/** Whether the segment from [a] to [b] crosses the square [x, x + 1] x [z, z + 1], shrunk by [inset]. */
export function crossesTile(a: { x: number; z: number }, b: { x: number; z: number }, t: Tile, inset = 0.05): boolean {
    let lo = 0;
    let hi = 1;
    for (const [from, to, min, max] of [
        [a.x, b.x, t.x + inset, t.x + 1 - inset],
        [a.z, b.z, t.z + inset, t.z + 1 - inset],
    ]) {
        const d = to - from;
        if (Math.abs(d) < 1e-9) {
            if (from < min || from > max) return false;
            continue;
        }
        let t0 = (min - from) / d;
        let t1 = (max - from) / d;
        if (t0 > t1) [t0, t1] = [t1, t0];
        lo = Math.max(lo, t0);
        hi = Math.min(hi, t1);
        if (lo > hi) return false;
    }
    return true;
}

/** Whether a 3x3 centred on [centre] covers [t]. */
export const covers = (centre: Tile, t: Tile) => chebyshev(centre, t) <= 1;

/**
 * Zulrah from the first rise to the kill: four rotations of phases, each a spot, a form and a list
 * of acts (attacks, tail whips, cloud barrages, snakeling orbs); dives and resurfaces between
 * phases; clouds, snakelings and venom.
 */
export class ZulrahFight {
    readonly zulrah: SimNpc;
    form: Form = "serpentine";
    tile: Tile = SPOTS.middle;
    state: ZulrahState = "waiting";
    rotation: Rotation;
    /** Rotations started so far, the first counting as 1. */
    rotations = 1;
    /** -1 for the opening (or restart) phase, else the index into the rotation's phases. */
    phaseIndex = -1;
    phase: Phase = OPENING;
    /** Phases surfaced so far, the opening counting as 1. */
    phaseNumber = 1;
    act = 0;
    ticks = 0;
    killedAt = -1;
    readonly clouds: Cloud[] = [];
    readonly snakelings: Snakeling[] = [];
    readonly stats: ZulrahStats = { attacks: 0, prayed: 0, blocked: 0, whipsDodged: 0, whipsTaken: 0, cloudDamage: 0, snakelings: 0 };
    /** The tile Zulrah looks at, or null while it follows the player. */
    looksAt: Tile | null = null;
    private wait = 0;
    private surfacedAt = 0;
    private cooldown = 0;
    private whip: { target: Tile; at: number } | null = null;
    private held: { kind: "cloud" | "snakeling"; at: Tile }[] = [];
    private snakelingSites: Tile[] = [];
    private blockedTicks = 0;

    constructor(
        readonly fx: Fx,
        readonly player: SimPlayer,
        readonly hooks: ZulrahHooks,
        /** Plays this rotation every time (practising one), else each rotation is picked at random. */
        readonly forced?: 1 | 2 | 3 | 4,
    ) {
        this.zulrah = new SimNpc(ZULRAH_NPCS.serpentine, SPOTS.middle, MAX_HP);
        this.rotation = forced ? ROTATIONS[forced - 1] : fx.random.pick(ROTATIONS);
    }

    get dead(): boolean {
        return this.state === "dead";
    }

    /** Whether an attack on it goes through: not while it is still rising, nor once it has started to sink. */
    get targetable(): boolean {
        if (this.state === "diving") return this.wait === DIVE_TICKS;
        return (this.state === "active" || this.state === "emerging" || this.state === "spawning") && this.ticks - this.surfacedAt >= ATTACKABLE_AFTER;
    }

    /** Under the swamp: nothing to see. */
    get hidden(): boolean {
        return this.state === "under" || this.state === "waiting";
    }

    get centre(): { x: number; z: number } {
        return { x: this.tile.x + ZULRAH_SIZE / 2, z: this.tile.z + ZULRAH_SIZE / 2 };
    }

    /** The phase after this one, as far as the fight can tell (the next rotation is still unknown). */
    get nextPhase(): Phase {
        return this.phaseIndex < this.rotation.phases.length - 1 ? this.rotation.phases[this.phaseIndex + 1] : RESTART;
    }

    start(): void {
        if (this.state !== "waiting") return;
        this.state = "spawning";
        this.wait = OPENING_TICKS;
        this.surfacedAt = this.ticks;
        this.looksAt = SURFACE_LOOK;
        this.fx.anim(this.zulrah, "seq.snakeboss_spawn");
    }

    tick(): void {
        this.ticks++;
        this.expire();
        this.breathe();
        this.landWhip();
        switch (this.state) {
            case "spawning":
            case "emerging":
                if (--this.wait > 0) break;
                this.surface();
                this.step();
                break;
            case "active":
                this.step();
                break;
            case "diving":
                if (--this.wait > 0) break;
                this.state = "under";
                this.wait = UNDER_TICKS;
                break;
            case "under":
                if (--this.wait > 0) break;
                this.emerge();
                break;
        }
    }

    /** A player hit on Zulrah: anything over 50 becomes 45-50. Returns what it took. */
    hit(rolled: number): number {
        if (this.dead) return 0;
        const capped = rolled > DAMAGE_CAP ? this.fx.roll(CAPPED_DAMAGE) : Math.max(0, rolled);
        const dealt = Math.min(this.zulrah.hp, capped);
        this.zulrah.hp -= dealt;
        if (this.zulrah.hp <= 0) this.die();
        return dealt;
    }

    private die() {
        this.state = "dead";
        this.killedAt = this.ticks;
        this.whip = null;
        this.held = [];
        for (const s of this.snakelings) s.npc.hp = 0;
        this.snakelings.length = 0;
        for (const c of this.clouds) this.fx.delLoc(c.loc);
        this.clouds.length = 0;
        const s = this.stats;
        this.fx.message(`Zulrah dies after ${(this.ticks * 0.6).toFixed(1)} seconds.`, "00ff00");
        this.fx.message(
            `Prayed ${s.prayed} of ${s.attacks} attacks, dodged ${s.whipsDodged} of ${s.whipsDodged + s.whipsTaken} tail whips, took ${s.cloudDamage} cloud damage.`,
            "ff981f",
        );
    }

    private surface() {
        this.state = "active";
        this.act = 0;
        this.cooldown = 0;
        this.blockedTicks = 0;
        this.snakelingSites = [];
        for (const spawn of this.held.splice(0)) this.land(spawn.kind, spawn.at);
    }

    private step() {
        if (this.cooldown > 0 && --this.cooldown > 0) return;
        if (this.act >= this.phase.acts.length) {
            this.dive();
            return;
        }
        const act = this.phase.acts[this.act];
        if ((act === "ranged" || act === "magic" || act === "mixed") && this.player.alive && !this.hooks.canSee()) {
            this.waitForSight();
            return;
        }
        this.blockedTicks = 0;
        this.act++;
        const last = this.act === this.phase.acts.length;
        this.cooldown = this.perform(act, last);
    }

    /**
     * A due attack waits while a pillar hides the player, retrying every tick, and goes off the first
     * tick it sees them. Hidden long enough, the phase's remaining attacks are dropped.
     */
    private waitForSight() {
        this.looksAt = null;
        this.cooldown = 1;
        if (++this.blockedTicks < SIGHT_GIVE_UP) return;
        this.blockedTicks = 0;
        while (this.act < this.phase.acts.length && ["ranged", "magic", "mixed"].includes(this.phase.acts[this.act])) {
            this.act++;
            this.stats.blocked++;
        }
    }

    /** Does [act] and returns the ticks until the next one (or the dive). */
    private perform(act: Act, last: boolean): number {
        switch (act) {
            case "ranged":
            case "magic":
                this.spit(act);
                return ACT_TICKS;
            case "mixed":
                this.spit(this.fx.random.next() < TANZANITE_MAGIC ? "magic" : "ranged");
                return ACT_TICKS;
            case "melee": {
                const side = this.player.tile.x < this.tile.x + Math.floor(ZULRAH_SIZE / 2) ? "left" : "right";
                const delay = WHIP_DELAY[side];
                this.looksAt = this.player.tile;
                this.whip = { target: this.player.tile, at: this.ticks + delay };
                this.fx.anim(this.zulrah, side === "left" ? "seq.snakeboss_attack_tail_left" : "seq.snakeboss_attack_tail_right");
                return delay + (last ? ACT_TICKS : WHIP_RECOVER);
            }
            case "cloud": {
                this.fx.anim(this.zulrah, "seq.snakeboss_attack_acidx1");
                const sites = this.cloudTargets();
                this.looksAt = sites[0];
                sites.forEach((at, i) => this.throwOrb("cloud", at, "spotanim.snakeboss_double_orb", CLOUD_FLIGHT[i], CLOUD_ORBS[i], last));
                return last ? LAST_ORB_DIVE : ACT_TICKS;
            }
            case "snakeling": {
                this.fx.anim(this.zulrah, "seq.snakeboss_attack_acidx1");
                const site = this.snakelingSite();
                this.looksAt = site;
                this.throwOrb("snakeling", site, "spotanim.snakeboss_egg", SNAKELING_FLIGHT, SNAKELING_ORB, last);
                return last ? LAST_ORB_DIVE : ACT_TICKS;
            }
        }
    }

    /** A cloud site not taken by another snakeling orb this phase. */
    private snakelingSite(): Tile {
        const free = CLOUD_SITES.filter((t) => !this.snakelingSites.includes(t));
        const at = this.fx.random.pick(free.length ? free : CLOUD_SITES);
        this.snakelingSites.push(at);
        return at;
    }

    private spit(style: "ranged" | "magic") {
        if (!this.player.alive) return;
        this.looksAt = null;
        this.fx.anim(this.zulrah, "seq.snakeboss_attack_acidx1");
        const delay = ATTACK_FLIGHT;
        this.fx.projectile(this.zulrah, this.player, style === "ranged" ? "spotanim.snakeboss_orb" : "spotanim.snakeboss_fireball", delay, SPIT_FLIGHT);
        this.stats.attacks++;
        if (this.player.protects(style === "ranged" ? "missiles" : "magic")) this.stats.prayed++;
        const { hit } = this.hooks.attack(style, delay);
        if (hit) this.hooks.envenom();
    }

    /** An orb that becomes a cloud or a snakeling where it lands; one landing on the dive tick waits for Zulrah's next first act. */
    private throwOrb(kind: "cloud" | "snakeling", at: Tile, spot: string, delay: number, flight: ProjectileHeights, last: boolean) {
        this.fx.projectile(this.zulrah, at, spot, delay, flight);
        if (last && delay >= LAST_ORB_DIVE) {
            this.held.push({ kind, at });
            return;
        }
        this.fx.later(delay, () => {
            if (!this.dead) this.land(kind, at);
        });
    }

    private land(kind: "cloud" | "snakeling", at: Tile) {
        if (kind === "cloud") {
            const loc = this.fx.addLoc("loc.snakeboss_poisoncloud", tile(at.x - 1, at.z - 1));
            this.clouds.push({ centre: at, loc, gone: this.ticks + CLOUD_TICKS });
            return;
        }
        const type = this.fx.random.bool() ? "melee" : "magic";
        this.snakelings.push({ npc: new SimNpc(SNAKELING_NPCS[type], at, 1), kind: type, born: this.ticks });
        this.stats.snakelings++;
    }

    /**
     * Two cloud centres for a barrage: the fill's fixed pairs for the opening and each rotation's last
     * phase, else two sites at most two steps apart round the U, preferring ones that keep this phase's
     * and the next one's stand tiles clear.
     */
    private cloudTargets(): readonly Tile[] {
        if (this.phase === OPENING || this.phase === RESTART) {
            const barrage = this.phase.acts.slice(0, this.act).filter((a) => a === "cloud").length - 1;
            return OPENING_CLOUDS[barrage % OPENING_CLOUDS.length];
        }
        const standFor = (phase: Phase) => this.hooks.stand?.(phase) ?? STAND[phase.stand];
        const keep = [standFor(this.phase), standFor(this.nextPhase)];
        const clear = CLOUD_PAIRS.filter((pair) => !pair.some((at) => keep.some((t) => covers(at, t))));
        const [a, b] = this.fx.random.pick(clear.length ? clear : CLOUD_PAIRS);
        return this.fx.random.bool() ? [a, b] : [b, a];
    }

    private dive() {
        this.state = "diving";
        this.wait = DIVE_TICKS;
        this.fx.anim(this.zulrah, "seq.snakeboss_sinkfast");
    }

    private emerge() {
        this.advance();
        this.state = "emerging";
        this.wait = EMERGE_TICKS;
        this.surfacedAt = this.ticks;
        this.looksAt = SURFACE_LOOK;
        this.phaseNumber++;
        this.tile = SPOTS[this.phase.spot];
        this.zulrah.tile = this.tile;
        this.fx.anim(this.zulrah, "seq.snakeboss_emergefast");
    }

    private advance() {
        if (this.phaseIndex < this.rotation.phases.length - 1) {
            this.phaseIndex++;
            this.phase = this.rotation.phases[this.phaseIndex];
        } else {
            this.rotations++;
            this.rotation = this.forced ? ROTATIONS[this.forced - 1] : this.fx.random.pick(ROTATIONS);
            this.phaseIndex = -1;
            this.phase = RESTART;
        }
        this.form = this.phase.form;
    }

    private landWhip() {
        const whip = this.whip;
        if (!whip || this.ticks < whip.at) return;
        this.whip = null;
        this.looksAt = null;
        if (this.dead || !this.player.alive) return;
        const at = this.player.tile;
        const playerCentre = { x: at.x + 0.5, z: at.z + 0.5 };
        if (!covers(whip.target, at) || PILLARS.some((p) => crossesTile(this.centre, playerCentre, p))) {
            this.stats.whipsDodged++;
            return;
        }
        this.stats.whipsTaken++;
        this.hooks.whip(this.fx.roll(WHIP_DAMAGE), STUN_TICKS);
    }

    /** Cloud damage for the player standing in one, once a tick however many overlap. */
    private breathe() {
        if (!this.player.alive || !this.clouds.some((c) => covers(c.centre, this.player.tile))) return;
        const damage = this.fx.roll(CLOUD_DAMAGE);
        this.stats.cloudDamage += Math.min(damage, this.player.hp);
        this.hooks.cloud(damage);
    }

    private expire() {
        for (let i = this.clouds.length - 1; i >= 0; i--) {
            if (this.clouds[i].gone > this.ticks) continue;
            this.fx.delLoc(this.clouds[i].loc);
            this.clouds.splice(i, 1);
        }
        for (let i = this.snakelings.length - 1; i >= 0; i--) {
            const s = this.snakelings[i];
            if (s.npc.alive && this.ticks - s.born < SNAKELING_LIFE) continue;
            s.npc.hp = 0;
            this.snakelings.splice(i, 1);
        }
    }

    /** Chebyshev distance from Zulrah's footprint to [t]. */
    distanceTo(t: Tile): number {
        const dx = Math.max(0, this.tile.x - t.x, t.x - (this.tile.x + ZULRAH_SIZE - 1));
        const dz = Math.max(0, this.tile.z - t.z, t.z - (this.tile.z + ZULRAH_SIZE - 1));
        return Math.max(dx, dz);
    }
}
