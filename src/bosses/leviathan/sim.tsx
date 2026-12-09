import React from "react";
import { RuneScapeButton } from "osrs-sdk-react";
import { bossSim } from "../../site/bossSim";
import { setParam, usePoll } from "../../boss-kit/hooks";
import { LEVIATHAN_LOADOUTS, LeviathanRegion } from "./LeviathanRegion";
import { DamageSource, LeviathanMode, MODES, VOLLEYS } from "./leviathan";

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

function Panel({ region }: { region: LeviathanRegion }) {
    usePoll(300);
    const controller = region.controller;
    const fight = controller?.fight;
    const mode = region.mode;
    const rules = MODES[mode];
    const hp = fight?.boss.hp ?? rules.hitpoints;
    const state = !fight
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
    const taken = fight ? SOURCES.filter((s) => fight.taken[s.key] > 0) : [];
    return (
        <div style={{ fontSize: 13 }}>
            <p style={{ color: "#ff981f", margin: "2px 0" }}>Mode</p>
            <RuneScapeButton type="button" disabled={mode === "normal"} onClick={() => setParam("mode", null)}>Post-quest</RuneScapeButton>
            <RuneScapeButton type="button" disabled={mode === "awakened"} onClick={() => setParam("mode", "awakened")}>Awakened</RuneScapeButton>
            <p style={{ color: "#ffffff", margin: "6px 0 2px" }}>
                {hp} / {rules.hitpoints} hp
            </p>
            <p style={{ color: fight?.stunned || fight?.phase === "enraged" ? "#ffff00" : "#ffffff", margin: "2px 0" }}>{state}</p>
            {fight && fight.started && !fight.dead && fight.nextSpecial && !fight.special ? (
                <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Next special: {fight.nextSpecial === "lightning" ? "Lightning Barrage" : "Smoke Blast"}</p>
            ) : null}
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
    sourceNames: Object.fromEntries(SOURCES.map((s) => [s.key, s.label])),
    kills: (region) => region.controller?.fight.dead ? 1 : 0,
});
