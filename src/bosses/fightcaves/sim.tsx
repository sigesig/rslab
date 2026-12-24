import React from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { SetupChoice } from "../../site/practice/choices";
import { usePoll, setParam } from "../../boss-kit/hooks";
import { FightCavesRegion } from "./FightCavesRegion";
import { JAD_WAVE, ROTATIONS, SPAWN_CYCLE, ROTATION_STARTS, WAVES, waveSpawns } from "./caves";
import { caveLoadouts } from "./loadouts";
import { PrayerDrill, refill } from "../../core/drills";

/** Jad already below half health with his four healers out. */
const HEALERS_START = "healers";

const START: SetupChoice = {
    param: "wave",
    label: "Start at wave",
    start: true,
    options: [
        ...[1, 15, 31, 62, JAD_WAVE].map((wave) => ({ value: String(wave), label: wave === JAD_WAVE ? "Jad" : String(wave) })),
        { value: HEALERS_START, label: "Jad healers" },
    ],
};

const intParam = (params: URLSearchParams, key: string, min: number, max: number) => {
    const value = Number(params.get(key));
    return Number.isInteger(value) && value >= min && value <= max ? value : undefined;
};

const POINT_NAMES = { NW: "north-west", C: "centre", SE: "south-east", S: "south", SW: "south-west" } as const;

function Panel({ region }: { region: FightCavesRegion }) {
    usePoll(300);
    const jadPoint = SPAWN_CYCLE[(ROTATION_STARTS[region.rotation - 1] + JAD_WAVE - 1) % SPAWN_CYCLE.length];
    return (
        <div style={{ fontSize: 13 }}>
            <label className="panel-select">
                <span>Rotation</span>
                <select value={new URLSearchParams(window.location.search).get("rotation") ?? ""} onChange={(e) => setParam("rotation", e.target.value || null)}>
                    <option value="">From the seed</option>
                    {Array.from({ length: ROTATIONS }, (_, i) => (
                        <option key={i + 1} value={i + 1}>
                            Rotation {i + 1}
                        </option>
                    ))}
                </select>
            </label>
            <p style={{ color: "#ff981f", margin: "6px 0 2px" }}>Rotation {region.rotation}</p>
            <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Jad spawns {POINT_NAMES[jadPoint]} (where wave 3's Tz-Kek did).</p>
        </div>
    );
}

const LEVELS = { kek: "45", kih: "22", xil: "90", mejkot: "180", ketzek: "360", jad: "Jad" } as const;

/** The wave, how many are left in it, and what the next one brings; Jad's hitpoints once he's up. */
function live(region: FightCavesRegion): LiveInfo | null {
    const controller = region.controller;
    const run = controller?.run;
    if (!controller || !run) return null;
    const wave = run.wave;
    const next = wave < WAVES ? waveSpawns(region.rotation, wave + 1) : [];
    const jad = controller.jad;
    return {
        title: run.won ? "Complete" : `Wave ${wave} / ${WAVES}`,
        hp: jad ? { now: jad.npc.hp, max: jad.npc.maxHp, label: "Jad " } : undefined,
        alert: run.won ? undefined : run.countdown > 0 ? `Next wave in ${run.countdown}` : jad ? `Healers up: ${controller.healersUp}` : `${controller.alive} left`,
        next: next.length ? `Next: ${next.map((s) => `${LEVELS[s.kind as keyof typeof LEVELS] ?? s.kind} ${s.point}`).join(", ")}` : undefined,
    };
}

export default bossSim({
    create: (loadouts, params) =>
        new FightCavesRegion(
            loadouts ?? [caveLoadouts[0]],
            params.get("wave") === HEALERS_START ? JAD_WAVE : intParam(params, "wave", 1, WAVES) ?? 1,
            intParam(params, "rotation", 1, ROTATIONS),
            intParam(params, "seed", 0, 2 ** 32 - 1),
            params.get("wave") === HEALERS_START,
        ),
    loadouts: caveLoadouts,
    Panel,
    live,
    phaseNow: (region) => {
        const wave = region.controller?.run.wave;
        if (!wave) return null;
        const reached = START.options.filter((o) => Number(o.value) <= wave);
        return reached[reached.length - 1]?.value ?? null;
    },
    kills: (region) => region.controller?.run.won ? 1 : 0,
    setup: [START],
    drills: {
        jad: (region) => {
            const controller = region.controller!;
            controller.healersOn = false;
            return new PrayerDrill(() => controller.jad && refill(controller.jad.npc));
        },
    },
});
