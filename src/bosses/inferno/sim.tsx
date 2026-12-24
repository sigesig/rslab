import React from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { ChoiceButton, CopyLinkButton, Heading, PickGrid } from "../../site/ui";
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
        return url.href;
    };
    return (
        <div style={{ fontSize: 13 }}>
            {region.splits.length ? (
                <p style={{ color: "#9f9f9f", margin: "6px 0 2px" }}>
                    {region.splits.length} waves, {formatTicks(total)}. Last: {region.splits.slice(-5).map((split) => `${split.wave} ${formatTicks(split.ticks)}`).join(", ")}
                </p>
            ) : null}
            <CopyLinkButton url={share}>Copy link to this wave</CopyLinkButton>
            <ChoiceButton on={InfernoSettings.spawnIndicators} onClick={() => region.setSpawnIndicators(!InfernoSettings.spawnIndicators)}>
                Show spawn tiles
            </ChoiceButton>
            <Heading>Start at wave</Heading>
            <PickGrid
                value={region.options.wave}
                options={PRACTICE.map((wave) => ({ value: wave, label: wave === ZUK_WAVE ? "Zuk" : wave === JAD_WAVE ? "Jad" : String(wave) }))}
                onPick={(wave) => {
                    setParam("spawns", null);
                    setParam("wave", wave === 1 ? null : String(wave));
                }}
            />
            <Heading>Pillars standing</Heading>
            <div className="room-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
                {PILLARS.map(({ key, text }) => (
                    <ChoiceButton
                        key={key}
                        on={region.options.pillars[key]}
                        onClick={() => {
                            const pillars = { ...region.options.pillars, [key]: !region.options.pillars[key] };
                            const value = PILLARS.filter((p) => pillars[p.key]).map((p) => p.key[0]).join("");
                            setParam("pillars", value === "nws" ? null : value || "none");
                        }}
                    >
                        {text}
                    </ChoiceButton>
                ))}
            </div>
            <Heading>Zuk's shield starts moving</Heading>
            <PickGrid
                value={region.options.shield}
                options={SHIELDS.map((dir) => ({ value: dir, label: dir === "random" ? "Random" : dir === "west" ? "West" : "East" }))}
                onPick={(dir) => setParam("shield", dir === "random" ? null : dir)}
            />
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
    variant: () => {
        const wave = intParam(new URLSearchParams(window.location.search), "wave", 1, ZUK_WAVE) ?? 1;
        return wave === 1 ? "" : `From wave ${wave}`;
    },
    Panel,
    live,
    Overlay: Hud,
    deathNotes: (region) => [
        `You fell on wave ${region.wave}${region.wave > REGULAR_WAVES ? ` (${waveName(region.wave)})` : ""}.`,
        region.splits.length ? `${region.splits.length} waves cleared in ${formatTicks(region.splits.reduce((sum, s) => sum + s.ticks, 0))}.` : "",
    ].filter(Boolean),
});
