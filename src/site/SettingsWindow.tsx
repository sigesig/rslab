import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ControlPanelController } from "osrs-sdk";
import { Modal, RuneScapeButton, RuneScapePanel } from "osrs-sdk-react";
import { KeysBody } from "./KeysPanel";
import { EngineSettings, OverlaysBody } from "./overlays/OverlaysPanel";
import { PluginsBody } from "./plugins/PluginsPanel";
import { searchWords, matchesWords } from "../core/settingsSearch";
import { filterSettings, MISS, showAll } from "./settingsFilter";
import { SoundPanel } from "./SoundPanel";

export type SettingsTab = "practice" | "overlays" | "plugins" | "keys" | "sounds" | "game";

interface TabProps {
    practice: React.ReactNode;
    onClose: () => void;
}

/**
 * Every tab of the window, in order. [keywords] are words a search should find the tab by when none of its
 * rows say them ("volume" for Sounds); a search that names the tab itself shows all of it.
 */
const TABS: { key: SettingsTab; label: string; keywords: string; Body: (props: TabProps) => React.ReactNode }[] = [
    { key: "practice", label: "Practice", keywords: "slow motion speed invincible share copy link seed start phase mode", Body: ({ practice }) => <div className="practice">{practice}</div> },
    { key: "overlays", label: "Overlays", keywords: "hud tiles markers indicators", Body: () => <OverlaysBody /> },
    { key: "plugins", label: "Plugins", keywords: "runelite npc indicators highlight tag entity hider hide dead attack timer metronome cooldown menu swaps left click anti drag", Body: () => <PluginsBody /> },
    { key: "keys", label: "Keys", keywords: "hotkeys shortcuts keybinds keyboard f-keys", Body: () => <KeysBody /> },
    {
        key: "sounds",
        label: "Sounds",
        keywords: "audio volume mute",
        Body: () => (
            <>
                <SoundPanel />
                <p className="tab-keys-note">Saved in this browser for every boss. 0 mutes a channel.</p>
            </>
        ),
    },
    {
        key: "game",
        label: "Game",
        keywords: "camera zoom minimap brightness roofs graphics mouse client advanced",
        Body: ({ onClose }) => (
          <>
            <EngineSettings />
            <div data-setting="zoom minimap roofs mouse">
                <p className="tab-keys-note">Panel size and the rest of the game's own options are in its Settings tab, in the side panel.</p>
                <RuneScapeButton
                    type="button"
                    onClick={() => {
                        ControlPanelController.controller.setActiveControl("SETTINGS");
                        onClose();
                    }}
                >
                    Open the game's Settings tab
                </RuneScapeButton>
            </div>
          </>
        ),
    },
];

/**
 * The sidebar's two doors into one tabbed window: "Practice" opens it on the fight's own options, "Settings" on
 * the tab used last (overlays the first time). [practice] is the fight's practice block.
 */
export function SettingsButtons({ practice }: { practice: React.ReactNode }) {
    const [tab, setTab] = useState<SettingsTab | null>(null);
    return (
        <>
            <div className="sidebar-row">
                <RuneScapeButton type="button" onClick={() => setTab("practice")}>
                    Practice
                </RuneScapeButton>
                <RuneScapeButton type="button" onClick={() => setTab(lastTab())}>
                    Settings
                </RuneScapeButton>
            </div>
            {tab ? createPortal(<SettingsWindow tab={tab} onTab={setTab} onClose={() => setTab(null)} practice={practice} />, document.body) : null}
        </>
    );
}

const LAST_TAB_KEY = "rs-lab-settings-tab";

function lastTab(): SettingsTab {
    try {
        const saved = window.localStorage.getItem(LAST_TAB_KEY);
        return TABS.some((t) => t.key === saved) && saved !== "practice" ? (saved as SettingsTab) : "overlays";
    } catch {
        return "overlays";
    }
}

