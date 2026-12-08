import { SimNpc } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { Tile } from "../../core/tile.js";
import { CoxScaling } from "../scaling.js";

export const DEATHLY_BASE_HP = 120;
/** How far away a guardian keeps track of a raider; past it the raider drops off its map and it calms down. */
export const RENDER_RANGE = 15;
const SMALL_PARTY = 3;
const SMALL_GROUP = 2;
const LARGE_GROUP = 3;
const CROSS_PERCENT_MIN = 80;
const CROSS_PERCENT_MAX = 100;
/** Guess (no published number): protection prayers halve the guardians' accuracy as well as their damage. */
export const PRAYED_MISS_ODDS = 2;

export type Keystone = "ledge" | "carried" | "used";

/** Two deathly rangers and two mages for a solo or small party (wiki), three of each for bigger ones. */
export function deathlyCount(partySize: number): number {
    return Math.max(1, partySize) <= SMALL_PARTY ? SMALL_GROUP : LARGE_GROUP;
}

/** Agility needed to cross: 80-100% of the team's average agility level, rolled per crossing (Mod Ash). */
export function crossRequirement(fx: Fx, averageAgility: number): number {
    const percent = CROSS_PERCENT_MIN + fx.random.nextInt(CROSS_PERCENT_MAX - CROSS_PERCENT_MIN + 1);
    return Math.floor((averageAgility * percent) / 100);
}

/**
 * Damage dealt while a raider balances on the rope waits until they step off it: every shot
 * fired at them on the rope lands the tick after they reach the far end.
 */
export function landingDelay(flight: number, ticksOnRope: number): number {
    return ticksOnRope > 0 ? Math.max(flight, ticksOnRope + 1) : flight;
}

/**
 * The tightrope room: deathly rangers and mages on two ledges either side of a rope over a pit, the
 * keystone crystal past the rope's far end, and the shimmering barrier at the way out. The guardians
 * leave raiders alone until one starts across the rope or hits one of them; they then shoot while
 * they can see their target and forget them once out of range. Dispelling the barrier with the
 * keystone kills every guardian still standing. Port of TightropeRoom in content/raids/cox, rules
 * per the wiki.
 */
export class TightropeFight {
    readonly rangers: SimNpc[];
    readonly mages: SimNpc[];
    private readonly awake = new Set<SimNpc>();
    keystone: Keystone = "ledge";
    opened = false;

    constructor(
        private readonly fx: Fx,
        scaling: CoxScaling,
        spots: { rangers: readonly Tile[]; mages: readonly Tile[] },
    ) {
        const count = deathlyCount(scaling.partySize);
        const hp = scaling.hitpoints(DEATHLY_BASE_HP);
        this.rangers = spots.rangers.slice(0, count).map((t) => new SimNpc("npc.raids_tightrope_ranger", t, hp));
        this.mages = spots.mages.slice(0, count).map((t) => new SimNpc("npc.raids_tightrope_mage", t, hp));
    }

    get guardians(): SimNpc[] {
        return [...this.rangers, ...this.mages];
    }

    get cleared(): boolean {
        return this.opened;
    }

    isAwake(npc: SimNpc): boolean {
        return npc.alive && !this.opened && this.awake.has(npc);
    }

    /** Someone started across the rope: every guardian not already fighting turns on them. */
    alarm() {
        for (const npc of this.guardians) if (npc.alive) this.awake.add(npc);
    }

    /** [npc] was hit; it fights back. */
    provoke(npc: SimNpc) {
        if (npc.alive && !this.opened) this.awake.add(npc);
    }

    /** The raider is [distance] tiles away; past render range [npc] loses interest. */
    track(npc: SimNpc, distance: number) {
        if (distance > RENDER_RANGE) this.awake.delete(npc);
    }

    /** Whether a shot at a raider praying against it misses outright before its damage is halved. */
    prayedMiss(prayed: boolean): boolean {
        return prayed && this.fx.random.nextInt(PRAYED_MISS_ODDS) === 0;
    }

    takeKeystone(): boolean {
        if (this.keystone !== "ledge") return false;
        this.keystone = "carried";
        this.fx.message("You take the keystone crystal.");
        return true;
    }

    /** Uses the carried keystone on the barrier: it shatters and takes every guardian with it. */
    dispel(): boolean {
        if (this.opened) return false;
        if (this.keystone !== "carried") {
            this.fx.message("The barrier is sealed. Perhaps the keystone crystal on the far side opens it.");
            return false;
        }
        this.keystone = "used";
        this.opened = true;
        this.awake.clear();
        for (const npc of this.guardians) npc.hp = 0;
        this.fx.message("The barrier shatters, and the deathly guardians fall with it.");
        return true;
    }
}
