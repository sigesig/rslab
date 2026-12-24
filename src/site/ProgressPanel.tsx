import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { HISTORY_LENGTH, formatTicks } from "../core/attempts";
import type { AttemptSummary } from "../core/attempts";
import { COMPARE_FROM, avoidableHits, compareHalves, damagePerMinute, killers, missedShare, stretch, triesOf, variantsOf } from "../core/progress";
import type { Stretch } from "../core/progress";

const HISTORY_KEY = "rs-lab-attempts";

/** Plain React and CSS (no engine), so the homescreen and the sims show the same charts. */
const CSS = `
@font-face { font-family: 'ProgressPlain12'; src: url(fonts/RuneScape-Plain-12.woff2) format("woff2"); }
.progress-shade { position: fixed; inset: 0; z-index: 20000; display: flex; align-items: center; justify-content: center; background: rgba(0, 0, 0, 0.6); }
.progress-window {
  position: relative; box-sizing: border-box; width: min(720px, calc(100vw - 24px)); max-height: calc(100vh - 24px); display: flex; flex-direction: column;
  border-style: solid; border-width: 30px 25px; border-image: url(site-sprites/steel-border.png) 30 25 fill / 30px 25px repeat;
  background: #3e3529 url(site-sprites/backing-dark.png) repeat; image-rendering: pixelated;
}
.progress-title { position: absolute; top: -24px; left: 0; right: 0; text-align: center; color: #ff981f; font: 16px 'OSRS', monospace; text-shadow: 1px 1px 0 #000; }
.progress-close { position: absolute; top: -27px; right: -18px; width: 24px; height: 22px; padding: 0; border: 0; background: none; color: #ff981f; font: 18px 'OSRS', monospace; text-shadow: 1px 1px 0 #000; cursor: pointer; }
.progress-close:hover { color: #ffff00; }
.progress { display: grid; gap: 8px; min-width: 0; overflow-y: auto; padding: 2px; color: #fff; font: 16px 'ProgressPlain12', monospace; text-shadow: 1px 1px 0 #000; text-align: left; }
.progress p { margin: 0; }
.progress-picks { display: flex; flex-wrap: wrap; gap: 6px 12px; }
.progress-picks label { display: flex; align-items: center; gap: 6px; color: #ff981f; }
.progress-version { color: #ff981f; }
.progress-picks select { width: auto; max-width: 260px; margin: 0; padding: 3px 4px; font: inherit; color: #fff; background: #1c1712; border: 1px solid #000; box-shadow: inset 1px 1px 0 #0e0c09, 0 0 0 1px #4b4135; }
.progress-well { background: rgba(0, 0, 0, 0.35); box-shadow: inset 1px 1px 0 #0e0c09, inset -1px -1px 0 #4b4135; padding: 6px 8px; }
.progress-compare { width: 100%; border-collapse: collapse; }
.progress-compare th { font-weight: normal; color: #ff981f; text-align: right; padding: 1px 6px; }
.progress-compare td { text-align: right; padding: 1px 6px; font-variant-numeric: tabular-nums; }
.progress-compare th:first-child { text-align: left; }
.progress-compare td:last-child { width: 92px; }
.progress-work span { color: #ff981f; margin-right: 6px; }
.progress-better { color: #0dc10d; }
.progress-worse { color: #ff5a4a; }
.progress-dim { color: #9f9f9f; }
.progress-legend { display: flex; flex-wrap: wrap; gap: 4px 16px; align-items: center; }
.progress-legend .progress-dim { flex: 1; }
.progress-legend i { display: inline-block; width: 10px; height: 10px; margin-right: 5px; }
.progress-kill { background: #35a7a0; }
.progress-death { background: #e0523f; }
.progress-charts { position: relative; display: grid; gap: 10px; }
.progress-chart-head { display: flex; justify-content: space-between; gap: 8px; }
.progress-chart-head span:first-child { color: #ff981f; }
.progress-bars, .progress-marks { display: grid; grid-template-columns: repeat(${HISTORY_LENGTH}, minmax(0, 1fr)); }
.progress-bars { position: relative; height: 62px; margin-top: 3px; border-bottom: 1px solid #7a6a52; }
.progress-slot { display: flex; align-items: flex-end; justify-content: center; }
.progress-slot i { display: block; width: calc(100% - 4px); max-width: 24px; min-height: 2px; border-radius: 4px 4px 0 0; }
.progress-slot.on { background: rgba(255, 255, 255, 0.14); }
.progress-best { position: absolute; left: 0; right: 0; border-top: 1px dashed #ffff00; pointer-events: none; }
.progress-marks { height: 16px; color: #9f9f9f; text-align: center; line-height: 16px; }
.progress-hits { position: absolute; inset: 0; display: grid; grid-template-columns: repeat(${HISTORY_LENGTH}, minmax(0, 1fr)); }
.progress-hits button { width: auto; height: auto; min-width: 0; margin: 0; padding: 0; border: 0; background: none; cursor: default; }
.progress-hits button:focus-visible { outline: 1px solid #ffff00; }
.progress-try { min-height: 38px; }
.progress-try b { font-weight: normal; color: #ffff00; }
@media (max-height: 700px) { .progress-bars { height: 40px; } }
@media (max-width: 520px) { .progress-compare th, .progress-compare td { padding: 1px 3px; } .progress-compare td:last-child { width: auto; } }
`;

