import React from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { usePoll } from "../../boss-kit/hooks";
import { SetupChoice, choiceValue, startChoice } from "../../site/practice/choices";
import { GuardiansRegion, formatSeconds } from "./GuardiansRegion";
import { HITPOINTS, SMASH_BELOW } from "./fight";

const START = startChoice([
    { value: "start", label: "Ring the bell" },
    { value: "dawn", label: "Phase 1: Dawn" },
    { value: "dusk", label: "Phase 2: Dusk" },
    { value: "lightning", label: "Phase 3: lightning" },
    { value: "enraged", label: "Phase 4: enraged Dusk" },
]);

const FINISH: SetupChoice = {
    param: "finish",
    label: "Last blow",
    options: [
        { value: "smasher", label: "Gargoyle smasher" },
        { value: "hammer", label: "Rock hammer" },
    ],
};

const seedOf = (params: URLSearchParams) => (params.has("seed") ? Number(params.get("seed")) >>> 0 : null);

const PHASE_NAMES: Record<string, string> = {
    asleep: "Ring the bell",
    waking: "They wake...",
    dawn: "Phase 1: Dawn",
    dusk: "Phase 2: Dusk",
    lightning: "Lightning",
    spheres: "Phase 3: Dawn's spheres",
    essence: "Dawn falls...",
    enraged: "Phase 4: enraged Dusk",
    dead: "Dead",
};

function Panel({ region }: { region: GuardiansRegion }) {
    usePoll(300);
    const controller = region.controller;
    const fight = controller?.fight;
    if (!fight || !controller) return null;
    const prayed = controller.attacks > 0 ? Math.round((100 * controller.prayed) / controller.attacks) : null;
    const line = (text: string, colour = "#ffffff") => <p style={{ color: colour, margin: "2px 0" }}>{text}</p>;
    return (
        <div style={{ fontSize: 13 }}>
            {line(`Prayed ${controller.prayed} / ${controller.attacks} attacks${prayed !== null ? ` (${prayed}%)` : ""}`)}
            {line(`Spheres absorbed ${fight.absorbed}, Dawn healed ${fight.healed}`)}
            {line(`Rocks ${fight.rockHits}, bursts ${fight.blastHits}, lightning ${fight.lightningDamage} damage`)}
            {fight.phase === "enraged" || fight.dead ? line(`Prison hits ${fight.prisonHits}`) : null}
            {controller.startedAt >= 0
                ? line(`Time ${formatSeconds(controller.killSeconds ?? Math.max(0, controller.fightTicks - controller.startedAt) * 0.6)}`, "#9f9f9f")
                : null}
        </div>
    );
}

/** A white flash while Dusk's blinding burst catches you. */
function Blind({ region }: { region: GuardiansRegion }) {
    usePoll(100);
    const controller = region.controller;
    if (!controller || controller.fightTicks >= controller.blindUntil) return null;
    return <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "rgba(255, 255, 240, 0.55)", animation: "boss-kit-fade-in 150ms linear" }} />;
}

/** Who to hit and how, the guardian's hitpoints, and what to pray. */
function live(region: GuardiansRegion): LiveInfo | null {
    const controller = region.controller;
    const fight = controller?.fight;
    if (!fight || !controller) return null;
    const title = PHASE_NAMES[fight.phase] ?? fight.phase;
    switch (fight.phase) {
        case "asleep":
            return { title, tip: "Ring the Cloister Bell at the north edge of the roof." };
        case "dawn":
            return {
                title,
                hp: { now: fight.dawn.hp, max: HITPOINTS, label: "Dawn" },
                pray: "melee",
                next: "At 50%: Dawn flies off, Dusk wakes",
                tip: "Hit Dawn with ranged, magic or a halberd. Step out of the stone ball's 3x3.",
            };
        case "dusk":
            return {
                title,
                hp: { now: fight.dusk.hp, max: HITPOINTS, label: "Dusk" },
                pray: "melee",
                alert: fight.blastAt > fight.ticks ? "Wings glow: step away!" : fight.rocks.length > 0 ? "Rocks falling: leave the shadows" : undefined,
                next: "At 50%: lightning",
                tip: "Melee only. Step one tile away when his wing glows.",
            };
        case "lightning":
            return { title, alert: "Keep moving away from the lightning", next: "Then Dawn's energy spheres" };
        case "spheres":
            return {
                title,
                hp: { now: fight.dawn.hp, max: HITPOINTS, label: "Dawn" },
                pray: "melee",
                alert: fight.spheres.length > 0 ? "Absorb the energy spheres!" : undefined,
                next: fight.dawn.hp < SMASH_BELOW ? "Smash her!" : "When Dawn dies: Dusk's last form",
            };
        case "enraged":
            return {
                title,
                colour: "#ff3045",
                hp: { now: fight.dusk.hp, max: HITPOINTS, label: "Dusk" },
                pray: fight.enragedStyle === "ranged" ? "ranged" : "melee",
                alert: fight.prison && fight.ticks < fight.prison.over ? "Get out through the gap in the flames!" : undefined,
                next: "Pray against the style he last used",
            };
        default:
            return { title };
    }
}

export default bossSim({
    create: (loadouts, params) => {
        const region = new GuardiansRegion(loadouts ?? [], choiceValue(START, params), choiceValue(FINISH, params) !== "hammer");
        const seed = seedOf(params);
        if (seed !== null) region.seed = seed;
        return region;
    },
    loadouts: [],
    Panel,
    Overlay: Blind,
    live,
    setup: [START, FINISH],
    /** The region skips to the phase itself on its first tick (it needs the room built first). */
    applyStart: (region) => region.controller !== null,
    phaseNow: (region) => {
        const phase = region.controller?.fight.phase;
        if (phase === "waking" || phase === "dawn") return "dawn";
        if (phase === "dusk") return "dusk";
        if (phase === "lightning" || phase === "spheres") return "lightning";
        if (phase === "enraged") return "enraged";
        return null;
    },
    kills: (region) => (region.controller?.fight.dead ? 1 : 0),
    deathNotes: (region) => {
        const fight = region.controller?.fight;
        if (!fight) return [];
        return [`You fell in ${PHASE_NAMES[fight.phase] ?? fight.phase}.`];
    },
    sourceNames: { stone: "Stone ball", blast: "Blinding burst", trample: "Trampled", rocks: "Falling rocks", lightning: "Lightning", prison: "Prison" },
});
