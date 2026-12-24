import React, { useEffect, useRef, useState } from "react";
import { Trainer } from "osrs-sdk";
import type { Region } from "osrs-sdk";
import { Modal, RuneScapeButton, RuneScapePanel } from "osrs-sdk-react";
import { onlyDialog, takesKeys } from "./dialogs";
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

/** Over the stopped game view after a death: what happened, then "Try again" (Enter or Space too). */
export function DeathScreen({
    region,
    notes,
    retry = "Try again",
    beforeRetry,
    retryFrom,
    onDeath,
    retryAction,
}: {
    region: Region;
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
    return (
        <Modal open={over} style={{ backgroundColor: "rgba(60, 0, 0, 0.55)" }}>
            <RuneScapePanel style={{ maxWidth: 460, textAlign: "center" }}>
                <p className="death-title">Oh dear, you are dead!</p>
                {lines.map((text) => (
                    <p key={text} className="death-line">
                        {text}
                    </p>
                ))}
                {attempt ? <AttemptCard attempt={attempt} /> : null}
                <div className="death-buttons" ref={buttons}>
                    <RuneScapeButton type="button" autoFocus onClick={retryFight}>
                        {typeof retry === "function" ? retry() : retry}
                    </RuneScapeButton>
                    {from ? (
                        <RuneScapeButton type="button" onClick={from.go}>
                            {from.label}
                        </RuneScapeButton>
                    ) : null}
                    {attempt ? <WatchButton attempt={attempt} /> : null}
                </div>
                <p className="death-hint">Enter or Space also starts again. Gear and settings stay as they are.</p>
            </RuneScapePanel>
        </Modal>
    );
}
