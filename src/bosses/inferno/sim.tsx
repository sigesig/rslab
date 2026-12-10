import React from "react";
import { RuneScapeButton } from "osrs-sdk-react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { setParam, usePoll } from "../../boss-kit/hooks";
import { InfernoRegion, formatTicks } from "./InfernoRegion";
import { InfernoSettings } from "./InfernoSettings";
import { INFERNO_LOADOUTS } from "./loadouts";
import { JAD_WAVE, REGULAR_WAVES, ZUK_WAVE, decodeSpawns, waveName } from "./waves";
import type { ShieldDirection } from "./ZukShield";

/** Wave and its timer over the game view; on Zuk, the set timer and his hitpoints. */
function Hud({ region }: { region: InfernoRegion }) {
    usePoll(150);
    const zuk = region.wave === ZUK_WAVE ? region.zuk : undefined;
    return (
        <div style={{ position: "absolute", left: 10, bottom: 90, color: "white", font: "20px Stats_12", textShadow: "1px 1px 0 black", pointerEvents: "none", zIndex: 1 }}>
            <div>
                Wave {region.wave} · {formatTicks(region.waveTicks)}
            </div>
            {zuk ? (
                <div style={{ color: "#ff981f", fontSize: 16 }}>
                    Set timer {zuk.timerPaused ? "paused" : formatTicks(Math.max(0, zuk.setTimer))} · Zuk {zuk.currentStats.hitpoint} / 1200
                </div>
            ) : null}
            {region.won ? <div style={{ color: "#00ff00", fontSize: 16 }}>Inferno complete!</div> : null}
        </div>
    );
}

const PRACTICE = [1, 18, 35, 50, 60, 66, JAD_WAVE, 68, ZUK_WAVE];
const PILLARS: { key: "south" | "west" | "north"; text: string }[] = [
    { key: "north", text: "North" },
    { key: "west", text: "West" },
    { key: "south", text: "South" },
];
const SHIELDS: ShieldDirection[] = ["random", "west", "east"];

/** The wave, what's in it and what comes next. */
function live(region: InfernoRegion): LiveInfo | null {
    return {
        title: `Wave ${region.wave} / ${ZUK_WAVE}`,
        alert: region.won ? "Inferno complete!" : undefined,
        next: region.wave < REGULAR_WAVES ? `${waveName(region.wave)}. Next: ${waveName(region.wave + 1)}` : waveName(region.wave),
    };
}

function Panel({ region }: { region: InfernoRegion }) {
    usePoll(300);
    const total = region.splits.reduce((sum, split) => sum + split.ticks, 0);
    const share = () => {
        const url = new URL(window.location.href);
        for (const [key, value] of new URLSearchParams(region.shareQuery())) url.searchParams.set(key, value);
        if (region.wave > REGULAR_WAVES) url.searchParams.delete("spawns");
        void navigator.clipboard?.writeText(url.href);
    };
    return (
        <div style={{ fontSize: 13 }}>
            {region.splits.length ? (
                <p style={{ color: "#9f9f9f", margin: "6px 0 2px" }}>
                    {region.splits.length} waves, {formatTicks(total)}. Last: {region.splits.slice(-5).map((split) => `${split.wave} ${formatTicks(split.ticks)}`).join(", ")}
                </p>
            ) : null}
            <RuneScapeButton type="button" onClick={share}>Copy link to this wave</RuneScapeButton>
            <label style={{ display: "block", fontSize: 13, marginTop: 4 }}>
                <input type="checkbox" defaultChecked={InfernoSettings.spawnIndicators} onChange={(event) => region.setSpawnIndicators(event.currentTarget.checked)} /> Show spawn tiles
            </label>
            <p style={{ color: "#ff981f", margin: "8px 0 2px" }}>Start at wave</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {PRACTICE.map((wave) => (
                    <RuneScapeButton
                        key={wave}
                        type="button"
                        disabled={region.options.wave === wave}
                        onClick={() => {
                            setParam("spawns", null);
                            setParam("wave", wave === 1 ? null : String(wave));
                        }}
                    >
                        {wave === ZUK_WAVE ? "Zuk" : wave === JAD_WAVE ? "Jad" : wave}
                    </RuneScapeButton>
                ))}
            </div>
            <p style={{ color: "#ff981f", margin: "8px 0 2px" }}>Pillars</p>
            {PILLARS.map(({ key, text }) => (
                <label key={key} style={{ display: "inline-block", marginRight: 8 }}>
                    <input
                        type="checkbox"
                        checked={region.options.pillars[key]}
                        onChange={(event) => {
                            const pillars = { ...region.options.pillars, [key]: event.currentTarget.checked };
                            const value = PILLARS.filter((p) => pillars[p.key]).map((p) => p.key[0]).join("");
                            setParam("pillars", value === "nws" ? null : value || "none");
                        }}
                    />{" "}
                    {text}
                </label>
            ))}
            <p style={{ color: "#ff981f", margin: "8px 0 2px" }}>Zuk's shield starts moving</p>
            <div style={{ display: "flex", gap: 4 }}>
                {SHIELDS.map((dir) => (
                    <RuneScapeButton key={dir} type="button" disabled={region.options.shield === dir} onClick={() => setParam("shield", dir === "random" ? null : dir)}>
                        {dir === "random" ? "Random" : dir === "west" ? "West" : "East"}
                    </RuneScapeButton>
                ))}
            </div>
            <p style={{ color: "#9f9f9f", margin: "6px 0 0" }}>Right-click Zuk to skip to the Jad or healer phase.</p>
            <p style={{ color: "#9f9f9f", margin: "8px 0 0", fontSize: 11 }}>
                Waves, monsters and Zuk ported from the OldSchoolSDK infernotrainer (GPL-3).
            </p>
        </div>
    );
}

const intParam = (params: URLSearchParams, key: string, min: number, max: number) => {
    const value = Number(params.get(key));
    return Number.isInteger(value) && value >= min && value <= max ? value : undefined;
};

function pillarsParam(value: string | null) {
    if (!value) return { north: true, west: true, south: true };
    return { north: value.includes("n"), west: value.includes("w"), south: value.includes("s") };
}

function shieldParam(value: string | null): ShieldDirection {
    return value === "west" || value === "east" ? value : "random";
}

export default bossSim({
    create: (loadouts, params) => {
        InfernoSettings.readFromStorage();
        const wave = intParam(params, "wave", 1, ZUK_WAVE) ?? 1;
        return new InfernoRegion(loadouts ?? INFERNO_LOADOUTS, {
            wave,
            pillars: pillarsParam(params.get("pillars")),
            shield: shieldParam(params.get("shield")),
            spawns: wave <= REGULAR_WAVES ? decodeSpawns(params.get("spawns")) : undefined,
        });
    },
    loadouts: INFERNO_LOADOUTS,
    kills: (region) => (region.won ? 1 : 0),
    Panel,
    live,
    Overlay: Hud,
    deathNotes: (region) => [
        `You fell on wave ${region.wave}${region.wave > REGULAR_WAVES ? ` (${waveName(region.wave)})` : ""}.`,
        region.splits.length ? `${region.splits.length} waves cleared in ${formatTicks(region.splits.reduce((sum, s) => sum + s.ticks, 0))}.` : "",
    ].filter(Boolean),
});
