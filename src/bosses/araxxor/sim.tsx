import React from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { usePoll } from "../../boss-kit/hooks";
import { SetupChoice, startChoice } from "../../site/practice/choices";
import { AraxxorRegion, formatSeconds } from "./AraxxorRegion";
import { EGG_CYCLE, ENRAGE_HP, HITPOINTS, SPECIAL_EVERY, SPECIAL_OF } from "./araxxor";

const SPECIAL: SetupChoice = {
    param: "special",
    label: "Special",
    options: [
        { value: "", label: "Random" },
        { value: "ball", label: "Ball" },
        { value: "spray", label: "Spray" },
        { value: "drip", label: "Drip" },
    ],
};

const START = startChoice([
    { value: "start", label: "Full hitpoints" },
    { value: "enrage", label: "Near enrage" },
]);

/** ?special=ball|spray|drip picks the egg pattern (and so the special); left out, it's random. */
const patternOf = (params: URLSearchParams) => {
    const index = EGG_CYCLE.findIndex((kind) => SPECIAL_OF[kind] === params.get("special"));
    return index >= 0 ? index : undefined;
};
const seedOf = (params: URLSearchParams) => (params.has("seed") ? Number(params.get("seed")) >>> 0 : null);

function Panel({ region }: { region: AraxxorRegion }) {
    usePoll(300);
    const controller = region.controller;
    const fight = controller?.fight;
    const prayed = controller && controller.attacks > 0 ? Math.round((100 * controller.prayed) / controller.attacks) : null;
    const brood = fight?.brood.filter((b) => b.hatched && b.alive).length ?? 0;
    return (
        <div style={{ fontSize: 13 }}>
            {fight && controller ? (
                <>
                    <p style={{ color: "#ffffff", margin: "6px 0 2px" }}>
                        {fight.spawned ? `This kill: acid ${fight.special}${fight.enraged ? ", enraged" : ""}` : "Araxxor is coming..."}
                    </p>
                    <p style={{ color: "#ffffff", margin: "2px 0" }}>
                        Prayed {controller.prayed} / {controller.attacks} attacks{prayed !== null ? ` (${prayed}%)` : ""}
                    </p>
                    <p style={{ color: "#ffffff", margin: "2px 0" }}>Acid: {fight.acidDamage} damage over {fight.acidHits} hits</p>
                    <p style={{ color: "#ffffff", margin: "2px 0" }}>Araxytes alive: {brood}</p>
                    {fight.spawned ? (
                        <p style={{ color: "#9f9f9f", margin: "2px 0" }}>
                            Time {formatSeconds(controller.killSeconds ?? Math.max(0, controller.fightTicks - controller.startedAt) * 0.6)}
                        </p>
                    ) : null}
                </>
            ) : null}
        </div>
    );
}

/** Hitpoints, the acid special this kill rolls and how many attacks until it; melee to pray while you're beside him. */
function live(region: AraxxorRegion): LiveInfo | null {
    const fight = region.controller?.fight;
    if (!fight) return null;
    if (!fight.spawned) return { title: "Araxxor is coming..." };
    const left = SPECIAL_EVERY - fight.sinceSpecial;
    return {
        title: fight.dead ? "Dead" : fight.enraged ? "Enraged" : `Acid ${fight.special}`,
        colour: fight.enraged ? "#ff0000" : undefined,
        hp: { now: fight.boss.hp, max: HITPOINTS },
        pray: fight.dead || fight.enraged || fight.distance() > 1 ? undefined : "melee",
        next: fight.dead || fight.enraged ? undefined : left <= 0 ? `Next: acid ${fight.special}` : `Acid ${fight.special} in ${left} attack${left === 1 ? "" : "s"}`,
    };
}

export default bossSim({
    create: (loadouts, params) => {
        const region = new AraxxorRegion(loadouts ?? [], patternOf(params));
        const seed = seedOf(params);
        if (seed !== null) region.seed = seed;
        return region;
    },
    loadouts: [],
    Panel,
    live,
    phaseNow: (region) => (region.controller?.fight.enraged ? "enrage" : null),
    kills: (region) => region.controller?.fight.dead ? 1 : 0,
    setup: [SPECIAL, START],
    /** Near enrage: once he's out, one hitpoint above 255, so the next hit enrages him. */
    applyStart: (region) => {
        const fight = region.controller?.fight;
        if (!fight || !fight.spawned) return false;
        fight.boss.hp = ENRAGE_HP + 1;
        return true;
    },
});
