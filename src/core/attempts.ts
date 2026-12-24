import type { Protection } from "./actors.js";

export const TICK_SECONDS = 0.6;

export type Outcome = "kill" | "death" | "restart";

export interface HitTaken {
    readonly tick: number;
    readonly source: string;
    readonly style: string;
    readonly damage: number;
    /** Hitpoints as it landed. */
    readonly hp?: number;
    /** The protection prayer that stops it, when the sim says so itself (its style alone doesn't tell). */
    readonly need?: Protection;
    /** The protection prayer that was up when the hit was rolled; null for none. */
    readonly up?: Protection | null;
}

export interface HitDealt {
    readonly tick: number;
    readonly target: string;
    readonly damage: number;
}

export interface PrayerCheck {
    readonly tick: number;
    readonly prayed: boolean;
}

/** One go at a fight, from the end of the countdown (or the previous kill) to a kill, a death or a restart. */
export interface AttemptLog {
    readonly sim: string;
    readonly startedAt: number;
    /** Ticks since the attempt began; the fight clock starts at the first hit either way. */
    endTick: number;
    firstCombatTick: number | null;
    outcome: Outcome | null;
    readonly taken: HitTaken[];
    readonly dealt: HitDealt[];
    readonly prayers: PrayerCheck[];
    /** The source of the hit that ended it, for a death. */
    killedBy?: string;
    practice: boolean;
    readonly gear: string;
    /** The version of the fight played when it isn't the usual one ("Awakened", "From wave 69"), else "". */
    readonly variant: string;
    /** Set when this attempt took over an earlier one's replay: the tick it went on from (ticks before are that attempt's). */
    takenOverAt?: number;
}

export interface SourceTotal {
    readonly source: string;
    readonly damage: number;
    readonly hits: number;
}

export interface AttemptStats {
    readonly ticks: number;
    readonly damageTaken: number;
    readonly hitsTaken: number;
    readonly bySource: SourceTotal[];
    readonly damageDealt: number;
    readonly dps: number;
    readonly prayerChecks: number;
    readonly prayerMissed: number;
}

export function newAttempt(sim: string, startedAt: number, gear = "", practice = false, variant = ""): AttemptLog {
    return { sim, startedAt, endTick: 0, firstCombatTick: null, outcome: null, taken: [], dealt: [], prayers: [], practice, gear, variant };
}

/**
 * The attempt that goes on from [from] at [tick] (a replay taken over): everything up to that tick carries over,
 * and it never counts as a best, as it didn't play the whole fight.
 */
export function takeOverAttempt(from: AttemptLog, tick: number, startedAt: number): AttemptLog {
    const log = newAttempt(from.sim, startedAt, from.gear, true, from.variant);
    log.takenOverAt = tick;
    log.endTick = tick;
    log.taken.push(...from.taken.filter((hit) => hit.tick <= tick));
    log.dealt.push(...from.dealt.filter((hit) => hit.tick <= tick));
    log.prayers.push(...from.prayers.filter((check) => check.tick <= tick));
    log.firstCombatTick = from.firstCombatTick !== null && from.firstCombatTick <= tick ? from.firstCombatTick : null;
    return log;
}

export function noteCombat(log: AttemptLog, tick: number) {
    if (log.firstCombatTick === null || tick < log.firstCombatTick) log.firstCombatTick = tick;
}

export function fightTicks(log: AttemptLog): number {
    return Math.max(0, log.endTick - (log.firstCombatTick ?? 0));
}

export function hadCombat(log: AttemptLog): boolean {
    return log.firstCombatTick !== null;
}

export function summarize(log: AttemptLog): AttemptStats {
    const totals = new Map<string, { damage: number; hits: number }>();
    let damageTaken = 0;
    for (const hit of log.taken) {
        damageTaken += hit.damage;
        const total = totals.get(hit.source) ?? { damage: 0, hits: 0 };
        total.damage += hit.damage;
        total.hits++;
        totals.set(hit.source, total);
    }
    const bySource = [...totals].map(([source, t]) => ({ source, ...t })).sort((a, b) => b.damage - a.damage || b.hits - a.hits);
    const damageDealt = log.dealt.reduce((sum, hit) => sum + hit.damage, 0);
    const ticks = fightTicks(log);
    return {
        ticks,
        damageTaken,
        hitsTaken: log.taken.length,
        bySource,
        damageDealt,
        dps: ticks > 0 ? damageDealt / (ticks * TICK_SECONDS) : 0,
        prayerChecks: log.prayers.length,
        prayerMissed: log.prayers.filter((p) => !p.prayed).length,
    };
}

