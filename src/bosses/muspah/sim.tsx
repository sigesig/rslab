import React from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo, PrayStyle } from "../../site/LiveCard";
import { usePoll } from "../../boss-kit/hooks";
import { SetupChoice, startChoice } from "../../site/practice/choices";
import { MuspahRegion, muspahBowfaLoadout, muspahLoadout } from "./MuspahRegion";
import { Form, MAX_HP, SHIELD_POINTS } from "./muspah";

const spawnOf = (params: URLSearchParams) => {
    const form = params.get("form");
    return form === "ranged" || form === "melee" ? form : undefined;
};

const FORM: SetupChoice = {
    param: "form",
    label: "Starting form",
    options: [
        { value: "", label: "Random" },
        { value: "ranged", label: "Ranged" },
        { value: "melee", label: "Melee" },
    ],
};

const START = startChoice([
    { value: "start", label: "Full hitpoints" },
    { value: "shield", label: "Near shield" },
]);

const FORM_TEXT: Record<Form, { text: string; colour: string; tip: string }> = {
    ranged: { text: "Ranged form", colour: "#00ff00", tip: "Protect from Missiles, flick Magic for the orb. Weak to ranged." },
    melee: { text: "Melee form", colour: "#ff981f", tip: "Keep moving or step away: it hits harder the longer it stands still. Weak to magic." },
    teleport: { text: "Teleporting", colour: "#9f9f9f", tip: "Lightning clouds: keep off the clouds' paths." },
    shield: { text: "Prayer shield", colour: "#00ffff", tip: "Smite: a quarter of each hit drains the shield. Spikes come under you." },
    final: { text: "Post-shield", colour: "#ff0000", tip: "Kill it before the spikes fill the arena." },
};

function Panel({ region }: { region: MuspahRegion }) {
    usePoll(300);
    const controller = region.controller;
    const fight = controller?.fight;
    return (
        <div style={{ fontSize: 13 }}>
            {fight && fight.form === "melee" ? <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Standing still: {Math.min(controller!.stillTicks, 20)} ticks</p> : null}
            {fight && fight.corruptionLeft > 0 ? (
                <p style={{ color: "#ff0000", margin: "2px 0" }}>Corrupted: {fight.corruptionLeft} prayer still to drain</p>
            ) : null}
            {controller && controller.killSeconds > 0 ? (
                <p style={{ color: "#ffffff", margin: "2px 0" }}>{fight?.dead ? "Kill" : "Time"} {formatSeconds(controller.killSeconds)}</p>
            ) : null}
        </div>
    );
}

const FORM_PRAYER: Partial<Record<Form, PrayStyle>> = { ranged: "ranged", melee: "melee" };

/** Its form (what to pray), hitpoints or shield, and the form's own tip. */
function live(region: MuspahRegion): LiveInfo | null {
    const fight = region.controller?.fight;
    const form = fight?.form ?? region.spawn ?? "ranged";
    const info = FORM_TEXT[form];
    return {
        title: fight?.dead ? "Dead" : info.text,
        colour: info.colour,
        hp: fight?.form === "shield" ? { now: fight.shield, max: SHIELD_POINTS, label: "Shield " } : { now: fight?.boss.hp ?? MAX_HP, max: MAX_HP },
        pray: fight?.dead ? undefined : FORM_PRAYER[form],
        tip: fight?.dead ? undefined : info.tip,
    };
}

function formatSeconds(s: number) {
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

export default bossSim({
    create: (loadouts, params) => new MuspahRegion(loadouts ?? [muspahLoadout], spawnOf(params)),
    loadouts: [muspahLoadout, muspahBowfaLoadout],
    Panel,
    live,
    phaseNow: (region) => (region.controller?.fight.form === "shield" || region.controller?.fight.form === "final" ? "shield" : null),
    kills: (region) => region.controller?.fight.dead ? 1 : 0,
    setup: [FORM, START],
    applyStart: (region) => {
        const fight = region.controller?.fight;
        if (!fight) return false;
        fight.skipToShield();
        return true;
    },
});