function SettingsWindow({ tab, onTab, onClose, practice }: { tab: SettingsTab; onTab: (tab: SettingsTab) => void; onClose: () => void; practice: React.ReactNode }) {
    const [query, setQuery] = useState("");
    const words = searchWords(query);
    const searching = words.length > 0;
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    const pick = (next: SettingsTab) => {
        setQuery("");
        onTab(next);
        try {
            if (next !== "practice") window.localStorage.setItem(LAST_TAB_KEY, next);
        } catch {
            /* the tab still switches */
        }
    };
    const hits = useSearchHits(searching ? words : null);
    return (
        <Modal open style={{ position: "fixed" }} onClick={(event) => event.currentTarget === event.target && onClose()}>
            <RuneScapePanel className="settings-window">
                <input
                    type="search"
                    className="settings-search"
                    placeholder="Search settings"
                    aria-label="Search settings"
                    value={query}
                    autoFocus
                    onChange={(event) => setQuery(event.currentTarget.value)}
                    onKeyDown={(event) => {
                        if (event.key === "Escape" && query) {
                            event.stopPropagation();
                            setQuery("");
                        }
                    }}
                />
                <div className="settings-tabs" role="tablist">
                    {TABS.map(({ key, label }) => (
                        <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={!searching && tab === key}
                            className={`settings-tab${!searching && tab === key ? " on" : ""}${searching && !hits.tabs.has(key) ? " none" : ""}`}
                            onClick={() => pick(key)}
                        >
                            {label}
                        </button>
                    ))}
                </div>
                {searching ? (
                    <div className="settings-body settings-results" ref={hits.ref}>
                        {TABS.map(({ key, label, keywords, Body }) => (
                            <section key={key} className="settings-hit" data-search-tab={key} data-search-keywords={keywords}>
                                <button type="button" className="settings-hit-tab" title={`Open the ${label} tab`} onClick={() => pick(key)}>
                                    {label}
                                </button>
                                <div className="settings-hit-body">
                                    <Body practice={practice} onClose={onClose} />
                                </div>
                            </section>
                        ))}
                        {hits.tabs.size === 0 ? <p className="tab-keys-note">No setting matches "{query.trim()}".</p> : null}
                    </div>
                ) : (
                    <div className="settings-body" role="tabpanel">
                        {TABS.filter(({ key }) => key === tab).map(({ key, Body }) => (
                            <Body key={key} practice={practice} onClose={onClose} />
                        ))}
                    </div>
                )}
                <RuneScapeButton type="button" onClick={onClose}>
                    Close
                </RuneScapeButton>
            </RuneScapePanel>
        </Modal>
    );
}

/**
 * Filters the search results to [words] after every render and whenever a tab's rows change under it (a
 * pasted marker list, a toggle that adds a row). A tab named by the search shows whole; one found only by
 * its keywords shows whole when none of its rows matched.
 */
function useSearchHits(words: string[] | null) {
    const ref = useRef<HTMLDivElement>(null);
    const [tabs, setTabs] = useState<ReadonlySet<string>>(new Set());
    const key = words?.join(" ") ?? "";
    useLayoutEffect(() => {
        const root = ref.current;
        if (!words || !root) {
            setTabs(new Set());
            return;
        }
        const run = () => {
            const found = new Set<string>();
            root.querySelectorAll<HTMLElement>(":scope > section[data-search-tab]").forEach((section) => {
                const name = section.querySelector(":scope > .settings-hit-tab")?.textContent ?? "";
                const body = section.querySelector(":scope > .settings-hit-body");
                if (!body) return;
                let shown = filterSettings(body, words);
                if (matchesWords(name, words) || (!shown && matchesWords(section.dataset.searchKeywords ?? "", words))) {
                    showAll(body);
                    shown = true;
                }
                section.toggleAttribute(MISS, !shown);
                if (shown) found.add(section.dataset.searchTab!);
            });
            setTabs((old) => (old.size === found.size && [...found].every((tab) => old.has(tab)) ? old : found));
        };
        run();
        const observer = new MutationObserver(run);
        observer.observe(root, { childList: true, subtree: true, characterData: true });
        return () => observer.disconnect();
    }, [key]);
    return { ref, tabs };
}