/** m:ss.s, the way the game's own kill timers read. */
export function formatTicks(ticks: number): string {
    const tenths = Math.round(ticks * TICK_SECONDS * 10);
    const minutes = Math.floor(tenths / 600);
    const seconds = (tenths % 600) / 10;
    return `${minutes}:${seconds.toFixed(1).padStart(4, "0")}`;
}

export interface Best {
    readonly ticks: number;
    readonly at: number;
    readonly gear: string;
}

export type Bests = Record<string, Best>;

export interface BestResult {
    readonly bests: Bests;
    readonly isNew: boolean;
    readonly previous: Best | null;
}

/** Where [sim]'s best in [variant] is kept: each version of a fight has its own, the usual one under the sim's own key. */
export const bestKey = (sim: string, variant = "") => (variant ? `${sim}|${variant}` : sim);

/** [sim]'s best to show where no version is picked: the usual fight's, else the fastest of its other versions. */
export function anyBest(bests: Bests, sim: string): (Best & { readonly variant: string }) | null {
    if (bests[sim]) return { ...bests[sim], variant: "" };
    const prefix = `${sim}|`;
    const others = Object.entries(bests)
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, best]) => ({ ...best, variant: key.slice(prefix.length) }));
    return others.sort((a, b) => a.ticks - b.ticks)[0] ?? null;
}

/** A finished kill against the personal bests; practice runs and anything but a kill never count. */
export function updateBest(bests: Bests, log: AttemptLog): BestResult {
    const key = bestKey(log.sim, log.variant);
    const previous = bests[key] ?? null;
    const ticks = fightTicks(log);
    if (log.outcome !== "kill" || log.practice || ticks <= 0 || (previous && previous.ticks <= ticks)) {
        return { bests, isNew: false, previous };
    }
    return { bests: { ...bests, [key]: { ticks, at: log.startedAt, gear: log.gear } }, isNew: true, previous };
}

/** What is kept of each go once the page is closed. Entries saved by older versions lack the optional fields. */
export interface AttemptSummary {
    readonly at: number;
    readonly outcome: Outcome;
    readonly ticks: number;
    readonly taken: number;
    readonly dealt: number;
    readonly practice: boolean;
    readonly variant?: string;
    readonly gear?: string;
    readonly hits?: number;
    readonly prayerChecks?: number;
    readonly prayerMissed?: number;
    /** What hurt most, biggest first. */
    readonly sources?: readonly SourceTotal[];
    readonly killedBy?: string;
    /** Hits the right prayer or a step would have stopped, by source, most damage first; missing when it wasn't recorded. */
    readonly avoidable?: readonly SourceTotal[];
}

export const HISTORY_LENGTH = 20;
const SOURCES_KEPT = 3;
const AVOIDABLE_KEPT = 6;

/** A full, normal go that ended in a kill or a death: practice runs, taken-over replays and restarts aren't. */
export const isTry = (entry: AttemptSummary) => !entry.practice && entry.outcome !== "restart";

/** Adds [log] to the front, keeping the last tries of each version of the fight; practice runs and restarts have their own share, so they never push a try out. [avoidable] is the log's mistakes (deathReport.ts). */
export function addToHistory(history: AttemptSummary[], log: AttemptLog, avoidable?: readonly SourceTotal[]): AttemptSummary[] {
    if (!log.outcome) return history;
    const stats = summarize(log);
    const entry: AttemptSummary = {
        at: log.startedAt,
        outcome: log.outcome,
        ticks: stats.ticks,
        taken: stats.damageTaken,
        dealt: stats.damageDealt,
        practice: log.practice,
        variant: log.variant,
        gear: log.gear,
        hits: stats.hitsTaken,
        prayerChecks: stats.prayerChecks,
        prayerMissed: stats.prayerMissed,
        sources: stats.bySource.filter((s) => s.damage > 0).slice(0, SOURCES_KEPT),
        killedBy: log.killedBy,
        avoidable: avoidable && [...avoidable].sort((a, b) => b.damage - a.damage).slice(0, AVOIDABLE_KEPT).map(({ source, damage, hits }) => ({ source, damage, hits })),
    };
    const kept = new Map<string, number>();
    return [entry, ...history].filter((e) => {
        const share = isTry(e) ? `try|${e.variant ?? ""}` : "other";
        const count = (kept.get(share) ?? 0) + 1;
        kept.set(share, count);
        return count <= HISTORY_LENGTH;
    });
}

/** The tick nearest [ms] into a recording whose ticks landed at [tickTimes] (ms, ascending). */
export function tickAt(tickTimes: readonly number[], ms: number): number {
    if (tickTimes.length === 0) return 0;
    let lo = 0;
    let hi = tickTimes.length - 1;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (tickTimes[mid] <= ms) lo = mid;
        else hi = mid - 1;
    }
    return lo;
}
