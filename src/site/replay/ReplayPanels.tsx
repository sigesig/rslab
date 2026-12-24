import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Modal, RuneScapeButton, RuneScapePanel } from "osrs-sdk-react";
import { formatTicks, isTry, summarize } from "../../core/attempts";
import type { Outcome } from "../../core/attempts";
import { AttemptCard } from "./AttemptCard";
import { ProgressPanel } from "../ProgressPanel";
import { fightLog } from "./fightLog";
import type { Attempt } from "./fightLog";
import { ReplayViewer, replayLabel } from "./ReplayViewer";

const OUTCOME_TEXT: Record<Outcome, string> = { kill: "Kill", death: "Died", restart: "Restarted" };

export function useFightLog() {
    useSyncExternalStore(fightLog.subscribe, fightLog.snapshot, fightLog.snapshot);
    return fightLog;
}

export function replayTitle(attempt: Attempt): string {
    const { log } = attempt;
    const stats = summarize(log);
    const name = fightLog.name || log.sim;
    return `${name} · ${OUTCOME_TEXT[log.outcome ?? "restart"]} at ${formatTicks(stats.ticks)}`;
}

/** "Watch replay", greyed out with the reason while there's no video to watch. */
export function WatchButton({ attempt, label = "Watch replay" }: { attempt: Attempt; label?: string }) {
    useFightLog();
    const [open, setOpen] = useState(false);
    const waiting = replayLabel(attempt);
    return (
        <>
            <RuneScapeButton type="button" disabled={waiting !== null} onClick={() => setOpen(true)} title={waiting ?? "Step through it tick by tick"}>
                {waiting === "Saving replay…" ? waiting : label}
            </RuneScapeButton>
            {open ? <ReplayViewer attempt={attempt} title={replayTitle(attempt)} onClose={() => setOpen(false)} /> : null}
        </>
    );
}

/** The latest finished attempt, for the death screen: only while it ended in a death. */
export function useLastDeath(): Attempt | null {
    const log = useFightLog();
    const last = log.attempts[0];
    return last && last.log.outcome === "death" ? last : null;
}

/**
 * After a kill: the numbers and the replay in a panel at the top of the game view that leaves the fight
 * playable (some sims carry on to the next kill). Closes on its own once the next fight is under way.
 */
export function KillCard() {
    const log = useFightLog();
    const last = log.attempts[0];
    const [closed, setClosed] = useState<number | null>(null);
    const live = log.live;
    const nextUnderway = live !== null && live.log.firstCombatTick !== null;
    useEffect(() => {
        if (nextUnderway && last) setClosed(last.id);
    }, [nextUnderway, last]);
    if (!last || last.log.outcome !== "kill" || closed === last.id) return null;
    return (
        <div className="kill-card">
            <RuneScapePanel style={{ padding: 18 }}>
                <p className="kill-title">{fightLog.name} defeated!</p>
                <AttemptCard attempt={last} />
                <div className="kill-buttons">
                    <WatchButton attempt={last} />
                    <RuneScapeButton type="button" onClick={() => setClosed(last.id)}>Close</RuneScapeButton>
                </div>
            </RuneScapePanel>
        </div>
    );
}

/** Sidebar button: personal best, this visit's attempts with their replays, and the saved history. */
export function ReplaysButton() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <RuneScapeButton type="button" onClick={() => setOpen(true)}>Stats &amp; replays</RuneScapeButton>
            {open ? createPortal(<ReplaysDialog onClose={() => setOpen(false)} />, document.body) : null}
        </>
    );
}

function ReplaysDialog({ onClose }: { onClose: () => void }) {
    const log = useFightLog();
    const [chosen, setChosen] = useState<Attempt | null>(log.attempts[0] ?? null);
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    const [tab, setTab] = useState<"visit" | "progress">("visit");
    const best = log.best;
    const tries = log.history().filter((entry) => isTry(entry) && (entry.variant ?? "") === log.variant);
    const kills = tries.filter((entry) => entry.outcome === "kill").length;
    return (
        <Modal open style={{ position: "fixed" }}>
            <RuneScapePanel className="replays-panel">
                <p className="replay-title">{log.name}: stats &amp; replays</p>
                <div className="settings-tabs" role="tablist">
                    {(["visit", "progress"] as const).map((key) => (
                        <button key={key} type="button" role="tab" aria-selected={tab === key} className={`settings-tab${tab === key ? " on" : ""}`} onClick={() => setTab(key)}>
                            {key === "visit" ? "This visit" : "Progress"}
                        </button>
                    ))}
                </div>
                {tab === "visit" ? (
                    <div className="replays-best">
                        <span className="attempt-label">Personal best{log.variant ? ` (${log.variant})` : ""}</span>
                        <span className="attempt-value">{best ? formatTicks(best.ticks) : "none yet"}</span>
                        {best ? <span className="attempt-dim">{new Date(best.at).toLocaleDateString()}{best.gear ? ` · ${best.gear}` : ""}</span> : null}
                        <span className="attempt-dim">{kills} {kills === 1 ? "kill" : "kills"} in the last {tries.length} {tries.length === 1 ? "try" : "tries"}</span>
                    </div>
                ) : null}
                {tab === "progress" ? (
                    <ProgressPanel fights={[{ key: log.sim, name: log.name }]} variant={log.variant} />
                ) : log.attempts.length === 0 ? (
                    <p className="replays-empty">Nothing recorded yet this visit. Every attempt is filmed from the end of the countdown; die, kill or restart and it shows up here.</p>
                ) : (
                    <div className="replays-body">
                        <div className="replays-list">
                            {log.attempts.map((attempt) => {
                                const stats = summarize(attempt.log);
                                return (
                                    <button
                                        key={attempt.id}
                                        type="button"
                                        className={`replays-row${attempt === chosen ? " replays-row-chosen" : ""}`}
                                        onClick={() => setChosen(attempt)}
                                    >
                                        <span className={`replays-outcome replays-${attempt.log.outcome}`}>{OUTCOME_TEXT[attempt.log.outcome ?? "restart"]}</span>
                                        <span>{formatTicks(stats.ticks)}</span>
                                        <span className="attempt-dim">{new Date(attempt.log.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                                    </button>
                                );
                            })}
                        </div>
                        {chosen ? (
                            <div className="replays-chosen">
                                <AttemptCard attempt={chosen} />
                                <WatchButton attempt={chosen} />
                            </div>
                        ) : null}
                    </div>
                )}
                <div className="replay-footer">
                    <span className="replay-hint">{tab === "progress" ? null : "The last 3 replays are kept until the page closes; download one to keep it."}</span>
                    <RuneScapeButton type="button" onClick={onClose}>Close</RuneScapeButton>
                </div>
            </RuneScapePanel>
        </Modal>
    );
}
