import React from "react";
import { bossSim } from "../../site/bossSim";
import { usePoll } from "../../boss-kit/hooks";
import { DT2_MODE, choiceValue, startChoice } from "../../site/practice/choices";
import { WHISPERER_LOADOUTS, WhispererRegion } from "./WhispererRegion";
import { DamageSource, MODES, SANITY_MAX, WhispererMode } from "./whisperer";

const modeOf = (params: URLSearchParams): WhispererMode => (params.get("mode") === "awakened" ? "awakened" : "normal");

/** Disturbing the Odd Figure is the real start; old links skipped it with ?awake=1. */
const START = startChoice(
    [
        { value: "dormant", label: "Disturb the figure" },
        { value: "fight", label: "Skip to fight" },
        { value: "enrage", label: "Near enrage" },
    ],
    { read: (params) => (params.get("awake") === "1" ? "fight" : null), keys: ["awake"] },
);
/** Hitpoints "Near enrage" leaves her on: her next real hit takes her to the enrage. */
const NEAR_ENRAGE_HP = 10;

const SOURCES: { key: DamageSource; label: string }[] = [
    { key: "shot", label: "Volleys" },
    { key: "tentacle", label: "Tentacles" },
    { key: "melee", label: "Melee" },
    { key: "seed", label: "Seeds" },
    { key: "screech", label: "Screech" },
    { key: "siphon", label: "Soul Siphon" },
    { key: "insanity", label: "Insanity" },
];

const SPECIAL_NAMES = { seeds: "Corrupted Seeds", screech: "Screech", siphon: "Soul Siphon" } as const;

/** The in-game Sanity overlay (interface 834): ring orb with the DT2 icon, a thin-boxed bar and its percentage. */
const OVERLAY_WIDTH = 135;
const OVERLAY_HEIGHT = 50;
/** Below the frame-rate meter and the site's tick and prayer overlays, which hold the corner the game puts it in. */
const OVERLAY_TOP = 150;
const BAR_X = 39;
const BAR_W = OVERLAY_WIDTH - BAR_X - 3;
const BAR_H = OVERLAY_HEIGHT - 24;
const sprite = (name: string) => `model-sprites/whisperer-sanity-${name}.png`;

function Sanity({ region }: { region: WhispererRegion }) {
    usePoll(100);
    const fight = region.controller?.fight;
    if (!fight || !fight.started || fight.dead) return null;
    const sanity = fight.sanity;
    const fill = sanity === 0 ? 0 : Math.max(1, Math.round((sanity * (BAR_W - 4)) / SANITY_MAX));
    const box = (inset: number, colour: string): React.CSSProperties => ({ position: "absolute", inset, border: `1px solid ${colour}` });
    return (
        <div style={{ position: "absolute", left: 8, top: OVERLAY_TOP, width: OVERLAY_WIDTH, height: OVERLAY_HEIGHT, pointerEvents: "none" }}>
            <img src={sprite("ring")} style={{ position: "absolute", left: 4, top: 5, width: 40, height: 40 }} />
            <img src={sprite("background")} style={{ position: "absolute", left: 7, top: 9, width: 32, height: 32 }} />
            {sanity > 0 ? <img src={sprite("icon")} style={{ position: "absolute", left: 7, top: 9, width: 32, height: 32 }} /> : null}
            <div style={{ position: "absolute", left: BAR_X, top: (OVERLAY_HEIGHT - BAR_H) / 2, width: BAR_W, height: BAR_H, background: "#322b19" }}>
                <div style={{ position: "absolute", left: 2, top: 2, bottom: 2, width: fill, background: "#266a5a" }} />
                <div style={{ position: "absolute", left: 2, top: 2, right: 2, height: (BAR_H - 4) / 2, background: "rgba(255,255,255,0.28)" }} />
                <div style={box(0, "#0e0e0c")} />
                <div style={box(1, "#474745")} />
                <div
                    style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontFamily: "Stats_11, OSRS, sans-serif",
                        fontSize: 16,
                        color: sanity === 0 ? "#ff0000" : "#ffffff",
                        textShadow: "1px 1px 0 #000",
                    }}
                >
                    {sanity === 0 ? "Insane!" : `Sanity: ${Math.max(1, sanity)}%`}
                </div>
            </div>
        </div>
    );
}

function Panel({ region }: { region: WhispererRegion }) {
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
          : fight.phase === "dormant"
            ? "Disturb the Odd Figure to start"
            : fight.phase === "waking"
              ? "Rising..."
              : fight.phase === "enraging" || fight.phase === "enraged"
                ? "Enraged: pray and dodge, she attacks every 2 ticks"
                : fight.special
                  ? `${SPECIAL_NAMES[fight.special]}${fight.canSwitch ? ": the fragment pulses" : ""}`
                  : fight.chasing
                    ? "Bound: freeze her or keep away"
                    : "Volleys";
    const taken = fight ? SOURCES.filter((s) => fight.taken[s.key] > 0) : [];
    const next = fight && fight.started && !fight.dead ? fight.rotation[fight.specialsDone] : undefined;
    return (
        <div style={{ fontSize: 13 }}>
            <p style={{ color: "#ffffff", margin: "2px 0" }}>
                {hp} / {rules.hitpoints} hp
            </p>
            <p style={{ color: fight?.special || fight?.chasing ? "#ffff00" : "#ffffff", margin: "2px 0" }}>{state}</p>
            <p style={{ color: fight?.inShadow ? "#a53fff" : "#9f9f9f", margin: "2px 0" }}>{fight?.inShadow ? "In the Shadow Realm" : "In the real realm"}</p>
            {next && !fight?.special && fight?.phase === "fight" ? <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Next special: {SPECIAL_NAMES[next]}</p> : null}
            {controller && controller.killSeconds > 0 ? (
                <p style={{ color: "#ffffff", margin: "2px 0" }}>
                    {fight?.dead ? "Kill" : "Time"} {formatSeconds(controller.killSeconds)}
                </p>
            ) : null}
            {fight && fight.shotsBlocked + fight.shotsLanded > 0 ? (
                <p style={{ color: "#9f9f9f", margin: "2px 0" }}>
                    Shots prayed {fight.shotsBlocked} / {fight.shotsBlocked + fight.shotsLanded}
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
    create: (loadouts, params) => new WhispererRegion(loadouts ?? WHISPERER_LOADOUTS(), modeOf(params), choiceValue(START, params) !== "dormant"),
    loadouts: WHISPERER_LOADOUTS(),
    Panel,
    Overlay: Sanity,
    sourceNames: Object.fromEntries(SOURCES.map((s) => [s.key, s.label])),
    kills: (region) => region.controller?.fight.dead ? 1 : 0,
    setup: [DT2_MODE, START],
    applyStart: (region, start) => {
        const fight = region.controller?.fight;
        if (start !== "enrage") return true;
        if (!fight || fight.phase !== "fight") return false;
        fight.boss.hp = NEAR_ENRAGE_HP;
        return true;
    },
});
