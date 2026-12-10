import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Modal, RuneScapeButton, RuneScapePanel } from "osrs-sdk-react";
import {
    CATEGORY_NAMES,
    INVOCATIONS,
    INVOCATION_EFFECTS,
    Invocation,
    InvocationCategory,
    Invocations,
    PRESETS,
    SOLO_NO_EFFECT,
    invocation,
    raidMode,
} from "../toa/invocations";

/** Lobby icon (site-sprites/toa-inv-N, from the cache's ToaInvocationIcons) per category, as on the wiki. */
const CATEGORY_ICONS: Record<InvocationCategory, number> = {
    attempts: 9,
    timeLimit: 10,
    helpfulSpirit: 11,
    paths: 15,
    pathLevel: 12,
    prayer: 13,
    restoration: 20,
    kephri: 4,
    zebak: 7,
    akkha: 5,
    baba: 6,
    wardens: 8,
};
const KEY_ICONS: Record<string, number> = { dehydration: 14, overly_draining: 21 };
const iconOf = (i: Invocation) => KEY_ICONS[i.key] ?? CATEGORY_ICONS[i.category];

const MAX_LEVEL = 600;
const MODE_ICON = { Entry: 0, Normal: 1, Expert: 2 } as const;
const MINE_KEY = "rs-lab-toa-invocations";

const CATEGORIES = [...new Set(INVOCATIONS.map((i) => i.category))];

function savedMine(): string[] | null {
    try {
        const saved = window.localStorage.getItem(MINE_KEY);
        const parsed: unknown = saved === null ? null : JSON.parse(saved);
        return Array.isArray(parsed) ? new Invocations(parsed.filter((k): k is string => typeof k === "string")).keys : null;
    } catch {
        return null;
    }
}

/** The raid level and mode, with the lobby's mode icon. */
export function RaidLevel({ level, small }: { level: number; small?: boolean }) {
    const mode = raidMode(level);
    return (
        <span className={`raid-level${small ? " raid-level-small" : ""}`}>
            <img src={`site-sprites/toa-mode-${MODE_ICON[mode]}.png`} alt="" />
            <span>
                Raid level <b>{level}</b> <span className={`raid-mode raid-mode-${mode.toLowerCase()}`}>{mode}</span>
            </span>
        </span>
    );
}

/** The sidebar's way in: the raid level now and a button to the lobby-style picker. */
export function InvocationsButton({ invocations, locked, onApply }: { invocations: Invocations; locked: boolean; onApply: (keys: string[]) => void }) {
    const [open, setOpen] = useState(false);
    return (
        <div className="invocations-entry">
            <RaidLevel level={invocations.raidLevel} small />
            <RuneScapeButton type="button" onClick={() => setOpen(true)}>
                Invocations
            </RuneScapeButton>
            {open ? createPortal(<InvocationsWindow start={invocations.keys} locked={locked} onApply={onApply} onClose={() => setOpen(false)} />, document.body) : null}
        </div>
    );
}

/**
 * The ToA lobby's invocation tab: every invocation by category with its raid level, the lobby's toggle rules
 * (one per single-select category, prerequisites), presets, and Apply, which reloads the fight with them.
 */
