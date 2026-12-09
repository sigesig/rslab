import React from "react";
import { RuneScapeButton } from "osrs-sdk-react";
import { bossSim } from "../../site/bossSim";
import { setParam, usePoll } from "../../boss-kit/hooks";
import { HueyRegion, formatSeconds } from "./HueycoatlRegion";
import { BODY_HITPOINTS, Phase, TAIL_HITPOINTS } from "./hueycoatl";

const seedOf = (params: URLSearchParams) => (params.has("seed") ? Number(params.get("seed")) >>> 0 : null);

const PHASES: Record<Phase, string> = { body: "Phase 1: the body", head: "Phase 2: the summit", tail: "Phase 3: the tail", final: "Phase 4: final stand" };
const STARTS: { phase: Phase; label: string }[] = [
    { phase: "body", label: "Body" },
    { phase: "head", label: "Summit" },
    { phase: "tail", label: "Tail" },
    { phase: "final", label: "Final" },
];
/** ?phase=head|tail|final starts the practice run there. */
const phaseOf = (params: URLSearchParams): Phase => STARTS.find((s) => s.phase === params.get("phase"))?.phase ?? "body";

function Panel({ region }: { region: HueyRegion }) {
    usePoll(300);
    const controller = region.controller;
    const fight = controller?.fight;
    if (!fight || !controller) return null;
    const prayed = fight.rains > 0 ? Math.round((100 * fight.prayed) / fight.rains) : null;
    const tail = fight.tail;
    const chosen = phaseOf(new URLSearchParams(window.location.search));
    return (
        <div style={{ fontSize: 13 }}>
            <p style={{ color: "#ff981f", margin: "2px 0" }}>Start at</p>
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                {STARTS.map(({ phase, label }) => (
                    <RuneScapeButton key={phase} type="button" disabled={chosen === phase} onClick={() => setParam("phase", phase === "body" ? null : phase)}>
                        {label}
                    </RuneScapeButton>
                ))}
            </div>
            <p style={{ color: "#ff981f", margin: "2px 0" }}>{fight.dead ? "Knocked out" : PHASES[fight.phase]}</p>
            {fight.phase === "body" ? (
                <p style={{ color: "#ffffff", margin: "2px 0" }}>
                    Body parts: {fight.bodies.map((b) => (b.dead ? "x" : `${Math.round((100 * b.npc.hp) / BODY_HITPOINTS)}%`)).join(" ")}
                </p>
            ) : null}
            {tail && !tail.broken ? (
                <p style={{ color: "#ffffff", margin: "2px 0" }}>
                    Tail: {tail.npc.hp} / {TAIL_HITPOINTS} ({tail.side}, {tail.state})
                </p>
            ) : null}
            <p style={{ color: "#ffffff", margin: "2px 0" }}>
                Rain fire prayed {fight.prayed} / {fight.rains}
                {prayed !== null ? ` (${prayed}%)` : ""}
            </p>
            <p style={{ color: "#ffffff", margin: "2px 0" }}>Lightning hits: {fight.symbolHits}</p>
            <p style={{ color: "#ffffff", margin: "2px 0" }}>
                Shockwaves taken: {fight.waveHits} ({fight.waveDamage} damage)
            </p>
            <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Time {formatSeconds(controller.killSeconds ?? controller.fightTicks * 0.6)}</p>
        </div>
    );
}

export default bossSim({
    create: (loadouts, params) => {
        const region = new HueyRegion(loadouts ?? [], phaseOf(params));
        const seed = seedOf(params);
        if (seed !== null) region.seed = seed;
        return region;
    },
    loadouts: [],
    Panel,
    kills: (region) => region.controller?.fight.dead ? 1 : 0,
});
