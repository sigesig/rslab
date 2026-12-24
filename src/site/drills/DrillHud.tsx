import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { Trainer } from "osrs-sdk";
import type { Region } from "osrs-sdk";
import { Modal, RuneScapeButton, RuneScapePanel } from "osrs-sdk-react";
import type { Round } from "../../core/drills";
import { onlyDialog, takesKeys } from "../dialogs";
import { practice, rollSeed } from "../practice/state";
import { drillUrl } from "./drills";
import { drillSession } from "./session";

function useDrill() {
    useSyncExternalStore(drillSession.subscribe, drillSession.snapshot);
    return drillSession;
}

/** One square a round: green clean, red not, dark still to come. */
function Pips({ rounds, total }: { rounds: readonly Round[]; total: number }) {
    return (
        <div className="drill-pips" aria-hidden>
            {Array.from({ length: total }, (_, i) => (
                <i key={i} className={i >= rounds.length ? "" : rounds[i].ok ? "drill-ok" : "drill-bad"} title={rounds[i]?.note} />
            ))}
        </div>
    );
}

/** Over the game view during a drill: what to do, the rounds so far and how the last one went. */
export function DrillHud() {
    const { card, tally } = useDrill();
    useSyncExternalStore(practice.subscribe, practice.snapshot);
    if (!card) return null;
    const last = tally.rounds[tally.rounds.length - 1];
    return (
        <div className="drill-hud" role="status" style={{ top: practice.flags.length > 0 ? 42 : 8 }}>
            <p className="drill-name">
                {card.name} <b>{tally.ok}</b> / {tally.rounds.length} clean
            </p>
            <Pips rounds={tally.rounds} total={card.rounds} />
            {last ? <p className={last.ok ? "drill-note-ok" : "drill-note-bad"}>{last.note}</p> : <p>{card.start ?? card.goal}</p>}
        </div>
    );
}

/** After the last round: the score, the best, what went wrong most, and another go. */
export function DrillResults({ boss, region }: { boss: string; region: Region }) {
    const { card, tally, result } = useDrill();
    const buttons = useRef<HTMLDivElement>(null);
    const again = () => {
        rollSeed(region);
        Trainer.reset();
    };
    useEffect(() => {
        if (!result) return;
        const onKey = (event: KeyboardEvent) => {
            if ((event.key !== "Enter" && event.key !== " ") || takesKeys(event.target) || !onlyDialog(buttons.current)) return;
            event.preventDefault();
            again();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [result]);
    if (!card || !result) return null;
    const { score, previous } = result;
    return (
        <Modal open style={{ backgroundColor: "rgba(0, 0, 0, 0.55)" }}>
            <RuneScapePanel style={{ maxWidth: 460, textAlign: "center" }}>
                <p className="death-title">{card.name}</p>
                <p className="drill-score">
                    {score.ok} / {score.total} clean
                </p>
                <Pips rounds={tally.rounds} total={score.total} />
                {card.points ? (
                    <p className="death-line">
                        {score.points} {card.points}
                    </p>
                ) : null}
                <ul className="drill-misses">
                    {mistakes(tally.rounds).map(([note, times]) => (
                        <li key={note}>
                            {note}
                            {times > 1 ? ` (${times}x)` : ""}
                        </li>
                    ))}
                </ul>
                <p className={result.isBest ? "attempt-pb" : "death-hint"}>{bestLine(result.isBest, result.counts, previous ? `${previous.ok} / ${previous.total}` : null)}</p>
                <div className="death-buttons" ref={buttons}>
                    <RuneScapeButton type="button" autoFocus onClick={again}>
                        Again
                    </RuneScapeButton>
                    <RuneScapeButton type="button" onClick={() => window.location.assign(drillUrl(boss, null))}>
                        Full fight
                    </RuneScapeButton>
                </div>
            </RuneScapePanel>
        </Modal>
    );
}

const MISTAKES_SHOWN = 4;

/** The rounds that weren't clean, the most repeated mistake first. */
function mistakes(rounds: readonly Round[]): [string, number][] {
    const counts = new Map<string, number>();
    for (const round of rounds) if (!round.ok) counts.set(round.note, (counts.get(round.note) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, MISTAKES_SHOWN);
}

function bestLine(isBest: boolean, counts: boolean, previous: string | null): string {
    if (!counts) return "Slowed down, so it doesn't count as a best.";
    if (isBest) return previous ? `New best! It was ${previous}.` : "Your first score here.";
    return `Your best: ${previous} clean.`;
}
