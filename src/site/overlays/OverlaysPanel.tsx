import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Settings, TileMarker } from "osrs-sdk";
import type { SettingsSnapshot } from "osrs-sdk";
import { Modal, RuneScapeButton, RuneScapePanel, useSettingsSnapshot } from "osrs-sdk-react";
import { METRONOME_CYCLES, OverlaySettings } from "../../core/overlays";
import { clearTileMarkers, overlaySettings, tileMarkerCount } from "./settings";

type Flag = { [K in keyof OverlaySettings]: OverlaySettings[K] extends boolean ? K : never }[keyof OverlaySettings];
type TileSetting = "entityIndicator" | "trueTile" | "hoveredTile" | "targetTile";

/** Sidebar button that opens the overlay settings. */
export function OverlaysButton() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <RuneScapeButton type="button" onClick={() => setOpen(true)}>Overlays</RuneScapeButton>
            {open ? createPortal(<OverlaysDialog onClose={() => setOpen(false)} />, document.body) : null}
        </>
    );
}

/** An On/Off switch that is lit green while on, so the state reads at a glance. */
function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={label}
            className={`ovl-switch${on ? " on" : ""}`}
            onClick={() => onChange(!on)}
        >
            {on ? "On" : "Off"}
        </button>
    );
}

function Toggle({ flag, label, hint }: { flag: Flag; label: string; hint?: string }) {
    const settings = useSyncExternalStore(overlaySettings.subscribe, overlaySettings.get, overlaySettings.get);
    const on = settings[flag];
    return (
        <div className={`ovl-row${on ? " on" : ""}`} title={hint}>
            <Switch on={on} label={label} onChange={(next) => overlaySettings.set({ [flag]: next })} />
            <span onClick={() => overlaySettings.set({ [flag]: !on })}>{label}</span>
        </div>
    );
}

function TileToggle({ setting, label, hint }: { setting: TileSetting; label: string; hint: string }) {
    const snapshot = useSettingsSnapshot();
    const enabledKey = `${setting}Enabled` as const;
    const colourKey = `${setting}Color` as const;
    const enabled = snapshot[enabledKey as keyof SettingsSnapshot] as boolean;
    const colour = snapshot[colourKey as keyof SettingsSnapshot] as string;
    return (
        <div className={`ovl-row${enabled ? " on" : ""}`} title={hint}>
            <Switch on={enabled} label={label} onChange={(on) => Settings.set({ [enabledKey]: on })} />
            <span onClick={() => Settings.set({ [enabledKey]: !enabled })}>{label}</span>
            <input type="color" className="ovl-colour" value={colour} disabled={!enabled} onChange={(event) => Settings.set({ [colourKey]: event.currentTarget.value })} />
        </div>
    );
}

function OverlaysDialog({ onClose }: { onClose: () => void }) {
    const settings = useSyncExternalStore(overlaySettings.subscribe, overlaySettings.get, overlaySettings.get);
    const snapshot = useSettingsSnapshot();
    const [markers, setMarkers] = useState(tileMarkerCount);
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    useEffect(() => setMarkers(tileMarkerCount()), [snapshot]);
    return (
        <Modal open style={{ position: "fixed" }} onClick={(event) => event.currentTarget === event.target && onClose()}>
            <RuneScapePanel className="ovl-panel">
                <h2 className="tab-keys-title">Overlays</h2>
                <fieldset className="ovl-section">
                    <legend>Ticks and prayer</legend>
                    <div className={`ovl-row${settings.metronome ? " on" : ""}`} title="Tick counter in the corner of the game view">
                        <Switch on={settings.metronome} label="Tick counter" onChange={(on) => overlaySettings.set({ metronome: on })} />
                        <span onClick={() => overlaySettings.set({ metronome: !settings.metronome })}>Tick counter</span>
                        <select
                            className="ovl-select"
                            value={settings.metronomeCycle}
                            disabled={!settings.metronome}
                            title="Ticks in one cycle"
                            onChange={(event) => overlaySettings.set({ metronomeCycle: Number(event.currentTarget.value) })}
                        >
                            {METRONOME_CYCLES.map((cycle) => (
                                <option key={cycle} value={cycle}>
                                    {cycle} {cycle === 1 ? "tick" : "ticks"}
                                </option>
                            ))}
                        </select>
                    </div>
                    <Toggle flag="metronomeSound" label="Tick sound" hint="A click on every game tick" />
                    <Toggle flag="prayerStrip" label="Prayer flick counter" hint="Strip of the last 20 ticks: your overhead on each, and every attack checked against it" />
                    <Toggle flag="offPrayerMarkers" label="Off-prayer markers" hint="Flash the prayer an attack needed when you weren't on it" />
                    <Toggle flag="fightTimer" label="Fight timer" />
                </fieldset>
                <fieldset className="ovl-section">
                    <legend>Tile indicators</legend>
                    <TileToggle setting="entityIndicator" label="NPC tiles" hint="Outline the tiles every NPC stands on" />
                    <TileToggle setting="trueTile" label="True tile" hint="The tile the game has you (and NPCs) on, ahead of the walk animation" />
                    <TileToggle setting="hoveredTile" label="Hovered tile" hint="The tile under the mouse" />
                    <TileToggle setting="targetTile" label="Destination tile" hint="Where you clicked to walk" />
                    <label className="ovl-row" title="Colour of saved tile markers">
                        <span className="ovl-spacer" />
                        <span>Tile markers</span>
                        <input type="color" className="ovl-colour" value={snapshot.tileMarkerColor} onChange={(event) => {
                                const colour = event.currentTarget.value;
                                Settings.set({ tileMarkerColor: colour });
                                TileMarker.onSetColor(colour);
                            }} />
                    </label>
                    <p className="tab-keys-note">
                        Right-click a tile and pick Mark / Unmark Tile. Markers are saved for this fight only.
                    </p>
                    <RuneScapeButton
                        type="button"
                        disabled={markers === 0}
                        onClick={() => {
                            clearTileMarkers();
                            setMarkers(0);
                        }}
                    >
                        Clear {markers} {markers === 1 ? "marker" : "markers"}
                    </RuneScapeButton>
                </fieldset>
                <p className="tab-keys-note">Saved in this browser for every boss.</p>
                <RuneScapeButton type="button" onClick={onClose}>Close</RuneScapeButton>
            </RuneScapePanel>
        </Modal>
    );
}