export function savedHistory(): Record<string, AttemptSummary[]> {
    try {
        return JSON.parse(window.localStorage.getItem(HISTORY_KEY) ?? "") ?? {};
    } catch {
        return {};
    }
}

const percent = (share: number) => `${Math.round(share * 100)}%`;
const USUAL = "Usual fight";

/** A fight whose tries can be shown: its key in the saved history and its name. */
export interface ProgressFight {
    readonly key: string;
    readonly name: string;
}

/**
 * The last tries at one of [fights]: the latest half against the half before, then fight time, prayers missed and damage
 * taken per try. Opens on [variant] of the fight when that has tries, else on the version played last.
 */
export function ProgressPanel({ fights, variant }: { fights: ProgressFight[]; variant?: string }) {
    const history = savedHistory();
    const played = fights.filter((fight) => variantsOf(history[fight.key] ?? []).length > 0);
    const [picked, setPicked] = useState<string | null>(null);
    const [version, setVersion] = useState<string | null>(variant ?? null);
    const latestAt = (fight: ProgressFight) => Math.max(...history[fight.key].map((entry) => entry.at));
    const fight = played.find((f) => f.key === picked) ?? [...played].sort((a, b) => latestAt(b) - latestAt(a))[0];
    const own = fight ? history[fight.key] : [];
    const versions = variantsOf(own);
    const shown = version !== null && versions.includes(version) ? version : (versions[0] ?? "");
    /** The one version with tries isn't the one a reader would take it for, so it is named. */
    const unasked = versions.length === 1 && shown !== (variant ?? "");
    const tries = triesOf(own, shown);
    const practice = own.filter((entry) => entry.practice).length;
    return (
        <div className="progress">
            <style>{CSS}</style>
            {played.length > 1 || versions.length > 1 || unasked ? (
                <div className="progress-picks">
                    {played.length > 1 ? (
                        <label>
                            Room
                            <select value={fight.key} onChange={(event) => setPicked(event.currentTarget.value)}>
                                {played.map((f) => (
                                    <option key={f.key} value={f.key}>
                                        {f.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                    ) : null}
                    {versions.length > 1 ? (
                        <label>
                            Version
                            <select value={shown} onChange={(event) => setVersion(event.currentTarget.value)}>
                                {versions.map((v) => (
                                    <option key={v} value={v}>
                                        {v || USUAL}
                                    </option>
                                ))}
                            </select>
                        </label>
                    ) : unasked ? (
                        <span>
                            <span className="progress-version">Version</span> {shown || USUAL}
                        </span>
                    ) : null}
                </div>
            ) : null}
            {tries.length === 0 ? (
                <p>No tries yet. Kill the boss or die to it and the try shows up here.</p>
            ) : (
                <>
                    <Compare tries={tries} />
                    <WorkOn tries={tries} />
                    <Charts key={`${fight.key}|${shown}`} tries={tries} />
                </>
            )}
            <p className="progress-dim">
                {practice > 0 ? `${practice} practice ${practice === 1 ? "run" : "runs"} left out. ` : ""}
                Slow motion, invincible, late starts, skipped phases and taken-over replays don't count, and neither do restarts. Saved in this browser only.
            </p>
        </div>
    );
}

const WORK_ON_SHOWN = 3;

/** What ends these tries and which hits needn't have landed, worst first. */
function WorkOn({ tries }: { tries: AttemptSummary[] }) {
    const deaths = killers(tries).slice(0, WORK_ON_SHOWN);
    const hits = (avoidableHits(tries) ?? []).slice(0, WORK_ON_SHOWN);
    if (deaths.length === 0 && hits.length === 0) return null;
    return (
        <div className="progress-well progress-work">
            {deaths.length > 0 ? (
                <p>
                    <span>Killed by</span> {deaths.map((d) => `${d.source} (${d.deaths}x)`).join(", ")}
                </p>
            ) : null}
            {hits.length > 0 ? (
                <p>
                    <span>Avoidable damage</span> {hits.map((h) => `${h.source} (${h.damage} in ${h.hits} ${h.hits === 1 ? "hit" : "hits"})`).join(", ")}
                </p>
            ) : null}
        </div>
    );
}

interface Row {
    label: string;
    value: (s: Stretch) => number | null;
    text: (value: number, s: Stretch) => string;
    moreIsBetter?: boolean;
}

const ROWS: Row[] = [
    { label: "Kills", value: (s) => s.kills, text: (value, s) => `${value} of ${s.tries}`, moreIsBetter: true },
    { label: "Typical kill time", value: (s) => s.killTicks, text: formatTicks },
    { label: "Prayers missed", value: (s) => s.missed, text: percent },
    { label: "Damage taken a minute", value: (s) => s.damage, text: (value) => String(Math.round(value)) },
];

function Compare({ tries }: { tries: AttemptSummary[] }) {
    const halves = compareHalves(tries);
    const all = stretch(tries);
    const { before, latest } = halves ?? { before: null, latest: all };
    const rows = ROWS.filter((row) => row.value(latest) !== null || (before && row.value(before) !== null));
    return (
        <div className="progress-well">
            <table className="progress-compare">
                <thead>
                    <tr>
                        <th aria-label="Measure" />
                        {before ? <th scope="col">{before.tries} before</th> : null}
                        <th scope="col">{before ? `Latest ${latest.tries}` : tries.length === 1 ? "First try" : `All ${tries.length} tries`}</th>
                        {before ? <th scope="col">Change</th> : null}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => {
                        const now = row.value(latest);
                        const then = before && row.value(before);
                        const nowText = now === null ? "-" : row.text(now, latest);
                        const thenText = before && then !== null ? row.text(then, before) : "-";
                        return (
                            <tr key={row.label}>
                                <th scope="row">{row.label}</th>
                                {before ? <td>{thenText}</td> : null}
                                <td>{nowText}</td>
                                {before ? <Change now={now} then={then} same={nowText === thenText} moreIsBetter={row.moreIsBetter} /> : null}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            {before ? null : <p className="progress-dim">{COMPARE_FROM - tries.length} more {COMPARE_FROM - tries.length === 1 ? "try" : "tries"} and this compares your latest with the ones before.</p>}
        </div>
    );
}

function Change({ now, then, same, moreIsBetter = false }: { now: number | null; then: number | null; same: boolean; moreIsBetter?: boolean }) {
    if (now === null || then === null) return <td className="progress-dim">-</td>;
    if (same) return <td className="progress-dim">Same</td>;
    const better = now > then === moreIsBetter;
    return <td className={better ? "progress-better" : "progress-worse"}>{better ? "Better" : "Worse"}</td>;
}

const CHARTS: { label: string; value: (entry: AttemptSummary) => number | null; text: (value: number) => string }[] = [
    { label: "Fight time", value: (entry) => entry.ticks, text: formatTicks },
    { label: "Prayers missed", value: (entry) => missedShare(entry), text: percent },
    { label: "Damage taken a minute", value: (entry) => damagePerMinute(entry), text: (value) => String(Math.round(value)) },
];

/** One column per try, oldest first, the same column in each chart; pointing at or tabbing to one spells it out below. */
function Charts({ tries }: { tries: AttemptSummary[] }) {
    const [on, setOn] = useState(tries.length - 1);
    const at = Math.min(on, tries.length - 1);
    const kills = tries.filter((entry) => entry.outcome === "kill").map((entry) => entry.ticks);
    const best = kills.length ? Math.min(...kills) : null;
    return (
        <div className="progress-well">
            <div className="progress-legend">
                <span className="progress-dim">Oldest try first</span>
                <span><i className="progress-kill" />Kill</span>
                <span><i className="progress-death" />Died (✕)</span>
            </div>
            <div className="progress-charts">
                {CHARTS.map(({ label, value, text }, chart) => {
                    const values = tries.map(value);
                    const top = Math.max(0, ...values.map((v) => v ?? 0));
                    const known = values.some((v) => v !== null);
                    return (
                        <div key={label}>
                            <div className="progress-chart-head">
                                <span>{label}</span>
                                <span className="progress-dim">
                                    {known ? `${chart === 0 && best !== null ? `best kill ${text(best)}, ` : ""}highest ${text(top)}` : "none recorded"}
                                </span>
                            </div>
                            {known ? (
                                <div className="progress-bars">
                                    {values.map((v, i) => (
                                        <span key={tries[i].at} className={`progress-slot${i === at ? " on" : ""}`}>
                                            {v === null ? null : <i className={`progress-${tries[i].outcome}`} style={{ height: `${top > 0 ? (v / top) * 100 : 0}%` }} />}
                                        </span>
                                    ))}
                                    {chart === 0 && best !== null && top > 0 ? <span className="progress-best" style={{ bottom: `${(best / top) * 100}%` }} /> : null}
                                </div>
                            ) : null}
                        </div>
                    );
                })}
                <div className="progress-marks" aria-hidden>
                    {tries.map((entry) => (
                        <span key={entry.at}>{entry.outcome === "death" ? "✕" : ""}</span>
                    ))}
                </div>
                <div className="progress-hits">
                    {tries.map((entry, i) => (
                        <button key={entry.at} type="button" aria-label={`Try ${i + 1} of ${tries.length}: ${describe(entry).join(". ")}`} onMouseEnter={() => setOn(i)} onFocus={() => setOn(i)} onClick={() => setOn(i)} />
                    ))}
                </div>
            </div>
            <TryLine entry={tries[at]} number={at + 1} of={tries.length} />
        </div>
    );
}

function describe(entry: AttemptSummary): string[] {
    const checks = entry.prayerChecks ?? 0;
    const sources = entry.sources ?? [];
    return [
        `${entry.outcome === "kill" ? "Kill in" : "Died after"} ${formatTicks(entry.ticks)}${entry.killedBy ? ` to ${entry.killedBy}` : ""}`,
        checks > 0 ? `Missed ${entry.prayerMissed} of ${checks} prayers` : "",
        `${entry.taken} damage taken${sources.length ? `, most from ${sources.map((s) => `${s.source} (${s.damage})`).join(", ")}` : ""}`,
    ].filter(Boolean);
}

function TryLine({ entry, number, of }: { entry: AttemptSummary; number: number; of: number }) {
    const [result, ...rest] = describe(entry);
    const when = new Date(entry.at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    return (
        <div className="progress-try">
            <p>
                <b>Try {number} of {of}:</b> {result} <span className="progress-dim">{[when, entry.gear].filter(Boolean).join(", ")}</span>
            </p>
            <p>{rest.join(". ")}.</p>
        </div>
    );
}

/** The panel in a window of its own, for the homescreen. */
export function ProgressWindow({ title, fights, onClose }: { title: string; fights: ProgressFight[]; onClose: () => void }) {
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    return createPortal(
        <div className="progress-shade" onClick={(event) => event.currentTarget === event.target && onClose()}>
            <div className="progress-window" role="dialog" aria-modal="true" aria-label={`${title}: your progress`}>
                <div className="progress-title">{title}: your progress</div>
                <button type="button" className="progress-close" aria-label="Close" onClick={onClose}>
                    ✕
                </button>
                <ProgressPanel fights={fights} />
            </div>
        </div>,
        document.body,
    );
}
