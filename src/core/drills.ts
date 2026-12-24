import type { CombatStyle, Protection, SimNpc } from "./actors.js";

/** One repeat of a drill's mechanic. */
export interface Round {
    readonly ok: boolean;
    /** What happened, in a few words: "Magic blocked", "Hit for 23". */
    readonly note: string;
    /** An extra count some drills keep (hits on the boss during the acid walk). */
    readonly points?: number;
}

/** What happened in the fight during one tick, for a drill to judge. */
export interface DrillTick {
    /** Protection prayers the fight's attacks checked. */
    readonly checks: readonly { protection: Protection; prayed: boolean }[];
    /** Damage that landed on the player, by the names the post-fight stats use. */
    readonly hits: readonly { source: string; damage: number }[];
}

/**
 * Keeps a real fight inside one mechanic. [tick] runs after each game tick, sets up the fight so the mechanic
 * comes round again, and returns the rounds that finished. The attacks, timings and damage stay the fight's own.
 */
export interface DrillRun {
    tick(seen: DrillTick): Round[];
}

/** The rounds of one go at a drill. */
export class DrillTally {
    readonly rounds: Round[] = [];

    constructor(readonly total: number) {}

    /** Adds a round; one past the end (two attacks on the last tick) is dropped. */
    add(round: Round) {
        if (!this.done) this.rounds.push(round);
    }

    get done(): boolean {
        return this.rounds.length >= this.total;
    }

    get ok(): number {
        return this.rounds.filter((round) => round.ok).length;
    }

    get points(): number {
        return this.rounds.reduce((sum, round) => sum + (round.points ?? 0), 0);
    }

    /** Clean rounds in a row up to now. */
    get streak(): number {
        let n = 0;
        while (n < this.rounds.length && this.rounds[this.rounds.length - 1 - n].ok) n++;
        return n;
    }
}

export interface DrillScore {
    readonly ok: number;
    readonly total: number;
    readonly points: number;
    readonly at: number;
}

/** Saved best scores by "<boss>/<drill>". */
export type DrillBests = Record<string, DrillScore>;

/** More clean rounds win, then more points; a drill whose length changed starts over. */
export function beats(score: DrillScore, best: DrillScore | undefined): boolean {
    if (!best || best.total !== score.total) return true;
    return score.ok > best.ok || (score.ok === best.ok && score.points > best.points);
}

const PRAYER_NAMES: Record<Protection, string> = { melee: "Melee", missiles: "Ranged", magic: "Magic" };

/** An attack that checked your prayer, as a round. */
export const prayerRound = ({ protection, prayed }: { protection: Protection; prayed: boolean }): Round => ({
    ok: prayed,
    note: `${PRAYER_NAMES[protection]} ${prayed ? "blocked" : "got through"}`,
});

/** Every attack that checks a prayer is a round; [hold] runs each tick to keep the fight where it is. */
export class PrayerDrill implements DrillRun {
    constructor(private readonly hold: () => void) {}

    tick(seen: DrillTick): Round[] {
        this.hold();
        return seen.checks.map(prayerRound);
    }
}

export const refill = (npc: SimNpc) => npc.heal(npc.maxHp);

/** "missed magic and melee", for a round of several attacks. */
export function missedStyles(missed: readonly (CombatStyle | Protection)[]): string {
    const names = missed.map((style) => (style === "missiles" ? "ranged" : style));
    return `Missed ${names.join(" and ")}`;
}