function InvocationsWindow({ start, locked, onApply, onClose }: { start: string[]; locked: boolean; onApply: (keys: string[]) => void; onClose: () => void }) {
    const [keys, setKeys] = useState(start);
    const [focus, setFocus] = useState<string | null>(null);
    const [mine, setMine] = useState(savedMine);
    const picks = new Invocations(keys);
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    const toggle = (key: string) => {
        setFocus(key);
        if (locked) return;
        const next = new Invocations(keys);
        next.toggle(key);
        setKeys(next.keys);
    };
    const saveMine = () => {
        try {
            window.localStorage.setItem(MINE_KEY, JSON.stringify(keys));
            setMine(keys);
        } catch {
            /* private mode: nothing to keep it in */
        }
    };
    const level = picks.raidLevel;
    const mode = raidMode(level);
    const changed = keys.join(",") !== new Invocations(start).keys.join(",");
    const shown = focus ? invocation(focus) : null;
    return (
        <Modal open style={{ position: "fixed" }} onClick={(event) => event.currentTarget === event.target && onClose()}>
            <RuneScapePanel className="invocations-window">
                <p className="invocations-title">Invocations</p>
                <div className="invocations-level">
                    <RaidLevel level={level} />
                    <div className="invocations-bar" aria-hidden>
                        <div className="invocations-fill" style={{ width: `${(Math.min(level, MAX_LEVEL) / MAX_LEVEL) * 100}%`, backgroundImage: `url(site-sprites/toa-bar-${MODE_ICON[mode]}.png)` }} />
                        <span className="invocations-mark" style={{ left: "25%" }} />
                        <span className="invocations-mark" style={{ left: "50%" }} />
                    </div>
                </div>
                <div className="invocations-presets">
                    {PRESETS.map((preset) => (
                        <RuneScapeButton key={preset.name} type="button" disabled={locked} onClick={() => setKeys(new Invocations(preset.keys).keys)}>
                            {preset.name}
                        </RuneScapeButton>
                    ))}
                    {mine ? (
                        <RuneScapeButton type="button" disabled={locked} title="Your saved setup" onClick={() => setKeys(new Invocations(mine).keys)}>
                            Mine
                        </RuneScapeButton>
                    ) : null}
                    <RuneScapeButton type="button" title="Keep these invocations as Mine (this browser)" onClick={saveMine}>
                        Save
                    </RuneScapeButton>
                </div>
                <div className="invocations-grid">
                    {CATEGORIES.map((category) => (
                        <div key={category} className="invocations-category">
                            <p className="invocations-category-name">{CATEGORY_NAMES[category]}</p>
                            <div className="invocations-tiles">
                                {INVOCATIONS.filter((i) => i.category === category).map((i) => {
                                    const on = picks.has(i.key);
                                    const blocked = !on && !!i.prerequisite && !picks.has(i.prerequisite);
                                    return (
                                        <button
                                            key={i.key}
                                            type="button"
                                            aria-pressed={on}
                                            aria-label={`${i.name}, +${i.level}`}
                                            className={`invocation-tile${on ? " on" : ""}${blocked ? " blocked" : ""}${focus === i.key ? " focus" : ""}`}
                                            onClick={() => toggle(i.key)}
                                            onMouseEnter={() => setFocus(i.key)}
                                        >
                                            <img src={`site-sprites/toa-inv-${iconOf(i)}.png`} alt="" />
                                            <span className="invocation-level">{i.level}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
                <div className="invocations-info">
                    {shown ? (
                        <>
                            <p className="invocations-info-name">
                                {shown.name} <span className="invocations-info-level">+{shown.level}</span>
                                {SOLO_NO_EFFECT.has(shown.key) ? <span className="invocations-info-note"> (no effect solo)</span> : null}
                            </p>
                            <p className="invocations-info-text">{INVOCATION_EFFECTS[shown.key]}</p>
                            {shown.prerequisite && !picks.has(shown.prerequisite) ? <p className="invocations-info-note">Needs {invocation(shown.prerequisite).name} first.</p> : null}
                        </>
                    ) : (
                        <p className="invocations-info-text">Point at an invocation to see what it does. Click to turn it on or off.</p>
                    )}
                </div>
                {locked ? <p className="invocations-info-note">Invocations are set before the raid starts. Start a new raid to change them.</p> : null}
                <div className="invocations-buttons">
                    {locked ? null : (
                        <RuneScapeButton type="button" disabled={!changed} onClick={() => onApply(keys)}>
                            Apply
                        </RuneScapeButton>
                    )}
                    <RuneScapeButton type="button" onClick={onClose}>
                        {locked ? "Close" : "Cancel"}
                    </RuneScapeButton>
                </div>
            </RuneScapePanel>
        </Modal>
    );
}
