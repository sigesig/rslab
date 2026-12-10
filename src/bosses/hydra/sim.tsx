import React from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { usePoll } from "../../boss-kit/hooks";
import { SetupChoice, startChoice } from "../../site/practice/choices";
import { HydraRegion, hydraLoadout } from "./HydraRegion";
import { EMPOWER_STACKS, MAX_HP, Phase, Style, Vent } from "./hydra";

const styleOf = (params: URLSearchParams): Style | undefined => {
    const style = params.get("style");
    return style === "ranged" || style === "magic" ? style : undefined;
};

const STYLE: SetupChoice = {
    param: "style",
    label: "First attack style",
    options: [
        { value: "", label: "Random" },
        { value: "ranged", label: "Ranged" },
        { value: "magic", label: "Magic" },
    ],
};

const START = startChoice([
    { value: "1", label: "Green" },
    { value: "2", label: "Blue" },
    { value: "3", label: "Red" },
    { value: "4", label: "Enraged" },
]);

const PHASE_TEXT: Record<Phase, { text: string; colour: string; tip: string }> = {
    1: { text: "Serpentine (green)", colour: "#00ff00", tip: "Poison: step out of the 3x3 splashes, off the pools." },
    2: { text: "Electric (blue)", colour: "#00ffff", tip: "Lightning: walk round one current as they close in, don't get boxed." },
    3: { text: "Flame (red)", colour: "#ff0000", tip: "It walks to the middle and stuns you: stand still for the walls, then walk away from the trail." },
    4: { text: "Enraged (grey)", colour: "#9f9f9f", tip: "Alternates every attack, starting with the other style. Poison every 4th." },
};

const VENT_COLOUR: Record<Vent, string> = { red: "#ff3030", green: "#30ff30", blue: "#3080ff" };

function Panel({ region }: { region: HydraRegion }) {
    usePoll(300);
    const controller = region.controller;
    const fight = controller?.fight;
    const phase = fight?.phase ?? 1;
    const vent = fight?.rules.vent ?? "red";
    return (
        <div style={{ fontSize: 13 }}>
            {fight && phase < 4 ? (
                fight.weakened ? (
                    <p style={{ color: "#00ff00", margin: "2px 0" }}>Shield down: full damage</p>
                ) : (
                    <p style={{ color: "#ffffff", margin: "2px 0" }}>
                        Lure it onto the <span style={{ color: VENT_COLOUR[vent] }}>{vent}</span> vent (takes a quarter of each hit)
                    </p>
                )
            ) : null}
            {fight && fight.empowered > 0 && phase < 4 ? (
                <p style={{ color: "#ff0000", margin: "2px 0" }}>
                    Empowered {fight.empowered}/{EMPOWER_STACKS}: hits up to {fight.max}
                </p>
            ) : null}
            {fight?.burning ? <p style={{ color: "#ff0000", margin: "2px 0" }}>Burning</p> : null}
            {controller && controller.killSeconds > 0 ? (
                <p style={{ color: "#ffffff", margin: "2px 0" }}>{fight?.dead ? "Kill" : "Time"} {formatSeconds(controller.killSeconds)}</p>
            ) : null}
        </div>
    );
}

/** Phase and hitpoints, the style it attacks with next (what to pray) and how far off its special is. */
function live(region: HydraRegion): LiveInfo | null {
    const fight = region.controller?.fight;
    if (!fight) return null;
    const info = PHASE_TEXT[fight.phase];
    const next = fight.untilSpecial === 0 ? "Its special is next" : `Special in ${fight.untilSpecial} attack${fight.untilSpecial === 1 ? "" : "s"}`;
    return {
        title: fight.dead ? "Dead" : `Phase ${fight.phase}: ${info.text}`,
        colour: info.colour,
        hp: { now: fight.boss.hp, max: MAX_HP },
        pray: fight.dead ? undefined : fight.style,
        next: fight.dead ? undefined : fight.phase === 4 ? `Switches style every attack. ${next}` : next,
        tip: fight.dead ? undefined : info.tip,
    };
}

function formatSeconds(s: number) {
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

export default bossSim({
    create: (loadouts, params) => new HydraRegion(loadouts ?? [hydraLoadout], styleOf(params)),
    loadouts: [hydraLoadout],
    Panel,
    live,
    phaseNow: (region) => (region.controller ? String(region.controller.fight.phase) : null),
    kills: (region) => region.controller?.fight.dead ? 1 : 0,
    setup: [STYLE, START],
    applyStart: (region, start) => {
        const fight = region.controller?.fight;
        if (!fight) return false;
        fight.skipTo(Number(start) as Phase);
        return true;
    },
});
