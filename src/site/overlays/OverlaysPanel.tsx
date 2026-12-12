import React, { useEffect, useState, useSyncExternalStore } from "react";
import { Settings, TileMarker } from "osrs-sdk";
import type { SettingsSnapshot } from "osrs-sdk";
import { RuneScapeButton, useSettingsSnapshot } from "osrs-sdk-react";
import { METRONOME_CYCLES, OverlaySettings } from "../../core/overlays";
import { clearTileMarkers, overlaySettings, tileMarkerCount } from "./settings";
import { IMPORT_PACK, simPacks, tilePacks, tilesHere } from "./tilePacks";

type Flag = { [K in keyof OverlaySettings]: OverlaySettings[K] extends boolean ? K : never }[keyof OverlaySettings];
type TileSetting = "entityIndicator" | "trueTile" | "hoveredTile" | "targetTile";

/** An On/Off switch that is lit green while on, so the state reads at a glance. */
export function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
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

/** Curated tile packs for this fight and the player's own RuneLite import, each off until switched on. */
function TilePacks() {
    useSyncExternalStore(tilePacks.subscribe, tilePacks.version, tilePacks.version);
    const [pasting, setPasting] = useState(false);
    const [text, setText] = useState("");
    const [note, setNote] = useState("");
    const packs = simPacks();
    return (
        <fieldset className="ovl-section">
            <legend>Tile packs</legend>
            {packs.length === 0 ? <p className="tab-keys-note">No community pack for this fight yet. Paste your own below.</p> : null}
            {packs.map((pack) => {
                const on = tilePacks.isOn(pack.id);
                const here = tilesHere(pack);
                return (
                    <div key={pack.id} className={`ovl-row ovl-pack${on ? " on" : ""}`} title={pack.hint}>
                        <Switch on={on} label={pack.name} onChange={(next) => tilePacks.set(pack.id, next)} />
                        <span onClick={() => tilePacks.set(pack.id, !on)}>
                            {pack.name}
                            <small className="ovl-pack-hint">{pack.hint}</small>
                            {on && !here && pack.where ? <small className="ovl-pack-hint">Its tiles are {pack.where}, not here.</small> : null}
                            {pack.source ? (
                                <a className="ovl-pack-source" href={pack.source.url} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()}>
                                    {pack.source.label}
                                </a>
                            ) : null}
                        </span>
                        <span className="ovl-pack-count" title={here ? "Tiles of this pack in this fight" : "None of its tiles are in this room or floor"}>
                            {here}
                        </span>
                    </div>
                );
            })}
            {pasting ? (
                <>
                    <textarea
                        className="ovl-import"
                        rows={4}
                        placeholder='[{"regionId":9007,"regionX":28,"regionY":61,"z":0,"color":"#FFFFFF00"}]'
                        value={text}
                        onChange={(event) => setText(event.currentTarget.value)}
                    />
                    <div className="ovl-buttons">
                        <RuneScapeButton
                            type="button"
                            disabled={!text.trim()}
                            onClick={() => {
                                const count = tilePacks.importMarkers(text);
                                setNote(count ? `Read ${count} ${count === 1 ? "marker" : "markers"}.` : "That isn't a Ground Markers export.");
                                if (count) {
                                    setText("");
                                    setPasting(false);
                                }
                            }}
                        >
                            Add
                        </RuneScapeButton>
                        <RuneScapeButton type="button" onClick={() => setPasting(false)}>
                            Cancel
                        </RuneScapeButton>
                    </div>
                </>
            ) : (
                <div className="ovl-buttons">
                    <RuneScapeButton type="button" onClick={() => setPasting(true)}>
                        Paste RuneLite markers
                    </RuneScapeButton>
                    {packs.some((pack) => pack.id === IMPORT_PACK) ? (
                        <RuneScapeButton type="button" onClick={() => tilePacks.removeImport()}>
                            Remove pasted
                        </RuneScapeButton>
                    ) : null}
                </div>
            )}
            <p className="tab-keys-note">
                {note ? `${note} ` : ""}Packs sit on top of your own markers and never change them. Paste uses RuneLite's World Map orb, Export Ground Markers.
            </p>
        </fieldset>
    );
}

/** Every overlay switch: ticks and prayer, tile indicators, tile packs, the FPS meter. */
export function OverlaysBody() {
    const settings = useSyncExternalStore(overlaySettings.subscribe, overlaySettings.get, overlaySettings.get);
    const snapshot = useSettingsSnapshot();
    const [markers, setMarkers] = useState(tileMarkerCount);
    useEffect(() => setMarkers(tileMarkerCount()), [snapshot]);
    return (
        <>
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
                <TilePacks />
                <fieldset className="ovl-section">
                    <legend>Screen</legend>
                    <Toggle flag="fpsMeter" label="FPS meter" hint="Frames per second in the top-left corner" />
                </fieldset>
                <p className="tab-keys-note">Saved in this browser for every boss.</p>
        </>
    );
}
