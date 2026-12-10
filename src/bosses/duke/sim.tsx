import React from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { usePoll } from "../../boss-kit/hooks";
import { DT2_MODE, choiceValue, startChoice } from "../../site/practice/choices";
import { ModelStrip, spriteNamed } from "../../boss-kit/ModelStrip";
import SPRITES from "./sprites.json";
import { DUKE_LOADOUTS, DukeRegion } from "./DukeRegion";
import { DamageSource, DukeMode, MODES } from "./duke";

const modeOf = (params: URLSearchParams): DukeMode => (params.get("mode") === "awakened" ? "awakened" : "normal");

/** Brewing the poison first is the real start; the others wake him at once (old links said ?awake=1). */
const START = startChoice(
    [
        { value: "prep", label: "Brew poison" },
        { value: "fight", label: "Skip to fight" },
        { value: "enrage", label: "Near enrage" },
    ],
    { read: (params) => (params.get("awake") === "1" ? "fight" : null), keys: ["awake"] },
);
const skipsPrep = (params: URLSearchParams) => choiceValue(START, params) !== "prep";

const SOURCES: { key: DamageSource; label: string }[] = [
    { key: "vent", label: "Vents (prep)" },
    { key: "ice", label: "Falling ice" },
    { key: "extremity", label: "Extremities" },
    { key: "chip", label: "Icicles (chip)" },
    { key: "slam", label: "Slam" },
    { key: "magic", label: "Magic" },
    { key: "gaze", label: "Freezing Gaze" },
    { key: "gas", label: "Gas flares" },
    { key: "bile", label: "Bile" },
    { key: "orb", label: "Orbs" },
];

/** The game's gaze glow: hpbar_hud colour 0x4243A1 brought in to transparency 150 over 120 client ticks. */
const GLOW = "rgba(66, 67, 161, 0.41)";
const GLOW_IN_MS = 2400;
const EYE = spriteNamed(SPRITES, "duke-gaze-eye");

/** Freezing Gaze: the duke_sight overlay (his eye over the whole view) and the blue screen glow, until it resolves. */
function Gaze({ region }: { region: DukeRegion }) {
    usePoll(100);
    const gaze = region.controller?.fight.gaze;
    if (!gaze || gaze.resolved) return null;
    return (
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
            <div
                style={{
                    position: "absolute",
                    inset: 0,
                    background: `radial-gradient(ellipse at center, rgba(66, 67, 161, 0) 45%, ${GLOW} 100%)`,
                    animation: `boss-kit-fade-in ${GLOW_IN_MS}ms linear`,
                }}
            />
            <ModelStrip
                sprite={EYE}
                fadeInMs={GLOW_IN_MS}
                style={{ position: "absolute", left: "50%", top: "50%", width: "min(100%, 160vh)", aspectRatio: "1", transform: "translate(-50%, -50%)" }}
            />
        </div>
    );
}

const PREP_LABELS = [
    ["arder", "Arder mushrooms"],
    ["musca", "Musca mushrooms"],
    ["arderPowder", "Arder powder"],
    ["muscaPowder", "Musca powder"],
    ["salt", "Salax salt"],
    ["poison", "Poisons"],
] as const;

type Fight = NonNullable<DukeRegion["controller"]>["fight"];

/** What the fight is doing now, in words. */
function stateOf(fight: Fight | undefined): string {
    return !fight
    ? ""
    : fight.phase === "asleep"
      ? `Asleep: feed him ${fight.feedsNeeded} more poison${fight.feedsNeeded === 1 ? "" : "s"}`
      : fight.phase === "waking"
        ? "Waking up..."
        : fight.phase === "dying"
          ? "Dead: he falls back asleep soon"
          : fight.gaze && !fight.gaze.resolved
            ? "Freezing Gaze: get behind a pillar!"
            : fight.enraged
              ? "Enraged: attacks every 4 ticks"
              : "Fight";
}

/** The poison meter while he sleeps, then his hitpoints, with the gaze and the enrage as alerts. */
function live(region: DukeRegion): LiveInfo | null {
    const fight = region.controller?.fight;
    if (!fight) return null;
    const rules = MODES[region.mode];
    const asleep = fight.phase === "asleep";
    return {
        title: asleep ? "Asleep" : fight.phase === "waking" ? "Waking up" : fight.dead ? "Dead" : fight.enraged ? "Enraged" : "Fighting",
        hp: asleep ? { now: fight.meter, max: rules.meter, label: "Poison " } : { now: fight.boss.hp, max: rules.hitpoints },
        alert: fight.dead ? undefined : stateOf(fight),
    };
}

function Panel({ region }: { region: DukeRegion }) {
    usePoll(300);
    const controller = region.controller;
    const fight = controller?.fight;
    const taken = fight ? SOURCES.filter((s) => fight.taken[s.key] > 0) : [];
    return (
        <div style={{ fontSize: 13 }}>
            {fight && fight.phase === "asleep" ? (
                <>
                    {PREP_LABELS.filter(([key]) => fight.stock[key] > 0).map(([key, label]) => (
                        <p key={key} style={{ color: "#9f9f9f", margin: "0 0 0 8px" }}>
                            {label}: {fight.stock[key]}
                        </p>
                    ))}
                    {fight.vats.map((vat, i) => (
                        <p key={i} style={{ color: vat.stage === "ready" ? "#00ff00" : "#9f9f9f", margin: "0 0 0 8px" }}>
                            {i === 0 ? "West" : "East"} vat:{" "}
                            {vat.stage === "ready"
                                ? "ready"
                                : vat.stage === "fermenting"
                                  ? `fermenting (${fight.fermentLeft(i)})`
                                  : `${vat.arderPowder}/${vat.muscaPowder}/${vat.salt} of 6`}
                        </p>
                    ))}
                </>
            ) : null}
            {controller && controller.killSeconds > 0 ? (
                <p style={{ color: "#ffffff", margin: "2px 0" }}>
                    {fight?.dead ? "Kill" : "Time"} {formatSeconds(controller.killSeconds)}
                </p>
            ) : null}
            {fight && fight.kills > 0 ? <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Kills: {fight.kills}</p> : null}
            {fight && fight.gazes > 0 ? (
                <p style={{ color: "#9f9f9f", margin: "2px 0" }}>
                    Gazes dodged {fight.gazesDodged} / {fight.gazes}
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
    create: (loadouts, params) => new DukeRegion(loadouts ?? DUKE_LOADOUTS(), modeOf(params), skipsPrep(params)),
    loadouts: DUKE_LOADOUTS(),
    Panel,
    live,
    phaseNow: (region) => {
        const fight = region.controller?.fight;
        return !fight || fight.phase === "asleep" ? null : fight.enraged ? "enrage" : "fight";
    },
    Overlay: Gaze,
    sourceNames: Object.fromEntries(SOURCES.map((s) => [s.key, s.label])),
    kills: (region) => region.controller?.fight.kills ?? 0,
    setup: [DT2_MODE, START],
    applyStart: (region, start) => {
        const fight = region.controller?.fight;
        if (start !== "enrage" || !fight || fight.phase !== "fight") return start !== "enrage";
        fight.boss.hp = fight.rules.enrageAt + 1;
        return true;
    },
});
