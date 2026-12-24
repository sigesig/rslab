import React, { useEffect, useMemo, useRef, useState } from "react";
import { Trainer } from "osrs-sdk";
import type { Region } from "osrs-sdk";
import { Modal, RuneScapeButton, RuneScapePanel } from "osrs-sdk-react";
import { deathReport } from "../core/deathReport";
import { onlyDialog, takesKeys } from "./dialogs";
import { DeathReportCard } from "./DeathReportCard";
import { tipsOf } from "./deathTips";
import { drillFor } from "./drills/drills";
import { practiseAttack, whyNoPractise } from "./practiseAttack";
import { AttemptCard } from "./replay/AttemptCard";
import { useLastDeath, WatchButton } from "./replay/ReplayPanels";

/**
 * True once [region]'s player has died and their death animation has played. The engine's own game over
 * stops the world and draws a small canvas button that is easy to miss, so the view just looks frozen;
 * this takes that over and clears again once the fight is reset (from here or the sidebar).
 */
export function useGameOver(region: Region, onDeath?: () => void): [boolean, () => void] {
    const [over, setOver] = useState(false);
    useEffect(() => {
        region.onGameOver = () => {
            region.world.stopTicking();
            onDeath?.();
            setOver(true);
        };
        const timer = setInterval(() => {
            if (region.players.length > 0) setOver(false);
        }, 250);
        return () => clearInterval(timer);
    }, [region]);
    return [over, () => setOver(false)];
}

/** Over the stopped game view after a death: what killed you and what to do about it, then "Try again" (Enter or Space too). */
export function DeathScreen({
    region,
    boss,
    notes,
    retry = "Try again",
    beforeRetry,
    retryFrom,
    onDeath,
    retryAction,
}: {
    region: Region;
    /** Whose src/bosses/<key>/deaths.ts explains the hits. */
    boss: string;
    notes?: (region: Region) => string[];
    retry?: string | (() => string);
    /** Runs just before the reset (the boss pages roll a new seed, so a retry isn't the same fight again). */
    beforeRetry?: () => void;
    /** A second way back in: start again from the phase the fight died in (reloads into that practice start). */
    retryFrom?: (region: Region) => { label: string; go: () => void } | null;
    /** Runs once per death, before the screen shows (ToA counts raid attempts). */
    onDeath?: () => void;
    /** Runs instead of the retry when it returns true (a ToA raid out of attempts starts a new raid). */
    retryAction?: () => boolean;
}) {
    const [over, clear] = useGameOver(region, onDeath);
    const retryFight = () => {
        if (retryAction?.()) return;
        if (region.players.length === 0) {
            beforeRetry?.();
            Trainer.reset();
        }
        clear();
    };
    const buttons = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!over) return;
        const onKey = (event: KeyboardEvent) => {
            if ((event.key !== "Enter" && event.key !== " ") || takesKeys(event.target) || !onlyDialog(buttons.current)) return;
            event.preventDefault();
            retryFight();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [over]);
    const lines = over ? (notes?.(region) ?? []) : [];
    const [from, setFrom] = useState<{ label: string; go: () => void } | null>(null);
    useEffect(() => setFrom(over ? (retryFrom?.(region) ?? null) : null), [over]);
    const attempt = useLastDeath();
    const report = useMemo(() => (attempt ? deathReport(attempt.log, tipsOf(boss)) : null), [attempt, boss]);
    const [showStats, setShowStats] = useState(false);
    useEffect(() => setShowStats(false), [attempt]);
    const toPractise = report ? (report.lesson ?? report.killer) : null;
    const drill = toPractise ? drillFor(boss, toPractise.source, toPractise.style) : null;
    const noPractise = attempt && toPractise && !drill ? whyNoPractise(attempt, toPractise) : null;
    return (
        <Modal open={over} style={{ backgroundColor: "rgba(60, 0, 0, 0.55)" }}>
            <RuneScapePanel className="death-panel">
                <p className="death-title">Oh dear, you are dead!</p>
                {report ? <DeathReportCard report={report} /> : null}
                {lines.map((text) => (
                    <p key={text} className="death-line">
                        {text}
                    </p>
                ))}
                {attempt && (showStats || !report) ? <AttemptCard attempt={attempt} /> : null}
                <div className="death-buttons" ref={buttons}>
                    <RuneScapeButton type="button" autoFocus onClick={retryFight}>
                        {typeof retry === "function" ? retry() : retry}
                    </RuneScapeButton>
                    {attempt && toPractise ? (
                        <RuneScapeButton
                            type="button"
                            disabled={noPractise !== null}
                            title={drill ? `Opens the drill: ${drill.name}` : (noPractise ?? `Start again just before ${toPractise.source}, with full hitpoints`)}
                            onClick={() => (drill ? drill.go() : practiseAttack(attempt, toPractise) && clear())}
                        >
                            {toPractise === report?.killer ? "Practise this attack" : "Practise what got you low"}
                        </RuneScapeButton>
                    ) : null}
                    {from ? (
                        <RuneScapeButton type="button" onClick={from.go}>
                            {from.label}
                        </RuneScapeButton>
                    ) : null}
                    {attempt ? <WatchButton attempt={attempt} /> : null}
                    {attempt && report ? (
                        <RuneScapeButton type="button" aria-expanded={showStats} onClick={() => setShowStats(!showStats)}>
                            {showStats ? "Hide fight stats" : "Fight stats"}
                        </RuneScapeButton>
                    ) : null}
                </div>
                <p className="death-hint">Enter or Space also starts again. Gear and settings stay as they are.</p>
            </RuneScapePanel>
        </Modal>
    );
}
