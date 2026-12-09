import React, { useSyncExternalStore } from "react";
import { soundLevels, SoundLevels } from "./sound";

const CHANNELS: { key: keyof SoundLevels; label: string }[] = [
    { key: "effects", label: "Sound effects" },
    { key: "area", label: "Area sounds" },
];

/** Sidebar sliders for the two sound channels the game client has; 0 mutes one. */
export function SoundPanel() {
    const levels = useSyncExternalStore(soundLevels.subscribe, soundLevels.get, soundLevels.get);
    return (
        <div className="sound-panel">
            {CHANNELS.map(({ key, label }) => (
                <label key={key} className="sound-level" title={`${label}: ${levels[key]}%`}>
                    <span>{label}</span>
                    <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={levels[key]}
                        onChange={(event) => soundLevels.set({ ...levels, [key]: Number(event.currentTarget.value) })}
                    />
                </label>
            ))}
        </div>
    );
}
