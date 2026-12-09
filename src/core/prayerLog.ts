import type { Protection } from "./actors.js";

/** How a prayer check went: on the right prayer, on it only since this tick, or off it. */
export type CheckResult = "prayed" | "flicked" | "missed";

export interface PrayerCheck {
    readonly protection: Protection;
    readonly result: CheckResult;
}

export interface TickRecord {
    readonly tick: number;
    /** The overhead the player ended the tick on. */
    overhead: Protection | null;
    readonly checks: PrayerCheck[];
}

export interface PrayerTotals {
    checks: number;
    prayed: number;
    flicked: number;
    missed: number;
}

const EMPTY_TOTALS: PrayerTotals = { checks: 0, prayed: 0, flicked: 0, missed: 0 };

/**
 * Every protection-prayer check the fight makes, tick by tick: the strip of recent ticks behind the
 * prayer overlay and the counts for the fight so far. One attack can be checked more than once in a
 * tick (logic and engine both ask); a tick keeps one check per protection.
 */
export class PrayerLog {
    private records: TickRecord[] = [];
    private current: TickRecord | null = null;
    private before: Protection | null = null;
    private sums: PrayerTotals = { ...EMPTY_TOTALS };

    constructor(readonly keep = 20) {}

    /** Starts tick [tick]; [overhead] is what the player was praying when the last tick ended. */
    begin(tick: number, overhead: Protection | null): void {
        this.before = overhead;
        this.current = { tick, overhead, checks: [] };
        this.records = [...this.records, this.current].slice(-this.keep);
    }

    /** Records an attack checked against [protection] while [prayed]; null outside a tick or for a repeat. */
    check(protection: Protection, prayed: boolean): CheckResult | null {
        const record = this.current;
        if (!record || record.checks.some((c) => c.protection === protection)) return null;
        const result: CheckResult = !prayed ? "missed" : this.before === protection ? "prayed" : "flicked";
        record.checks.push({ protection, result });
        this.sums = { ...this.sums, checks: this.sums.checks + 1, [result]: this.sums[result] + 1 };
        return result;
    }

    end(overhead: Protection | null): void {
        if (this.current) this.current.overhead = overhead;
        this.current = null;
    }

    reset(): void {
        this.records = [];
        this.current = null;
        this.before = null;
        this.sums = { ...EMPTY_TOTALS };
    }

    get recent(): readonly TickRecord[] {
        return this.records;
    }

    get totals(): PrayerTotals {
        return this.sums;
    }
}
