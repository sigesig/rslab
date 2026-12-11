import React from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { usePoll } from "../../boss-kit/hooks";
import { DoomRegion } from "./DoomRegion";
import { DEEP_LEVEL, DoomFight, formatTicks } from "./doom";

const SOURCES: { key: keyof DoomFight["taken"]; label: string }[] = [
    { key: "orb", label: "Orbs" },
    { key: "tongue", label: "Tongue (melee)" },
    { key: "rock", label: "Rock throw" },
    { key: "beam", label: "Special Beam Cannon" },
    { key: "shockwave", label: "Shockwave" },
    { key: "larva", label: "Larvae" },
    { key: "acid", label: "Acid blood" },
    { key: "car", label: "Car phase" },
];

const DELVES = [1, 2, 3, 4, 5, 6, 7, 8, DEEP_LEVEL];
const delveLabel = (level: number) => (level >= DEEP_LEVEL ? "Delve 8+ (deep)" : `Delve ${level}`);
const levelOf = (params: URLSearchParams) => {
    const n = Number(params.get("delve") ?? "1");
    return DELVES.includes(n) ? n : 1;
};

/** What to do now, in words. */
function alertOf(fight: DoomFight): string | undefined {
    if (!fight.present) return fight.hole ? "Descend the burrow hole for the next delve" : "It's digging out...";
    if (fight.form === "shielded") return "Shielded: hit it with demonbane to stop the charge, kill the larvae";
    if (fight.form === "burrowed") return "Car phase: keep moving, hide behind a rock when it slams";
    if (fight.charge?.kind === "melee") return "Beam charging: hit it with melee now!";
    const slam = fight.slamIn;
    if (slam !== null) return `Shockwave in ${slam}: pop two volatile earth and stand in the earthen shield`;
    if (fight.larvae.some((l) => l.alive)) return "Larvae crawling to it: kill them";
    return undefined;
}

function live(region: DoomRegion): LiveInfo | null {
    const fight = region.controller?.fight;
    if (!fight) return null;
    const title = !fight.present
        ? `${delveLabel(fight.level)}: cleared`
        : `${delveLabel(fight.level)}: ${fight.form === "shielded" ? "Shielded" : fight.form === "burrowed" ? "Burrowed" : "Fighting"}`;
    return {
        title,
        colour: fight.form === "shielded" ? "#5f9fff" : undefined,
        hp: fight.present ? { ...fight.shownHp, ...(fight.form === "shielded" ? { label: "Shield ", fill: "#2f7dff" } : {}) } : undefined,
        alert: alertOf(fight),
        next: fight.charges > 0 ? `Demonic Charge: ${fight.charges} (larvae heal and hit harder)` : undefined,
        tip: fight.level < 3 ? "Orbs: magic or ranged, pray each as it lands" : fight.level < 5 ? "From delve 3: acid blood on every hit, a shield at 75%" : "From delve 5: the car phase after each shield",
    };
}

function Panel({ region }: { region: DoomRegion }) {
    usePoll(300);
    const controller = region.controller;
    const fight = controller?.fight;
    if (!fight) return null;
    const taken = SOURCES.filter((s) => fight.taken[s.key] > 0);
    return (
        <div style={{ fontSize: 13 }}>
            {controller.runSeconds > 0 ? (
                <p style={{ color: "#ffffff", margin: "2px 0" }}>
                    Run {formatTicks(Math.round(controller.runSeconds / 0.6))}, delves cleared {fight.delveTimes.length}
                </p>
            ) : null}
            {fight.delveTimes.map((ticks, i) => (
                <p key={i} style={{ color: "#9f9f9f", margin: "0 0 0 8px" }}>
                    {delveLabel(region.startLevel + i)}: {formatTicks(ticks)}
                </p>
            ))}
            {fight.orbsPrayed + fight.orbsLanded > 0 ? (
                <p style={{ color: "#9f9f9f", margin: "2px 0" }}>
                    Orbs prayed {fight.orbsPrayed} / {fight.orbsPrayed + fight.orbsLanded}
                </p>
            ) : null}
            {fight.punishes > 0 ? <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Melee punishes {fight.punishes}</p> : null}
            <p style={{ color: fight.charges > 0 ? "#ff3045" : "#9f9f9f", margin: "2px 0" }}>Demonic Charge {fight.charges}</p>
            {taken.map((s) => (
                <p key={s.key} style={{ color: "#9f9f9f", margin: "0 0 0 8px" }}>
                    {s.label}: {fight.taken[s.key]}
                </p>
            ))}
        </div>
    );
}

export default bossSim({
    create: (loadouts, params) => new DoomRegion(loadouts ?? [], levelOf(params)),
    loadouts: [],
    Panel,
    live,
    sourceNames: Object.fromEntries(SOURCES.map((s) => [s.key, s.label])),
    /** A delve run ends only in death (or a restart): each cleared delve is a step of one attempt, not a kill. */
    kills: () => 0,
    deathNotes: (region) => {
        const fight = region.controller?.fight;
        if (!fight) return [];
        const times = fight.delveTimes.map((ticks, i) => `${delveLabel(region.startLevel + i)}: ${formatTicks(ticks)}`);
        return [`You fell on ${delveLabel(fight.level).toLowerCase()} after clearing ${fight.delveTimes.length}.`, ...times];
    },
    setup: [
        {
            param: "delve",
            label: "Start at",
            options: DELVES.map((level) => ({ value: String(level), label: delveLabel(level) })),
            start: true,
        },
    ],
});
