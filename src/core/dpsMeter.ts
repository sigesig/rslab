/**
 * The numbers behind the player's attacks in a fight, read from the engine as each attack is rolled: the
 * attack and defence rolls, hit chance and max hit the sim really used, what that is worth per second, and
 * what the player actually dealt. Pure: src/site/overlays/combatFeed.ts feeds it, DpsPanel draws it.
 */

export const TICK_S = 0.6;

/** One hit as the engine rolled it. A scythe swing or a claw spec is several on one tick. */
export interface HitRoll {
    tick: number;
    weapon: string;
    /** "Slash", "Rapid", "Fire Surge", ... */
    style: string;
    target: string;
    attackRoll: number;
    defenceRoll: number;
    /** Chance this hit lands, 0..1. */
    accuracy: number;
    maxHit: number;
    /** Lowest damage a landed hit does (the fang's 15%), usually 0. */
    minHit?: number;
    damage: number;
    landed: boolean;
    speedTicks: number;
    special: boolean;
}

export interface AttackCalc {
    weapon: string;
    style: string;
    target: string;
    special: boolean;
    hits: readonly HitRoll[];
    /** Expected damage of the whole attack (all its hits). */
    perAttack: number;
    speedTicks: number;
    /** Expected damage per second if every attack were like this one. */
    dps: number;
}

export interface MeterTotals {
    attacks: number;
    hits: number;
    landed: number;
    damage: number;
    specials: number;
    maxDealt: number;
}

/** Expected damage of one hit rolled uniformly between its min and max when it lands. */
export function expectedHit(hit: Pick<HitRoll, "accuracy" | "maxHit" | "minHit">): number {
    if (hit.maxHit <= 0) return 0;
    const min = Math.min(hit.minHit ?? 0, hit.maxHit);
    return hit.accuracy * ((min + hit.maxHit) / 2);
}

export function attackCalc(hits: readonly HitRoll[]): AttackCalc | null {
    const first = hits[0];
    if (!first) return null;
    const perAttack = hits.reduce((sum, hit) => sum + expectedHit(hit), 0);
    return {
        weapon: first.weapon,
        style: first.style,
        target: first.target,
        special: first.special,
        hits,
        perAttack,
        speedTicks: first.speedTicks,
        dps: first.speedTicks > 0 ? perAttack / (first.speedTicks * TICK_S) : 0,
    };
}

/** Damage per second over [ticks] game ticks. */
export function rate(damage: number, ticks: number): number {
    return ticks > 0 ? damage / (ticks * TICK_S) : 0;
}

export class DpsMeter {
    private pending: HitRoll[] = [];
    private last: AttackCalc | null = null;
    private lastSpecial: AttackCalc | null = null;
    private sums: MeterTotals = { attacks: 0, hits: 0, landed: 0, damage: 0, specials: 0, maxDealt: 0 };

    reset() {
        this.pending = [];
        this.last = null;
        this.lastSpecial = null;
        this.sums = { attacks: 0, hits: 0, landed: 0, damage: 0, specials: 0, maxDealt: 0 };
    }

    record(hit: HitRoll) {
        const head = this.pending[0];
        if (head && (head.tick !== hit.tick || head.weapon !== hit.weapon || head.special !== hit.special)) this.flush();
        this.pending.push(hit);
        this.sums.hits++;
        if (hit.landed) this.sums.landed++;
        this.sums.damage += Math.max(0, hit.damage);
        this.sums.maxDealt = Math.max(this.sums.maxDealt, hit.damage);
    }

    /** Closes the attack being rolled; call at the end of each tick. */
    flush() {
        const calc = attackCalc(this.pending);
        this.pending = [];
        if (!calc) return;
        this.sums.attacks++;
        if (calc.special) {
            this.sums.specials++;
            this.lastSpecial = calc;
        } else {
            this.last = calc;
        }
    }

    /** The last ordinary attack (specials don't set the pace of a fight). */
    get latest(): AttackCalc | null {
        return this.last;
    }

    get latestSpecial(): AttackCalc | null {
        return this.lastSpecial;
    }

    get totals(): MeterTotals {
        return { ...this.sums };
    }
}
