import React, { useEffect, useState } from "react";
import { RuneScapeButton } from "osrs-sdk-react";
import { bossSim } from "../../site/bossSim";
import { ROTATIONS, type Form, type Phase, type Spot } from "./logic/rotations";
import type { ZulrahFight } from "./logic/fight";
import { ZULRAH_GEAR, ZULRAH_LOADOUTS } from "./sdk/loadouts";
import { ZulrahRegion } from "./sdk/ZulrahRegion";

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

const gearOf = (params: URLSearchParams) => {
    const key = params.get("gear");
    return key && key in ZULRAH_GEAR ? [ZULRAH_GEAR[key as keyof typeof ZULRAH_GEAR]] : undefined;
};

const describe = (phase: Phase) =>
    phase.jad ? `${FORMS[phase.form].name} Jad, ${SPOTS[phase.spot]}` : `${FORMS[phase.form].name}, ${SPOTS[phase.spot]}`;

/** The rotations whose phases so far match what Zulrah has shown since its last middle green. */
function candidates(fight: ZulrahFight): number[] {
    const seen = fight.phaseIndex + 1;
    const shown = fight.rotation.phases.slice(0, seen);
    return ROTATIONS.filter((r) => shown.every((p, i) => r.phases[i]?.spot === p.spot && r.phases[i]?.form === p.form)).map((r) => r.number);
}

function setRotation(rotation: number | null) {
    const url = new URL(window.location.href);
    if (rotation) url.searchParams.set("rotation", String(rotation));
    else url.searchParams.delete("rotation");
    window.location.href = url.href;
}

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
            <Line label={`Phase ${fight.phaseNumber}`} value={describe(fight.phase)} colour={FORMS[fight.form].colour} />
            {region.hints ? (
                <>
                    <Line label="Next" value={next ? describe(next) : "unknown yet"} colour={next ? FORMS[next.form].colour : "#9f9f9f"} />
                    <p style={{ color: "#9f9f9f", fontSize: 12, margin: "2px 0 6px" }}>
                        {fight.phase.jad ? `Starts with ${fight.phase.acts[0]}, then swaps every attack` : FORMS[fight.form].pray}
                    </p>
                </>
            ) : null}
            <Line label="Prayed" value={`${s.prayed} / ${s.attacks}`} />
            <Line label="Whips dodged" value={`${s.whipsDodged} / ${s.whipsDodged + s.whipsTaken}`} />
            <Line label="Cloud damage" value={String(s.cloudDamage)} />
            <Line label="Snakelings" value={String(s.snakelings)} />
            <hr />
            <RuneScapeButton type="button" onClick={() => region.setHints(!region.hints)}>
                {region.hints ? "Hints: on" : "Hints: off"}
            </RuneScapeButton>
            <p style={{ color: "#ff981f", fontSize: 13, margin: "6px 0 2px" }}>Practise rotation</p>
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                {[null, 1, 2, 3, 4].map((n) => (
                    <button
                        key={n ?? 0}
                        type="button"
                        onClick={() => setRotation(n)}
                        style={{ padding: "2px 6px", fontSize: 12, color: (region.forced ?? null) === n ? "#ffff00" : "#ffffff", background: "#3e3529", border: "1px solid #6b5b3e" }}
                    >
                        {n ?? "Random"}
                    </button>
                ))}
            </div>
        </div>
    );
}

export default bossSim<ZulrahRegion>({
    create: (loadouts, params) => new ZulrahRegion(loadouts ?? gearOf(params), rotationOf(params)),
    loadouts: ZULRAH_LOADOUTS,
    Panel: ZulrahPanel,
});
