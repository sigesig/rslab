import React from "react";
import { formatTicks, summarize, TICK_SECONDS } from "../../core/attempts";
import type { Attempt } from "./fightLog";

const SOURCES_SHOWN = 5;

const signed = (ticks: number) => `${ticks < 0 ? "-" : "+"}${(Math.abs(ticks) * TICK_SECONDS).toFixed(1)}s`;

/** The numbers after an attempt: time against the best, damage both ways, prayer, and what hurt most. */
export function AttemptCard({ attempt }: { attempt: Attempt }) {
    const { log, best } = attempt;
    const stats = summarize(log);
    const previous = best?.previous ?? null;
    const sources = stats.bySource.filter((s) => s.damage > 0).slice(0, SOURCES_SHOWN);
    const widest = Math.max(1, ...sources.map((s) => s.damage));
    return (
        <div className="attempt-card">
            <div className="attempt-time">
                <span className="attempt-label">{log.outcome === "kill" ? "Kill time" : "Lasted"}</span>
                <span className="attempt-value">{formatTicks(stats.ticks)}</span>
                {best?.isNew ? <span className="attempt-pb">New personal best!</span> : null}
                {log.outcome === "kill" && !best?.isNew && previous ? (
                    <span className="attempt-dim">
                        Best {formatTicks(previous.ticks)} ({signed(stats.ticks - previous.ticks)})
                    </span>
                ) : null}
                {log.takenOverAt !== undefined ? (
                    <span className="attempt-dim">Taken over from a replay at {formatTicks(log.takenOverAt)}: not saved as a best</span>
                ) : log.practice ? (
                    <span className="attempt-dim">Practice run: not saved as a best</span>
                ) : null}
            </div>
            <div className="attempt-grid">
                <Stat label="Damage dealt" value={stats.damageDealt.toLocaleString()} />
                <Stat label="DPS" value={stats.dps.toFixed(2)} />
                <Stat label="Damage taken" value={stats.damageTaken.toLocaleString()} />
                <Stat label="Hits taken" value={String(stats.hitsTaken)} />
                {stats.prayerChecks > 0 ? (
                    <Stat
                        label="Missed prayers"
                        value={`${stats.prayerMissed} / ${stats.prayerChecks}`}
                        tone={stats.prayerMissed === 0 ? "good" : "bad"}
                    />
                ) : null}
            </div>
            {sources.length > 0 ? (
                <div className="attempt-sources">
                    <span className="attempt-label">Damage taken by source</span>
                    {sources.map((s) => (
                        <div key={s.source} className="attempt-source">
                            <span className="attempt-source-name">{s.source}</span>
                            <span className="attempt-bar">
                                <span style={{ width: `${(s.damage / widest) * 100}%` }} />
                            </span>
                            <span className="attempt-source-value">
                                {s.damage} <span className="attempt-dim">({s.hits})</span>
                            </span>
                        </div>
                    ))}
                </div>
            ) : null}
        </div>
    );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
    return (
        <div className="attempt-stat">
            <span className="attempt-label">{label}</span>
            <span className={`attempt-value${tone ? ` attempt-${tone}` : ""}`}>{value}</span>
        </div>
    );
}
