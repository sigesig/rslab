import React from "react";
import { RuneScapeButton } from "osrs-sdk-react";
import { bossSim } from "../../site/bossSim";
import { usePoll, setParam } from "../../boss-kit/hooks";
import { FightCavesRegion } from "./FightCavesRegion";
import { JAD_WAVE, ROTATIONS, SPAWN_CYCLE, ROTATION_STARTS, WAVES, waveSpawns } from "./caves";
import { caveLoadouts } from "./loadouts";

const PRACTICE_WAVES = [1, 15, 31, 62, JAD_WAVE];

const intParam = (params: URLSearchParams, key: string, min: number, max: number) => {
    const value = Number(params.get(key));
    return Number.isInteger(value) && value >= min && value <= max ? value : undefined;
};

const POINT_NAMES = { NW: "north-west", C: "centre", SE: "south-east", S: "south", SW: "south-west" } as const;

function Panel({ region }: { region: FightCavesRegion }) {
    usePoll(300);
    const controller = region.controller;
    const run = controller?.run;
    const wave = run?.wave ?? region.startWave;
    const jadPoint = SPAWN_CYCLE[(ROTATION_STARTS[region.rotation - 1] + JAD_WAVE - 1) % SPAWN_CYCLE.length];
    const next = wave < WAVES ? waveSpawns(region.rotation, wave + 1) : [];
    const jad = controller?.jad;
    return (
        <div style={{ fontSize: 13 }}>
            <p style={{ color: "#ff981f", margin: "2px 0" }}>Wave</p>
            <p style={{ color: "#ffffff", margin: "2px 0" }}>
                {run?.won ? "Complete" : `${wave} / ${WAVES}`}
                {run && run.countdown > 0 && !run.won ? ` (in ${run.countdown})` : ""}
                {controller && run && run.countdown < 0 ? ` · ${controller.alive} left` : ""}
            </p>
            <p style={{ color: "#ff981f", margin: "6px 0 2px" }}>Rotation {region.rotation}</p>
            <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Jad spawns {POINT_NAMES[jadPoint]} (where wave 3's Tz-Kek did).</p>
            {next.length ? (
                <p style={{ color: "#9f9f9f", margin: "2px 0" }}>
                    Next: {next.map((s) => `${s.kind === "kek" ? "45" : s.kind === "kih" ? "22" : s.kind === "xil" ? "90" : s.kind === "mejkot" ? "180" : s.kind === "ketzek" ? "360" : "Jad"} ${s.point}`).join(", ")}
                </p>
            ) : null}
            {jad ? (
                <p style={{ color: "#ffffff", margin: "6px 0 2px" }}>
                    Jad {jad.npc.hp} / {jad.npc.maxHp} · healers {controller.healersUp}
                </p>
            ) : null}
            <p style={{ color: "#ff981f", margin: "8px 0 2px" }}>Start at wave</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {PRACTICE_WAVES.map((w) => (
                    <RuneScapeButton key={w} type="button" disabled={region.startWave === w} onClick={() => setParam("wave", w === 1 ? null : String(w))}>
                        {w === JAD_WAVE ? "Jad" : w}
                    </RuneScapeButton>
                ))}
            </div>
            <p style={{ color: "#ff981f", margin: "8px 0 2px" }}>Rotation</p>
            <select
                value={new URLSearchParams(window.location.search).get("rotation") ?? ""}
                onChange={(e) => setParam("rotation", e.target.value || null)}
                style={{ width: "100%" }}
            >
                <option value="">From the seed</option>
                {Array.from({ length: ROTATIONS }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                        Rotation {i + 1}
                    </option>
                ))}
            </select>
        </div>
    );
}

export default bossSim({
    create: (loadouts, params) =>
        new FightCavesRegion(
            loadouts ?? [caveLoadouts[0]],
            intParam(params, "wave", 1, WAVES) ?? 1,
            intParam(params, "rotation", 1, ROTATIONS),
            intParam(params, "seed", 0, 2 ** 32 - 1),
        ),
    loadouts: caveLoadouts,
    Panel,
    kills: (region) => region.controller?.run.won ? 1 : 0,
});
