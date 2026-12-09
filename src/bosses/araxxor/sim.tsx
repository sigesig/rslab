import React from "react";
import { RuneScapeButton } from "osrs-sdk-react";
import { bossSim } from "../../site/bossSim";
import { setParam, usePoll } from "../../boss-kit/hooks";
import { AraxxorRegion, formatSeconds } from "./AraxxorRegion";
import { EGG_CYCLE, SPECIAL_OF, Special } from "./araxxor";

const SPECIALS: { special: Special; label: string }[] = [
    { special: "ball", label: "Ball" },
    { special: "spray", label: "Spray" },
    { special: "drip", label: "Drip" },
];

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
    const chosen = new URLSearchParams(window.location.search).get("special");
    const prayed = controller && controller.attacks > 0 ? Math.round((100 * controller.prayed) / controller.attacks) : null;
    const brood = fight?.brood.filter((b) => b.hatched && b.alive).length ?? 0;
    return (
        <div style={{ fontSize: 13 }}>
            <p style={{ color: "#ff981f", margin: "2px 0" }}>Special</p>
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                <RuneScapeButton type="button" disabled={!chosen} onClick={() => setParam("special", null)}>
                    Random
                </RuneScapeButton>
                {SPECIALS.map(({ special, label }) => (
                    <RuneScapeButton key={special} type="button" disabled={chosen === special} onClick={() => setParam("special", special)}>
                        {label}
                    </RuneScapeButton>
                ))}
            </div>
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

export default bossSim({
    create: (loadouts, params) => {
        const region = new AraxxorRegion(loadouts ?? [], patternOf(params));
        const seed = seedOf(params);
        if (seed !== null) region.seed = seed;
        return region;
    },
    loadouts: [],
    Panel,
    kills: (region) => region.controller?.fight.dead ? 1 : 0,
});
