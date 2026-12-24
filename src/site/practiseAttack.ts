import { Trainer } from "osrs-sdk";
import type { ReportHit } from "../core/deathReport";
import { fightLog } from "./replay/fightLog";
import type { Attempt } from "./replay/fightLog";
import { countDownThenResume } from "./replay/takeover";

/** The tick practising [hit] starts from, a little before it, as far back as [attempt] was kept. */
function startOf(attempt: Attempt, hit: ReportHit): number {
    return Math.max(attempt.history?.firstTick ?? 0, hit.tick - hit.lead);
}

/** Why [hit] can't be practised right now, or null when it can. */
export function whyNoPractise(attempt: Attempt, hit: ReportHit): string | null {
    return fightLog.whyNoTakeOver(attempt, startOf(attempt, hit));
}

/** Winds the fight back to shortly before [hit], with full hitpoints and prayer, and plays on from there. */
export function practiseAttack(attempt: Attempt, hit: ReportHit): boolean {
    if (!fightLog.takeOver(attempt, startOf(attempt, hit))) return false;
    const { stats, currentStats } = Trainer.player;
    currentStats.hitpoint = Math.max(currentStats.hitpoint, stats.hitpoint);
    currentStats.prayer = Math.max(currentStats.prayer ?? 0, stats.prayer ?? 0);
    countDownThenResume(`${hit.source}: ${hit.act}`, () => fightLog.resume());
    return true;
}
