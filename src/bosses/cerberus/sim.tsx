import React from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { usePoll } from "../../boss-kit/hooks";
import { startChoice } from "../../site/practice/choices";
import { CerberusRegion, formatSeconds } from "./CerberusRegion";
import { HITPOINTS, LAVA_BELOW, SOULS_BELOW, besideBox, SIZE } from "./cerberus";
import { Souls, TripleAttack } from "./drillRuns";

/** Practice starts: her hitpoints and attack count set so the chosen special is her next attack. */
const STARTS: Record<string, { hp: number; attacks: number }> = {
    souls: { hp: SOULS_BELOW - 1, attacks: 6 },
    lava: { hp: LAVA_BELOW - 1, attacks: 4 },
    combo: { hp: LAVA_BELOW - 1, attacks: 13 },
};

const START = startChoice([
    { value: "start", label: "Full hitpoints" },
    { value: "souls", label: "Souls next (below 400)" },
    { value: "lava", label: "Lava next (below 200)" },
    { value: "combo", label: "Souls then lava (attacks 14, 15)" },
]);

const seedOf = (params: URLSearchParams) => (params.has("seed") ? Number(params.get("seed")) >>> 0 : null);

const NEXT_NAMES = { triple: "Triple attack", souls: "Summoned souls", lava: "Lava pools", auto: "Auto attack" } as const;

function Panel({ region }: { region: CerberusRegion }) {
    usePoll(300);
    const controller = region.controller;
    const fight = controller?.fight;
    if (!fight || !controller) return null;
    const prayed = controller.attacks > 0 ? Math.round((100 * controller.prayed) / controller.attacks) : null;
    return (
        <div style={{ fontSize: 13 }}>
            <p style={{ color: "#ffffff", margin: "6px 0 2px" }}>Attack count: {fight.attacks}</p>
            <p style={{ color: "#ffffff", margin: "2px 0" }}>
                Prayed {controller.prayed} / {controller.attacks} of her attacks{prayed !== null ? ` (${prayed}%)` : ""}
            </p>
            <p style={{ color: "#ffffff", margin: "2px 0" }}>
                Souls prayed: {fight.soulsPrayed} / {fight.soulsTotal}
            </p>
            <p style={{ color: "#ffffff", margin: "2px 0" }}>Lava hits: {fight.lavaHits}</p>
            {fight.resets > 0 ? <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Fight reset {fight.resets}x (left over the flames)</p> : null}
            {controller.startedAt >= 0 ? (
                <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Time {formatSeconds(controller.killSeconds ?? Math.max(0, controller.fightTicks - controller.startedAt) * 0.6)}</p>
            ) : null}
        </div>
    );
}

/** Hitpoints, the attack count and what her next attack will be; the souls' order while they are out. */
function live(region: CerberusRegion): LiveInfo | null {
    const fight = region.controller?.fight;
    if (!fight) return null;
    if (fight.dead) return { title: "Dead", hp: { now: 0, max: HITPOINTS } };
    if (fight.state === "sitting") return { title: "Sitting", next: fight.wakesAt < 0 ? "Step into her chamber to wake her" : "About to stand up" };
    const souls = fight.souls.filter((s) => !s.attacked);
    const next = fight.upcoming;
    const melee = besideBox(fight.boss.tile, SIZE, fight.player.tile);
    return {
        title: `Attack ${fight.attacks}`,
        hp: { now: fight.boss.hp, max: HITPOINTS },
        pray: souls.length ? (souls[0].style === "ranged" ? "ranged" : souls[0].style) : melee ? null : "magic",
        next: `Next: ${NEXT_NAMES[next]}${next === "souls" || next === "lava" ? " (90%)" : ""}`,
        alert: souls.length ? `Souls west to east: ${souls.map((s) => s.style).join(", ")}` : undefined,
    };
}

export default bossSim({
    create: (loadouts, params) => {
        const region = new CerberusRegion(loadouts ?? []);
        const seed = seedOf(params);
        if (seed !== null) region.seed = seed;
        return region;
    },
    loadouts: [],
    Panel,
    live,
    kills: (region) => (region.controller?.fight.dead ? 1 : 0),
    setup: [START],
    drills: {
        triple: (region) => new TripleAttack(region.controller!.fight),
        souls: (region) => new Souls(region.controller!.fight),
    },
    applyStart: (region, start) => {
        const fight = region.controller?.fight;
        const at = STARTS[start];
        if (!fight || !at || fight.state === "sitting") return false;
        fight.boss.hp = at.hp;
        fight.attacks = at.attacks;
        return true;
    },
    deathNotes: (region) => {
        const fight = region.controller?.fight;
        return fight ? [`She was on attack ${fight.attacks}, ${fight.boss.hp} hitpoints left.`] : [];
    },
});

