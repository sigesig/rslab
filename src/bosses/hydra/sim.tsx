import React from "react";
import { bossSim } from "../../site/bossSim";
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
    const info = PHASE_TEXT[phase];
    const vent = fight?.rules.vent ?? "red";
    return (
        <div style={{ fontSize: 13 }}>
            <p style={{ color: info.colour, margin: "2px 0" }}>
                Phase {phase}: {info.text}
            </p>
            <p style={{ color: "#ffffff", margin: "2px 0" }}>
                {fight?.boss.hp ?? MAX_HP} / {MAX_HP} hp
            </p>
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
            {fight && !fight.dead ? (
                <p style={{ color: "#9f9f9f", margin: "2px 0" }}>
                    {fight.untilSpecial === 0
                        ? "Next: its special"
                        : `Next: ${fight.style}, special in ${fight.untilSpecial} attack${fight.untilSpecial === 1 ? "" : "s"}`}
                </p>
            ) : null}
            <p style={{ color: "#9f9f9f", margin: "2px 0" }}>{info.tip}</p>
            {fight?.burning ? <p style={{ color: "#ff0000", margin: "2px 0" }}>Burning</p> : null}
            {controller && controller.killSeconds > 0 ? (
                <p style={{ color: "#ffffff", margin: "2px 0" }}>{fight?.dead ? "Kill" : "Time"} {formatSeconds(controller.killSeconds)}</p>
            ) : null}
        </div>
    );
}

function formatSeconds(s: number) {
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

export default bossSim({
    create: (loadouts, params) => new HydraRegion(loadouts ?? [hydraLoadout], styleOf(params)),
    loadouts: [hydraLoadout],
    Panel,
    kills: (region) => region.controller?.fight.dead ? 1 : 0,
    setup: [STYLE, START],
    applyStart: (region, start) => {
        const fight = region.controller?.fight;
        if (!fight) return false;
        fight.skipTo(Number(start) as Phase);
        return true;
    },
});
