import React, { useEffect, useState } from "react";
import { INTERFACE_ASSETS } from "osrs-sdk";
import type { TrainerLoadingState } from "osrs-sdk";
import { RuneScapeButton, SpriteFrame } from "osrs-sdk-react";

export interface ChoiceOption<T> {
    value: T;
    label: string;
}

const APPLIED_KEY = "rs-lab-applied";

/** Remembers what was just switched so the reloaded page can say it took effect. */
export function announceApplied(text: string) {
    try {
        window.sessionStorage.setItem(APPLIED_KEY, text);
    } catch {
        /* private mode: the selected button still shows it */
    }
}

function takeApplied(): string | null {
    try {
        const text = window.sessionStorage.getItem(APPLIED_KEY);
        window.sessionStorage.removeItem(APPLIED_KEY);
        return text;
    } catch {
        return null;
    }
}

/**
 * One choice out of a few (mode, start, wave, form). The picked one is drawn pressed in, with a lit marker
 * and yellow text, so it reads as "on" rather than greyed out; the others stay clickable. Picking usually
 * reloads the fight, so the button shows it's switching until the page goes.
 */
export function ChoiceGroup<T extends string | number | undefined | null>({
    label,
    value,
    options,
    onPick,
    columns,
    live,
}: {
    label: string;
    value: T;
    options: ChoiceOption<T>[];
    onPick: (value: T) => void;
    columns?: number;
    /** The pick applies at once, without a reload: no "Loading..." and no toast. */
    live?: boolean;
}) {
    const [pending, setPending] = useState<T | typeof NONE>(NONE);
    const longest = Math.max(...options.map((option) => option.label.length));
    const fit = options.length <= 3 ? options.length : options.length === 4 ? 2 : 3;
    const cols = columns ?? (longest > LONG_LABEL ? 1 : longest > SHORT_LABEL ? Math.min(fit, 2) : fit);
    return (
        <div className="choice" role="radiogroup" aria-label={label}>
            <div className="choice-label">{label}</div>
            <div className="choice-row" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                {options.map((option) => {
                    const on = option.value === value;
                    const going = pending === option.value;
                    return (
                        <ChoiceButton
                            key={String(option.value)}
                            on={on}
                            radio
                            busy={going}
                            onClick={() => {
                                if (on || pending !== NONE) return;
                                if (!live) {
                                    setPending(option.value);
                                    announceApplied(`${label}: ${option.label}`);
                                }
                                onPick(option.value);
                            }}
                        >
                            {option.label}
                        </ChoiceButton>
                    );
                })}
            </div>
        </div>
    );
}

const NONE = Symbol("none");
/** Longest labels (in characters) that fit three and two to a sidebar row. */
const SHORT_LABEL = 7;
const LONG_LABEL = 11;

/** A stone button that shows whether it is on: on its own a toggle, inside a ChoiceGroup one of its radios. */
export function ChoiceButton({ on, busy, radio, onClick, children }: { on: boolean; busy?: boolean; radio?: boolean; onClick: () => void; children: React.ReactNode }) {
    const assets = INTERFACE_ASSETS.button[on ? "selected" : "normal"];
    return (
        <button
            type="button"
            role={radio ? "radio" : undefined}
            aria-checked={radio ? on : undefined}
            aria-pressed={radio ? undefined : on}
            className={`choice-button ${on ? "choice-on" : ""} ${busy ? "choice-busy" : ""}`}
            onClick={onClick}
        >
            <SpriteFrame assets={assets} slice={6} style={{ minHeight: 28 }}>
                <span className="choice-text">
                    <span className="choice-mark" aria-hidden />
                    {busy ? "Loading..." : children}
                </span>
            </SpriteFrame>
        </button>
    );
}

/** A tight grid of [options] with the picked one lit, for rooms and waves; [columns] to a row. */
export function PickGrid<T extends string | number>({ value, options, onPick, columns = 3 }: { value: T; options: ChoiceOption<T>[]; onPick: (value: T) => void; columns?: number }) {
    return (
        <div className="room-grid" role="radiogroup" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {options.map((option) => (
                <ChoiceButton key={option.value} radio on={option.value === value} onClick={() => option.value !== value && onPick(option.value)}>
                    {option.label}
                </ChoiceButton>
            ))}
        </div>
    );
}

const COPIED_MS = 1600;

/** Copies [url] and says so on the button itself. */
export function CopyLinkButton({ url, children }: { url: () => string; children: React.ReactNode }) {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        await navigator.clipboard.writeText(url());
        setCopied(true);
        window.setTimeout(() => setCopied(false), COPIED_MS);
    };
    return (
        <RuneScapeButton type="button" onClick={copy}>
            {copied ? "Link copied" : children}
        </RuneScapeButton>
    );
}

/** Orange heading for a block of the sidebar panel. */
export function Heading({ children }: { children: React.ReactNode }) {
    return <p className="panel-heading">{children}</p>;
}

/** Over the game view for a few seconds once the fight is [ready], after a reload that switched an option: "Mode: Awakened". */
export function AppliedToast({ ready }: { ready: boolean }) {
    const [text, setText] = useState<string | null>(takeApplied);
    useEffect(() => {
        if (!text || !ready) return;
        const timer = setTimeout(() => setText(null), 3500);
        return () => clearTimeout(timer);
    }, [text, ready]);
    if (!text || !ready) return null;
    return (
        <div className="applied-toast" role="status">
            <span className="applied-tick" aria-hidden />
            {text}
        </div>
    );
}

/** Over the game view until the fight is ready: the fight's name and a progress bar, or what failed and a reload. */
export function LoadingSplash({ state, title }: { state?: TrainerLoadingState; title: string }) {
    if (state?.status === "ready") return null;
    if (state?.status === "error") return <ErrorCard title={title} detail={state.error?.message} />;
    const progress = Math.max(0, Math.min(1, state?.assetProgress ?? 0));
    const step = !state || state.status === "idle" || (state.status === "loading" && !state.assetsReady) ? "Loading game assets" : "Setting up the fight";
    return (
        <div className="splash" role="status" aria-live="polite">
            <p className="splash-title">{title}</p>
            <p className="splash-step">
                {step}... {Math.floor(progress * 100)}%
            </p>
            <div className="splash-bar">
                <div className="splash-fill" style={{ width: `${progress * 100}%` }} />
            </div>
        </div>
    );
}

/** A full-view message when the page can't start: what went wrong, a reload and the way back. */
export function ErrorCard({ title, detail }: { title: string; detail?: string }) {
    return (
        <div className="splash" role="alert">
            <p className="splash-title">{title}</p>
            <p className="splash-error">Something went wrong loading this fight.</p>
            {detail ? <p className="splash-detail">{detail}</p> : null}
            <div className="splash-actions">
                <button type="button" className="splash-button" onClick={() => window.location.reload()}>
                    Reload
                </button>
                <a className="splash-button" href="index.html">
                    All bosses
                </a>
            </div>
        </div>
    );
}
