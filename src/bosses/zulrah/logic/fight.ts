import { SimNpc, SimPlayer } from "../../../core/actors.js";
import { Fx, SimLoc } from "../../../core/fx.js";
import { range } from "../../../core/rng.js";
import { Tile, chebyshev, tile } from "../../../core/tile.js";
import {
    Act,
    CLOUD_SPOTS,
    Form,
    OPENING,
    OPENING_CLOUDS,
    PILLARS,
    Phase,
    RESTART,
    ROTATIONS,
    Rotation,
    SNAKELING_SPOTS,
    SPOTS,
    STAND,
    ZULRAH_SIZE,
} from "./rotations.js";

export const MAX_HP = 500;
/** Ticks between Zulrah's acts (attack speed 3). */
export const ACT_TICKS = 3;
/** A tail whip lasts its animation (snakeboss_attack_tail_left, 7 ticks)... */
export const WHIP_TICKS = 7;
/** ...and lands this long after Zulrah starts staring at the tile. */
export const WHIP_DELAY = 5;
export const WHIP_DAMAGE = range(20, 30);
export const STUN_TICKS = 5;
/** snakeboss_spawn (3.5 ticks), snakeboss_sinkfast and snakeboss_emergefast (2 each). */
export const SPAWN_TICKS = 4;
export const DIVE_TICKS = 2;
export const UNDER_TICKS = 2;
export const EMERGE_TICKS = 2;
export const CLOUD_TICKS = 30;
export const CLOUD_DAMAGE = range(1, 5);
/** Snakelings die off after 40 seconds. */
export const SNAKELING_LIFE = 67;
/** Hits over 50 become 45-50 (Mod Ash). */
export const DAMAGE_CAP = 50;
export const CAPPED_DAMAGE = range(45, 50);
/** Tanzanite attacks are mostly magic; the wiki gives no ratio. */
export const TANZANITE_MAGIC = 0.75;
/** From the second rotation on, a phase may come in another form, or green may mix its styles. */
export const OFF_PHASE_CHANCE = 0.1;
export const MIXED_GREEN_CHANCE = 0.1;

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

