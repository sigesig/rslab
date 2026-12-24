import { HISTORY_LENGTH, TICK_SECONDS, isTry } from "./attempts.js";
import type { AttemptSummary, SourceTotal } from "./attempts.js";

/** Fewest tries that can be split into two halves worth comparing. */
export const COMPARE_FROM = 6;

const TICKS_PER_MINUTE = 60 / TICK_SECONDS;

/** The last tries of one version of a fight, oldest first. */
export function triesOf(history: readonly AttemptSummary[], variant = ""): AttemptSummary[] {
    return history
        .filter((entry) => isTry(entry) && (entry.variant ?? "") === variant)
        .sort((a, b) => a.at - b.at)
        .slice(-HISTORY_LENGTH);
}

/** The versions of a fight with tries, the one played last first. */
export function variantsOf(history: readonly AttemptSummary[]): string[] {
    const newestFirst = history.filter(isTry).sort((a, b) => b.at - a.at);
    return [...new Set(newestFirst.map((entry) => entry.variant ?? ""))];
}

/** Share of the attacks that asked for a protection prayer taken without it (0..1); null when none did or it wasn't recorded. */
export function missedShare(...tries: AttemptSummary[]): number | null {
    const checks = tries.reduce((sum, t) => sum + (t.prayerChecks ?? 0), 0);
    return checks > 0 ? tries.reduce((sum, t) => sum + (t.prayerMissed ?? 0), 0) / checks : null;
}

/** Damage taken per minute, so a short try and a long one compare; null for tries without a length. */
export function damagePerMinute(...tries: AttemptSummary[]): number | null {
    const ticks = tries.reduce((sum, t) => sum + t.ticks, 0);
    return ticks > 0 ? (tries.reduce((sum, t) => sum + t.taken, 0) / ticks) * TICKS_PER_MINUTE : null;
}

export interface Stretch {
    readonly tries: number;
    readonly kills: number;
    /** Middle kill time in ticks, so one odd kill doesn't move it; null without kills. */
    readonly killTicks: number | null;
    readonly missed: number | null;
    readonly damage: number | null;
}

export function stretch(tries: AttemptSummary[]): Stretch {
    const times = tries.filter((t) => t.outcome === "kill").map((t) => t.ticks).sort((a, b) => a - b);
    const middle = times.length >> 1;
    return {
        tries: tries.length,
        kills: times.length,
        killTicks: times.length === 0 ? null : times.length % 2 ? times[middle] : (times[middle - 1] + times[middle]) / 2,
        missed: missedShare(...tries),
        damage: damagePerMinute(...tries),
    };
}

/** The latest half of [tries] (oldest first) against the same number before it; null while there are too few. */
export function compareHalves(tries: AttemptSummary[]): { before: Stretch; latest: Stretch } | null {
    if (tries.length < COMPARE_FROM) return null;
    const half = tries.length >> 1;
    return { before: stretch(tries.slice(-2 * half, -half)), latest: stretch(tries.slice(-half)) };
}

/** What ended [tries], the most deaths first. */
export function killers(tries: readonly AttemptSummary[]): { source: string; deaths: number }[] {
    const counts = new Map<string, number>();
    for (const { killedBy } of tries) if (killedBy) counts.set(killedBy, (counts.get(killedBy) ?? 0) + 1);
    return [...counts].map(([source, deaths]) => ({ source, deaths })).sort((a, b) => b.deaths - a.deaths);
}

/** The avoidable hits of all [tries] together by source, most damage first; null when no try recorded them. */
export function avoidableHits(tries: readonly AttemptSummary[]): SourceTotal[] | null {
    if (tries.every((t) => t.avoidable === undefined)) return null;
    const totals = new Map<string, { hits: number; damage: number }>();
    for (const { source, hits, damage } of tries.flatMap((t) => t.avoidable ?? [])) {
        const total = totals.get(source) ?? { hits: 0, damage: 0 };
        totals.set(source, { hits: total.hits + hits, damage: total.damage + damage });
    }
    return [...totals].map(([source, total]) => ({ source, ...total })).sort((a, b) => b.damage - a.damage);
}
