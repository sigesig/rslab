import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Modal, RuneScapeButton, RuneScapePanel } from "osrs-sdk-react";
import { KEY_CHOICES, keyLabel, NUMBER_KEYS, OSRS_KEYS, TabId, TABS } from "../core/keybinds";
import { tabIcon, tabKeys } from "./tabKeys";

const TAB_NAMES: Record<TabId, string> = {
    combat: "Combat options",
    skills: "Skills",
    inventory: "Inventory",
    equipment: "Worn equipment",
    prayer: "Prayer",
    spellbook: "Spellbook",
    settings: "Settings",
};

/** Sidebar button that opens the tab keys dialog. */
export function KeysButton() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <RuneScapeButton type="button" onClick={() => setOpen(true)}>Keys</RuneScapeButton>
            {open ? createPortal(<KeysDialog onClose={() => setOpen(false)} />, document.body) : null}
        </>
    );
}

function KeysDialog({ onClose }: { onClose: () => void }) {
    const keys = useSyncExternalStore(tabKeys.subscribe, tabKeys.get, tabKeys.get);
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    const isPreset = (preset: typeof keys) => TABS.every((tab) => preset[tab] === keys[tab]);
    return (
        <Modal open style={{ position: "fixed" }}>
            <RuneScapePanel style={{ minWidth: 300 }}>
                <h2 className="tab-keys-title">Tab keys</h2>
                <div className="tab-keys">
                    {TABS.map((tab) => {
                        const key = keys[tab];
                        const choices = key && !KEY_CHOICES.includes(key) ? [...KEY_CHOICES, key] : KEY_CHOICES;
                        return (
                            <label key={tab} className="tab-key">
                                <span className="tab-key-icon">{tabIcon(tab) ? <img src={tabIcon(tab)} alt="" /> : null}</span>
                                <span className="tab-key-name">{TAB_NAMES[tab]}</span>
                                <select value={key ?? ""} onChange={(event) => tabKeys.bind(tab, event.currentTarget.value || null)}>
                                    <option value="">None</option>
                                    {choices.map((choice) => (
                                        <option key={choice} value={choice}>
                                            {keyLabel(choice)}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        );
                    })}
                </div>
                <div className="tab-keys-presets">
                    <RuneScapeButton type="button" disabled={isPreset(OSRS_KEYS)} onClick={() => tabKeys.set({ ...OSRS_KEYS })}>
                        Game F-keys
                    </RuneScapeButton>
                    <RuneScapeButton type="button" disabled={isPreset(NUMBER_KEYS)} onClick={() => tabKeys.set({ ...NUMBER_KEYS })}>
                        Number keys
                    </RuneScapeButton>
                </div>
                <p className="tab-keys-note">Saved in this browser for every boss. A key already in use moves to the tab you pick.</p>
                <RuneScapeButton type="button" onClick={onClose}>Close</RuneScapeButton>
            </RuneScapePanel>
        </Modal>
    );
}