/** OSRS magic projectile flight: 1 + (1 + distance) / 3 ticks. */
export const flightTicks = (distance: number) => 1 + Math.floor((1 + distance) / 3);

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
    private wait = 0;
    private cooldown = 0;
    private whip: { target: Tile; at: number } | null = null;
    private held: { kind: "cloud" | "snakeling"; at: Tile }[] = [];
    private cloudCursor = 0;
    private snakelingCursor = 0;
    private tail = 0;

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

    /** Surfaced and alive: the player can attack it. */
    get targetable(): boolean {
        return this.state === "active" || this.state === "emerging" || this.state === "spawning";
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
        this.wait = SPAWN_TICKS;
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
        for (const spawn of this.held.splice(0)) this.land(spawn.kind, spawn.at);
    }

    private step() {
        if (this.cooldown > 0 && --this.cooldown > 0) return;
        if (this.act >= this.phase.acts.length) {
            this.dive();
            return;
        }
        const act = this.phase.acts[this.act++];
        const last = this.act === this.phase.acts.length;
        this.cooldown = act === "melee" ? WHIP_TICKS : ACT_TICKS;
        this.perform(act, last);
    }

    private perform(act: Act, last: boolean) {
        switch (act) {
            case "ranged":
            case "magic":
                this.spit(act);
                break;
            case "mixed":
                this.spit(this.fx.random.next() < TANZANITE_MAGIC ? "magic" : "ranged");
                break;
            case "random":
                this.spit(this.fx.random.bool() ? "magic" : "ranged");
                break;
            case "melee":
                this.whip = { target: this.player.tile, at: this.ticks + WHIP_DELAY };
                this.fx.anim(this.zulrah, this.tail++ % 2 === 0 ? "seq.snakeboss_attack_tail_left" : "seq.snakeboss_attack_tail_right");
                break;
            case "cloud":
                this.fx.anim(this.zulrah, "seq.snakeboss_attack_acidx1");
                for (const at of this.cloudTargets()) this.throwOrb("cloud", at, "spotanim.snakeboss_double_orb", last);
                break;
            case "snakeling":
                this.fx.anim(this.zulrah, "seq.snakeboss_attack_acidx1");
                this.throwOrb("snakeling", SNAKELING_SPOTS[this.snakelingCursor++ % SNAKELING_SPOTS.length], "spotanim.snakeboss_egg", last);
                break;
        }
    }

    private spit(style: "ranged" | "magic") {
        if (!this.player.alive) return;
        this.fx.anim(this.zulrah, "seq.snakeboss_attack_acidx1");
        if (!this.hooks.canSee()) {
            this.stats.blocked++;
            return;
        }
        const delay = flightTicks(this.distanceTo(this.player.tile));
        this.fx.projectile(this.zulrah, this.player, style === "ranged" ? "spotanim.snakeboss_orb" : "spotanim.snakeboss_fireball", delay);
        this.stats.attacks++;
        if (this.player.protects(style === "ranged" ? "missiles" : "magic")) this.stats.prayed++;
        const { hit } = this.hooks.attack(style, delay);
        if (hit) this.hooks.envenom();
    }

    /** An orb that becomes a cloud or a snakeling where it lands; one thrown as Zulrah dives waits for it to surface. */
    private throwOrb(kind: "cloud" | "snakeling", at: Tile, spot: string, last: boolean) {
        const delay = flightTicks(this.distanceTo(at));
        this.fx.projectile(this.zulrah, at, spot, delay);
        if (last) {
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

    /** Two cloud centres for a barrage: the opening's fixed pairs, else the next spots of the sweep that leave this phase's and the next one's stand tiles clear. */
    private cloudTargets(): Tile[] {
        if (this.phase === OPENING || this.phase === RESTART) {
            const barrage = this.phase.acts.slice(0, this.act).filter((a) => a === "cloud").length - 1;
            return [...OPENING_CLOUDS[barrage % OPENING_CLOUDS.length]];
        }
        const standFor = (phase: Phase) => this.hooks.stand?.(phase) ?? STAND[phase.stand];
        const keep = [standFor(this.phase), standFor(this.nextPhase)];
        const picked: Tile[] = [];
        for (let tries = 0; picked.length < 2 && tries < CLOUD_SPOTS.length * 2; tries++) {
            const at = CLOUD_SPOTS[this.cloudCursor++ % CLOUD_SPOTS.length];
            if (keep.some((t) => covers(at, t))) continue;
            picked.push(at);
        }
        return picked;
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
        this.phaseNumber++;
        this.tile = SPOTS[this.phase.spot];
        this.zulrah.tile = this.tile;
        this.fx.anim(this.zulrah, "seq.snakeboss_emergefast");
    }

    private advance() {
        if (this.phaseIndex < this.rotation.phases.length - 1) {
            this.phaseIndex++;
            this.phase = this.offPhase(this.rotation.phases[this.phaseIndex]);
        } else {
            this.rotations++;
            this.rotation = this.forced ? ROTATIONS[this.forced - 1] : this.fx.random.pick(ROTATIONS);
            this.phaseIndex = -1;
            this.phase = RESTART;
        }
        this.form = this.phase.form;
    }

    /** From the second rotation on, a phase can surface in another form, or green can mix magic in unpredictably. */
    private offPhase(planned: Phase): Phase {
        if (this.rotations < 2 || planned.jad) return planned;
        if (this.fx.random.next() < OFF_PHASE_CHANCE) {
            const form = this.fx.random.pick((["serpentine", "magma", "tanzanite"] as const).filter((f) => f !== planned.form));
            const acts: Act[] = form === "magma" ? ["melee", "melee"] : Array<Act>(5).fill(form === "serpentine" ? "ranged" : "mixed");
            return { ...planned, form, acts };
        }
        if (planned.form === "serpentine" && this.fx.random.next() < MIXED_GREEN_CHANCE) {
            return { ...planned, acts: planned.acts.map((a) => (a === "ranged" ? "random" : a)) };
        }
        return planned;
    }

    private landWhip() {
        const whip = this.whip;
        if (!whip || this.ticks < whip.at) return;
        this.whip = null;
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
