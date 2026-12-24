import { Player, Random, Settings } from "osrs-sdk";
import type { Region } from "osrs-sdk";
import { Rng, randomSeed } from "../../core/rng";
import { INVINCIBLE_PARAM, SPEED_PARAM, Speed, invincibleOf, seedOf, speedOf, withParam } from "./url";

const NORMAL_TICK_MS = 600;

/** What the page's practice options are now; the banner and sidebar read it, the engine hooks below act on it. */
class PracticeState {
    speed: Speed = 1;
    invincible = false;
    /** The start phase's label when the fight began somewhere other than its usual start, else null. */
    start: string | null = null;
    /** The drill this page runs (src/site/drills), else null. A hit that would kill never ends one. */
    drill: string | null = null;
    /** Times invincibility caught a hit that would have killed the player since the fight was last reset. */
    saves = 0;
    /** What was done to this fight that makes it easier than a real one (a phase skipped, attacks turned off), until the next reset. */
    private eased = new Set<string>();
    private listeners = new Set<() => void>();
    private version = 0;

    /** Whether anything makes this run easier or different from a real kill (personal bests should skip it). */
    get active() {
        return this.speed !== 1 || this.invincible || this.start !== null || this.drill !== null || this.eased.size > 0;
    }

    /** Short labels for each active option, e.g. ["0.5x speed", "Invincible"]. */
    get flags(): string[] {
        const flags: string[] = [];
        if (this.start) flags.push(`Start: ${this.start}`);
        if (this.speed !== 1) flags.push(`${this.speed}x speed`);
        if (this.invincible) flags.push("Invincible");
        flags.push(...this.eased);
        return flags;
    }

    setSpeed(speed: Speed) {
        this.speed = speed;
        Settings.tickMs = NORMAL_TICK_MS / speed;
        replaceParam(SPEED_PARAM, speed === 1 ? null : String(speed));
        this.changed();
    }

    setInvincible(on: boolean) {
        this.invincible = on;
        replaceParam(INVINCIBLE_PARAM, on ? "1" : null);
        this.changed();
    }

    /** Marks the fight under way as practice because of [what], shown in the banner. */
    ease(what: string) {
        if (this.eased.has(what)) return;
        this.eased.add(what);
        this.changed();
    }

    newFight() {
        this.saves = 0;
        this.eased.clear();
    }

    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    snapshot = () => this.version;

    changed() {
        this.version++;
        for (const listener of this.listeners) listener();
    }
}

export const practice = new PracticeState();

function replaceParam(key: string, value: string | null) {
    window.history.replaceState(window.history.state, "", withParam(window.location.href, key, value));
}

let hooked = false;

/**
 * Invincibility at the one place the engine decides a player died: a hit that takes them to 0 puts them
 * back on full hitpoints instead, so the fight carries on and every hit still lands and counts.
 */
function hookPlayerDeath() {
    if (hooked) return;
    hooked = true;
    const detectDeath = Player.prototype.detectDeath;
    Player.prototype.detectDeath = function (this: Player) {
        if ((practice.invincible || practice.drill !== null) && this.dying === -1 && this.currentStats.hitpoint <= 0) {
            this.currentStats.hitpoint = this.stats.hitpoint;
            practice.saves++;
            practice.changed();
        }
        return detectDeath.call(this);
    };
}

/**
 * Applies the address's practice options to the engine before [region] starts: game speed,
 * invincibility, the fight's seed (&seed=N) and a seeded engine Random for that seed, so one seed gives
 * one fight. Each reset reseeds from the region's seed: [rollSeed] first for a new fight, or not to replay it.
 * A link's seed plays once: it leaves the address, so a reload or a changed option is a fresh random fight.
 */
export function installPractice(region: Region, params: URLSearchParams) {
    hookPlayerDeath();
    practice.speed = speedOf(params);
    practice.invincible = invincibleOf(params);
    Settings.tickMs = NORMAL_TICK_MS / practice.speed;
    const seeded = region as Region & { seed?: number };
    const seed = seedOf(params);
    if (seed !== null && "seed" in seeded) seeded.seed = seed;
    if (seed !== null) replaceParam("seed", null);
    const initialise = region.initialiseRegion.bind(region);
    region.initialiseRegion = () => {
        practice.newFight();
        if (typeof seeded.seed === "number") {
            const rng = new Rng(seeded.seed ^ 0x9e3779b9);
            Random.setRandom(() => rng.next());
        }
        const result = initialise();
        practice.changed();
        return result;
    };
}

/** The fight's seed now, for share links (null for regions without one). */
export function seedNow(region: Region): number | null {
    const seed = (region as Region & { seed?: unknown }).seed;
    return typeof seed === "number" ? seed >>> 0 : null;
}

/**
 * Gives a seeded [region] a fresh random seed, so the next reset is a new fight (a different rotation, Jad's
 * attacks in a different order). Copy link still carries the live seed.
 */
export function rollSeed(region: Region) {
    const seeded = region as Region & { seed?: number };
    if (typeof seeded.seed === "number") seeded.seed = randomSeed();
}
