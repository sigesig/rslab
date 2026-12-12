import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ControlPanelController } from "osrs-sdk";
import { Modal, RuneScapeButton, RuneScapePanel } from "osrs-sdk-react";
import { KeysBody } from "./KeysPanel";
import { OverlaysBody } from "./overlays/OverlaysPanel";
import { PluginsBody } from "./plugins/PluginsPanel";
import { SoundPanel } from "./SoundPanel";

export type SettingsTab = "practice" | "overlays" | "plugins" | "keys" | "sounds" | "game";

const TABS: { key: SettingsTab; label: string }[] = [
    { key: "practice", label: "Practice" },
    { key: "overlays", label: "Overlays" },
    { key: "plugins", label: "Plugins" },
    { key: "keys", label: "Keys" },
    { key: "sounds", label: "Sounds" },
    { key: "game", label: "Game" },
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
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    const pick = (next: SettingsTab) => {
        onTab(next);
        try {
            if (next !== "practice") window.localStorage.setItem(LAST_TAB_KEY, next);
        } catch {
            /* the tab still switches */
        }
    };
    return (
        <Modal open style={{ position: "fixed" }} onClick={(event) => event.currentTarget === event.target && onClose()}>
            <RuneScapePanel className="settings-window">
                <div className="settings-tabs" role="tablist">
                    {TABS.map(({ key, label }) => (
                        <button key={key} type="button" role="tab" aria-selected={tab === key} className={`settings-tab${tab === key ? " on" : ""}`} onClick={() => pick(key)}>
                            {label}
                        </button>
                    ))}
                </div>
                <div className="settings-body" role="tabpanel">
                    {tab === "practice" ? <div className="practice">{practice}</div> : null}
                    {tab === "overlays" ? <OverlaysBody /> : null}
                    {tab === "plugins" ? <PluginsBody /> : null}
                    {tab === "keys" ? <KeysBody /> : null}
                    {tab === "sounds" ? (
                        <>
                            <SoundPanel />
                            <p className="tab-keys-note">Saved in this browser for every boss. 0 mutes a channel.</p>
                        </>
                    ) : null}
                    {tab === "game" ? (
                        <>
                            <p className="tab-keys-note">Camera, zoom, the minimap and the rest of the game's own options are in its Settings tab, in the side panel.</p>
                            <RuneScapeButton
                                type="button"
                                onClick={() => {
                                    ControlPanelController.controller.setActiveControl("SETTINGS");
                                    onClose();
                                }}
                            >
                                Open the game's Settings tab
                            </RuneScapeButton>
                        </>
                    ) : null}
                </div>
                <RuneScapeButton type="button" onClick={onClose}>
                    Close
                </RuneScapeButton>
            </RuneScapePanel>
        </Modal>
    );
}
