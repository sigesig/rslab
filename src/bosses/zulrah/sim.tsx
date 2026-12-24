import React, { useEffect, useState } from "react";
import { RuneScapeButton } from "osrs-sdk-react";
import { bossSim } from "../../site/bossSim";
import { SetupChoice } from "../../site/practice/choices";
import { ChoiceButton } from "../../site/ui";
import { ROTATIONS, type Act, type Form, type Phase, type Spot } from "./logic/rotations";
import type { LiveInfo, PrayStyle } from "../../site/LiveCard";
import type { ZulrahFight } from "./logic/fight";
import { ZULRAH_LOADOUTS } from "./sdk/loadouts";
import { ZulrahRegion } from "./sdk/ZulrahRegion";
import { JadPhase } from "./drillRuns";

const FORMS: Record<Form, { name: string; colour: string; pray: string }> = {
    serpentine: { name: "Green", colour: "#5fc04a", pray: "Protect from Missiles" },
    magma: { name: "Red", colour: "#e0463a", pray: "No prayer: step off the tile it stares at" },
    tanzanite: { name: "Blue", colour: "#41a6ff", pray: "Protect from Magic (it mixes in ranged)" },
};

const SPOTS: Record<Spot, string> = { middle: "middle", south: "south", east: "east", west: "west" };

const rotationOf = (params: URLSearchParams) => {
    const n = Number(params.get("rotation"));
    return n === 1 || n === 2 || n === 3 || n === 4 ? n : undefined;
};

const describe = (phase: Phase) =>
    phase.jad ? `${FORMS[phase.form].name} Jad, ${SPOTS[phase.spot]}` : `${FORMS[phase.form].name}, ${SPOTS[phase.spot]}`;

/** The rotations whose phases so far match what Zulrah has shown since its last middle green. */
function candidates(fight: ZulrahFight): number[] {
    const seen = fight.phaseIndex + 1;
    const shown = fight.rotation.phases.slice(0, seen);
    return ROTATIONS.filter((r) => shown.every((p, i) => r.phases[i]?.spot === p.spot && r.phases[i]?.form === p.form)).map((r) => r.number);
}

const ROTATION: SetupChoice = {
    param: "rotation",
    label: "Rotation",
    options: [{ value: "", label: "Random" }, ...ROTATIONS.map((r) => ({ value: String(r.number), label: `${r.number} ${r.name}` }))],
};

function Line({ label, value, colour = "#ffffff" }: { label: string; value: string; colour?: string }) {
    return (
        <p style={{ margin: "2px 0", fontSize: 13 }}>
            <span style={{ color: "#ff981f" }}>{label} </span>
            <span style={{ color: colour }}>{value}</span>
        </p>
    );
}

function ZulrahPanel({ region }: { region: ZulrahRegion }) {
    const [, refresh] = useState(0);
    useEffect(() => {
        const timer = setInterval(() => refresh((n) => n + 1), 300);
        return () => clearInterval(timer);
    }, []);
    const fight = region.controller?.fight;
    if (!fight) return null;
    const known = region.forced ? [region.forced] : candidates(fight);
    const rotation = known.length === 1 ? ROTATIONS[known[0] - 1] : null;
    const next = fight.dead ? null : rotation || fight.phaseIndex === fight.rotation.phases.length - 1 ? fight.nextPhase : null;
    const s = fight.stats;
    const seconds = Math.floor((fight.dead ? fight.killedAt : fight.ticks) * 0.6);
    return (
        <div>
            <Line label="Time" value={`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`} />
            <Line label="Rotation" value={rotation ? `${rotation.number} (${rotation.name})` : `${known.join(" or ")}?`} />
            {region.hints ? <Line label="Next phase" value={next ? describe(next) : "unknown yet"} colour={next ? FORMS[next.form].colour : "#9f9f9f"} /> : null}
            <Line label="Prayed" value={`${s.prayed} / ${s.attacks}`} />
            <Line label="Whips dodged" value={`${s.whipsDodged} / ${s.whipsDodged + s.whipsTaken}`} />
            <Line label="Cloud damage" value={String(s.cloudDamage)} />
            <Line label="Snakelings" value={String(s.snakelings)} />
            <hr />
            <ChoiceButton on={region.hints} onClick={() => region.setHints(!region.hints)}>
                Show hints
            </ChoiceButton>
        </div>
    );
}

const ACT_PRAYER: Record<Act, PrayStyle | null | "form"> = { ranged: "ranged", magic: "magic", mixed: "magic", melee: null, cloud: "form", snakeling: "form" };
const FORM_PRAYER: Record<Form, PrayStyle | null> = { serpentine: "ranged", magma: null, tanzanite: "magic" };

/** What the live card adds to the prayer it already names. */
const NEXT: Record<Form, string | undefined> = {
    serpentine: undefined,
    magma: "Step off the tile it stares at",
    tanzanite: "It mixes in ranged",
};

/** The phase it's in and, with hints on, the prayer its next act needs. */
function live(region: ZulrahRegion): LiveInfo | null {
    const fight = region.controller?.fight;
    if (!fight) return null;
    const act = fight.phase.acts[Math.min(fight.act, fight.phase.acts.length - 1)];
    const prayer = act ? ACT_PRAYER[act] : "form";
    return {
        title: fight.dead ? "Dead" : `Phase ${fight.phaseNumber}: ${describe(fight.phase)}`,
        colour: FORMS[fight.form].colour,
        hp: { now: fight.zulrah.hp, max: fight.zulrah.maxHp },
        pray: fight.dead || !region.hints ? undefined : prayer === "form" ? FORM_PRAYER[fight.form] : prayer,
        next: fight.dead || !region.hints ? undefined : fight.phase.jad ? "Jad phase: swaps style every attack" : act === "melee" ? "Tail whip: step off the tile it stares at" : NEXT[fight.form],
    };
}

export default bossSim<ZulrahRegion>({
    create: (loadouts, params) => new ZulrahRegion(loadouts, rotationOf(params)),
    loadouts: ZULRAH_LOADOUTS,
    Panel: ZulrahPanel,
    live,
    kills: (region) => region.controller?.fight.dead ? 1 : 0,
    setup: [ROTATION],
    drills: { jad: (region) => new JadPhase(region.controller!.fight) },
});
