import React from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { usePoll } from "../../boss-kit/hooks";
import { SetupChoice, startChoice } from "../../site/practice/choices";
import { YamaRegion, formatSeconds } from "./YamaRegion";
import { Element, JUDGE_HP, MAX_HP, other } from "./yama";

const GLYPHS: SetupChoice = {
    param: "glyphs",
    label: "Throne glyphs",
    options: [
        { value: "", label: "Random" },
        { value: "fire", label: "Fire (ranged first)" },
        { value: "shadow", label: "Shadow (magic first)" },
    ],
};

const START = startChoice([
    { value: "p1", label: "Phase 1" },
    { value: "judge1", label: "First judge" },
    { value: "p2", label: "Phase 2" },
    { value: "p3", label: "Phase 3" },
]);

const mainOf = (params: URLSearchParams): Element | undefined => {
    const value = params.get("glyphs");
    return value === "fire" || value === "shadow" ? value : undefined;
};
const seedOf = (params: URLSearchParams) => (params.has("seed") ? Number(params.get("seed")) >>> 0 : null);

const PHASE_NAMES: Record<string, string> = {
    p1: "Phase 1",
    judge1: "Judge of Yama",
    p2: "Phase 2",
    judge2: "Judge of Yama",
    p3: "Phase 3",
    dead: "Dead",
};

function Panel({ region }: { region: YamaRegion }) {
    usePoll(300);
    const controller = region.controller;
    const fight = controller?.fight;
    if (!fight || !controller) return null;
    const prayed = controller.attacks > 0 ? Math.round((100 * controller.prayed) / controller.attacks) : null;
    return (
        <div style={{ fontSize: 13 }}>
            <p style={{ color: "#ffffff", margin: "6px 0 2px" }}>
                Throne glyphs: {fight.mainGlyph}, side glyphs: {other(fight.mainGlyph)}
            </p>
            <p style={{ color: "#ffffff", margin: "2px 0" }}>
                Prayed {controller.prayed} / {controller.attacks} attacks{prayed !== null ? ` (${prayed}%)` : ""}
            </p>
            <p style={{ color: "#ffffff", margin: "2px 0" }}>
                Specials blocked {fight.specialsBlocked}, taken {fight.specialsTaken}
            </p>
            {controller.startedAt >= 0 ? (
                <p style={{ color: "#9f9f9f", margin: "2px 0" }}>
                    Time {formatSeconds(controller.killSeconds ?? Math.max(0, controller.fightTicks - controller.startedAt) * 0.6)}
                </p>
            ) : null}
        </div>
    );
}

/** Phase and hitpoints, the protection prayer for his next standard attack, what special comes next, and glyph immunity. */
function live(region: YamaRegion): LiveInfo | null {
    const fight = region.controller?.fight;
    if (!fight) return null;
    const title = PHASE_NAMES[fight.phase];
    if (fight.dead) return { title, colour: "#ff0000" };
    const immune = (["fire", "shadow"] as const).filter((e) => fight.isImmune(e));
    const alert = immune.length ? `Glyph: ${immune.join(" + ")} immunity ${Math.max(...immune.map((e) => fight.immune[e] - fight.ticks)) + 1} ticks` : undefined;
    if (fight.atJudge) {
        return {
            title,
            hp: { now: fight.judge.hp, max: JUDGE_HP, label: "Judge" },
            pray: null,
            next: `Judge prays against ${fight.judgePrayers}: hit it with ${fight.judgePrayers === "melee" ? "magic" : "melee"}`,
            alert,
        };
    }
    const left = fight.standardsLeft;
    return {
        title,
        hp: { now: fight.yama.hp, max: MAX_HP },
        pray: fight.beside() ? "melee" : fight.prayFor,
        next: fight.phase === "p3" ? "Dodge the waves and crashes, kill the flares" : left <= 0 ? `Next: ${fight.nextElement} special` : `${fight.nextElement} special in ${left} attack${left === 1 ? "" : "s"}`,
        alert,
    };
}

export default bossSim({
    create: (loadouts, params) => {
        const region = new YamaRegion(loadouts ?? [], mainOf(params));
        const seed = seedOf(params);
        if (seed !== null) region.seed = seed;
        return region;
    },
    loadouts: [],
    Panel,
    live,
    phaseNow: (region) => {
        const phase = region.controller?.fight.phase;
        return phase === "judge2" ? "p2" : phase && phase !== "p1" && phase !== "dead" ? phase : null;
    },
    kills: (region) => (region.controller?.fight.dead ? 1 : 0),
    setup: [GLYPHS, START],
    applyStart: (region, start) => {
        const fight = region.controller?.fight;
        if (!fight || fight.ticks < 2) return false;
        if (start === "p2" || start === "p3" || start === "judge1") fight.skipTo(start);
        return true;
    },
});
