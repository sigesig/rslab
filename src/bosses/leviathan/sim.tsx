import React from "react";
import { bossSim } from "../../site/bossSim";

import type { LiveInfo } from "../../site/LiveCard";
import { usePoll } from "../../boss-kit/hooks";
import { DT2_MODE, startChoice } from "../../site/practice/choices";
import { LEVIATHAN_LOADOUTS, LeviathanRegion } from "./LeviathanRegion";
import { DamageSource, ENRAGE_FRACTION, LeviathanMode, MODES, VOLLEYS } from "./leviathan";
import { Volleys } from "./drillRuns";

const modeOf = (params: URLSearchParams): LeviathanMode => (params.get("mode") === "awakened" ? "awakened" : "normal");

const SOURCES: { key: DamageSource; label: string }[] = [
    { key: "orb", label: "Orbs" },
    { key: "debris", label: "Rocks" },
    { key: "bite", label: "Bite" },
    { key: "lightning", label: "Lightning" },
    { key: "smoke", label: "Smoke blast" },
    { key: "tornado", label: "Tornado" },
    { key: "chip", label: "Roar (chip)" },
];

type Fight = NonNullable<LeviathanRegion["controller"]>["fight"];

/** What the fight is doing now, in words. */
function stateOf(fight: Fight | undefined): string {
    return !fight
    ? ""
    : fight.dead
      ? "Dead"
      : fight.phase === "submerged"
        ? "Rising..."
        : fight.phase === "enraged"
          ? fight.inAura()
              ? "Enraged: you're in the pathfinder's aura"
              : "Enraged: get in the pathfinder's aura!"
          : fight.stunned
            ? fight.behind()
                ? "Stunned: hit its weak spot now"
                : "Stunned: run round to its back"
            : fight.special === "lightning"
              ? "Lightning Barrage: keep ahead of the beam"
              : fight.special === "smoke"
                ? "Smoke Blast: keep moving, then hide behind rubble"
                : `Volley ${fight.stage + 1} of ${VOLLEYS.length}`;
}

/** Hitpoints, what it's doing (an alert when there's something to do) and its next special. */
function live(region: LeviathanRegion): LiveInfo | null {
    const fight = region.controller?.fight;
    if (!fight) return null;
    const rules = MODES[region.mode];
    return {
        title: fight.phase === "enraged" ? "Enraged" : fight.phase === "fight" ? "Fighting" : fight.phase === "dead" ? "Dead" : "Rising",
        hp: { now: fight.boss.hp, max: rules.hitpoints },
        alert: fight.dead ? undefined : stateOf(fight),
        next: fight.started && !fight.dead && fight.nextSpecial && !fight.special ? `Next special: ${fight.nextSpecial === "lightning" ? "Lightning Barrage" : "Smoke Blast"}` : undefined,
    };
}

function Panel({ region }: { region: LeviathanRegion }) {
    usePoll(300);
    const controller = region.controller;
    const fight = controller?.fight;
    const taken = fight ? SOURCES.filter((s) => fight.taken[s.key] > 0) : [];
    return (
        <div style={{ fontSize: 13 }}>
            {controller && controller.killSeconds > 0 ? (
                <p style={{ color: "#ffffff", margin: "2px 0" }}>
                    {fight?.dead ? "Kill" : "Time"} {formatSeconds(controller.killSeconds)}
                </p>
            ) : null}
            {fight && fight.orbsBlocked + fight.orbsLanded > 0 ? (
                <p style={{ color: "#9f9f9f", margin: "2px 0" }}>
                    Orbs prayed {fight.orbsBlocked} / {fight.orbsBlocked + fight.orbsLanded}
                </p>
            ) : null}
            {fight && fight.started ? (
                <p style={{ color: fight.perfect ? "#00ff00" : "#ff0000", margin: "6px 0 2px" }}>{fight.perfect ? "Perfect kill so far" : "Not a perfect kill"}</p>
            ) : null}
            {taken.map((s) => (
                <p key={s.key} style={{ color: "#9f9f9f", margin: "0 0 0 8px" }}>
                    {s.label}: {fight!.taken[s.key]}
                </p>
            ))}
        </div>
    );
}

function formatSeconds(s: number) {
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

export default bossSim({
    create: (loadouts, params) => new LeviathanRegion(loadouts ?? [LEVIATHAN_LOADOUTS[0]], modeOf(params)),
    loadouts: LEVIATHAN_LOADOUTS,
    Panel,
    phaseNow: (region) => (region.controller?.fight.phase === "enraged" ? "enrage" : null),
    live,
    drills: { volleys: (region) => new Volleys(region.controller!.fight) },
    sourceNames: Object.fromEntries(SOURCES.map((s) => [s.key, s.label])),
    kills: (region) => region.controller?.fight.dead ? 1 : 0,
    setup: [
        DT2_MODE,
        startChoice([
            { value: "start", label: "Full hitpoints" },
            { value: "enrage", label: "Near enrage" },
        ]),
    ],
    /** Near enrage: once it has risen, one hitpoint above a fifth, so the next hit enrages it. */
    applyStart: (region) => {
        const fight = region.controller?.fight;
        if (!fight || fight.phase !== "fight") return false;
        fight.boss.hp = Math.floor(fight.boss.maxHp * ENRAGE_FRACTION) + 1;
        return true;
    },
});
