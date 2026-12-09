import React, { useState, useSyncExternalStore } from "react";
import type { Region } from "osrs-sdk";
import { RuneScapeButton } from "osrs-sdk-react";
import { ChoiceButton, ChoiceGroup, Heading } from "../ui";
import { SetupChoice, choiceValue, pickChoice } from "./choices";
import { practice, seedNow } from "./state";
import { SPEEDS, Speed, shareLink, speedLabel } from "./url";

/** The fight's own options (mode, start, patterns), each a row of picks; picking one reloads the page. */
export function SetupChoices({ choices }: { choices: SetupChoice[] }) {
    const params = new URLSearchParams(window.location.search);
    return (
        <>
            {choices.map((choice) => (
                <ChoiceGroup key={choice.param} label={choice.label} value={choiceValue(choice, params)} options={choice.options} onPick={(value) => pickChoice(choice, value)} />
            ))}
        </>
    );
}

/** Slow motion and invincibility: both apply at once, without a reload. */
export function PracticeToggles() {
    useSyncExternalStore(practice.subscribe, practice.snapshot);
    return (
        <>
            <ChoiceGroup
                label="Game speed"
                value={String(practice.speed)}
                options={SPEEDS.map((speed) => ({ value: String(speed), label: speedLabel(speed) }))}
                onPick={(value) => practice.setSpeed(Number(value) as Speed)}
                live
            />
            <Heading>Damage</Heading>
            <ChoiceButton on={practice.invincible} onClick={() => practice.setInvincible(!practice.invincible)}>
                {practice.invincible ? "Invincible: on" : "Invincible: off"}
            </ChoiceButton>
        </>
    );
}

/**
 * "Copy link" for this exact fight (boss, mode, start, gear, speed and the live seed), and the seed it
 * uses; [seeded] false leaves the seed to the address (a raid's own seed already names every room).
 */
export function ShareLink({ region, seeded = true }: { region: Region; seeded?: boolean }) {
    useSyncExternalStore(practice.subscribe, practice.snapshot);
    const [copied, setCopied] = useState<string | null>(null);
    const [manual, setManual] = useState<string | null>(null);
    const seed = seeded ? seedNow(region) : null;
    const copy = async () => {
        const link = shareLink(window.location.href, seed);
        try {
            await navigator.clipboard.writeText(link);
            setManual(null);
            setCopied("Link copied");
            setTimeout(() => setCopied(null), 2000);
        } catch {
            setManual(link);
        }
    };
    return (
        <div className="practice-share">
            <RuneScapeButton type="button" onClick={copy}>
                {copied ?? "Copy link"}
            </RuneScapeButton>
            {manual ? <input className="practice-link" readOnly value={manual} autoFocus onFocus={(event) => event.currentTarget.select()} /> : null}
            {seed !== null ? <p className="practice-seed">Seed {seed}</p> : null}
        </div>
    );
}

/** Over the game view while any practice option is on, so a slowed or invincible run never passes for a real one. */
export function PracticeBanner() {
    useSyncExternalStore(practice.subscribe, practice.snapshot);
    if (!practice.active) return null;
    return (
        <div className="practice-banner" role="status">
            <span className="practice-banner-tag">Practice</span>
            {practice.flags.join(" · ")}
            {practice.saves > 0 ? ` · saved from death ${practice.saves}x` : ""}
        </div>
    );
}
