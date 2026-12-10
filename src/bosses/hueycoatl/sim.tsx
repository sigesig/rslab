import React from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { usePoll } from "../../boss-kit/hooks";
import { choiceValue, startChoice } from "../../site/practice/choices";
import { HueyRegion, formatSeconds } from "./HueycoatlRegion";
import { BODY_HITPOINTS, Phase, TAIL_HITPOINTS } from "./hueycoatl";

const seedOf = (params: URLSearchParams) => (params.has("seed") ? Number(params.get("seed")) >>> 0 : null);

const PHASES: Record<Phase, string> = { body: "Phase 1: the body", head: "Phase 2: the summit", tail: "Phase 3: the tail", final: "Phase 4: final stand" };
/** ?phase=head|tail|final starts the practice run there. */
const START = startChoice([
    { value: "body", label: "Body" },
    { value: "head", label: "Summit" },
    { value: "tail", label: "Tail" },
    { value: "final", label: "Final" },
]);
const phaseOf = (params: URLSearchParams) => choiceValue(START, params) as Phase;

function Panel({ region }: { region: HueyRegion }) {
    usePoll(300);
    const controller = region.controller;
    const fight = controller?.fight;
    if (!fight || !controller) return null;
    const prayed = fight.rains > 0 ? Math.round((100 * fight.prayed) / fight.rains) : null;
    const tail = fight.tail;
    return (
        <div style={{ fontSize: 13 }}>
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

/** Which phase, and the hitpoints of what you're hitting: the body's parts, then the tail. */
function live(region: HueyRegion): LiveInfo | null {
    const fight = region.controller?.fight;
    if (!fight) return null;
    const tail = fight.tail && !fight.tail.broken ? fight.tail : null;
    const parts = fight.phase === "body" ? fight.bodies.filter((b) => !b.dead) : [];
    return {
        title: fight.dead ? "Knocked out" : PHASES[fight.phase],
        hp: tail
            ? { now: tail.npc.hp, max: TAIL_HITPOINTS, label: "Tail " }
            : parts.length
              ? { now: parts.reduce((sum, b) => sum + b.npc.hp, 0), max: fight.bodies.length * BODY_HITPOINTS, label: "Body " }
              : undefined,
        tip: fight.dead ? undefined : "Rain of fire: switch prayer to its colour before it lands.",
    };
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
    live,
    phaseNow: (region) => (region.controller && !region.controller.fight.dead ? region.controller.fight.phase : null),
    kills: (region) => region.controller?.fight.dead ? 1 : 0,
    setup: [START],
});
