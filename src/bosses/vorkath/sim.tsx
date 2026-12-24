import React, { useEffect, useState } from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { startChoice } from "../../site/practice/choices";
import { DamageSource, KillRecord, STANDARD_BEFORE_SPECIAL, Special, THE_WALK_HITS } from "./fight";
import { AntiDragonShield, DragonfireWard, PLAYER_ANTIFIRE } from "./sdk/VorkathItems";
import { VORKATH_LOADOUTS } from "./sdk/VorkathLoadout";
import { VorkathRegion } from "./sdk/VorkathRegion";
import { AcidWalk, SpawnKill } from "./drillRuns";

const SOURCE_NAMES: Record<DamageSource, string> = {
    melee: "Melee",
    ranged: "Ranged",
    magic: "Magic",
    dragonfire: "Dragonfire",
    bomb: "Firebomb",
    acid: "Acid",
    rapid: "Rapid fire",
    spawn: "Spawn explosion",
    venom: "Venom",
};

const seconds = (ticks: number) => `${(ticks * 0.6).toFixed(1)}s`;
const clock = (ticks: number) => {
    const s = Math.ceil(ticks * 0.6);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function useTicking() {
    const [, refresh] = useState(0);
    useEffect(() => {
        const timer = setInterval(() => refresh((n) => n + 1), 300);
        return () => clearInterval(timer);
    }, []);
}

const label = { color: "#ff981f", margin: "6px 0 2px" } as const;
const line = { color: "#ffffff", fontSize: 12, margin: "1px 0" } as const;
const dim = { ...line, color: "#9f9f9f" } as const;

function Row({ name, value, good }: { name: string; value: string; good?: boolean }) {
    return (
        <p style={line}>
            {name} <span style={{ color: good === undefined ? "#ffffff" : good ? "#00ff00" : "#ff0000", float: "right" }}>{value}</span>
        </p>
    );
}

function KillStats({ kill }: { kill: KillRecord }) {
    const taken = (Object.keys(SOURCE_NAMES) as DamageSource[]).filter((s) => kill.taken[s] > 0);
    return (
        <>
            {kill.cleanAcidHits.length > 0 ? <Row name="Clean acid phases" value={kill.cleanAcidHits.join(", ") + " hits"} good={kill.cleanAcidHits.some((h) => h >= THE_WALK_HITS)} /> : null}
            {kill.acidPhases > 0 ? <Row name="Acid tiles stepped on" value={String(kill.acidSteps)} good={kill.acidSteps === 0} /> : null}
            {kill.fireballsDodged + kill.fireballsTaken > 0 ? <Row name="Rapid fire dodged" value={`${kill.fireballsDodged}/${kill.fireballsDodged + kill.fireballsTaken}`} good={kill.fireballsTaken === 0} /> : null}
            {kill.bombsDodged + kill.bombsTaken > 0 ? <Row name="Firebombs dodged" value={`${kill.bombsDodged}/${kill.bombsDodged + kill.bombsTaken}`} good={kill.bombsTaken === 0} /> : null}
            {kill.spawnTicks.length > 0 ? <Row name="Spawn killed after" value={kill.spawnTicks.map(seconds).join(", ")} /> : null}
            {kill.spawnExplosions > 0 ? <Row name="Spawn explosions" value={String(kill.spawnExplosions)} good={false} /> : null}
            {taken.length > 0 ? <p style={{ ...dim, marginTop: 4 }}>Damage taken</p> : null}
            {taken.map((s) => (
                <Row key={s} name={SOURCE_NAMES[s]} value={String(kill.taken[s])} />
            ))}
        </>
    );
}

function Panel({ region }: { region: VorkathRegion }) {
    useTicking();
    const controller = region.controller;
    if (!controller) return null;
    const fight = controller.fight;
    const player = region.players[0];
    const antifire = player ? PLAYER_ANTIFIRE.get(player) : undefined;
    const offhand = player?.equipment.offhand;
    const shielded = offhand instanceof DragonfireWard || offhand instanceof AntiDragonShield;
    const kills = fight.record;
    const best = kills.length > 0 ? Math.min(...kills.map((k) => k.ticks)) : 0;
    const shown = fight.phase === "asleep" && kills.length > 0 ? kills[kills.length - 1] : fight.current;
    return (
        <div>
            <Row name="Antifire" value={antifire && antifire.ticks > 0 ? clock(antifire.ticks) : "none"} good={!!antifire && antifire.ticks > 0} />
            {player && !shielded ? <p style={{ ...dim, color: "#ff981f" }}>No dragonfire shield: pray Protect from Magic, or his dragonfire hits up to 60 through antifire.</p> : null}
            {controller.venom.active ? <Row name="Venom" value={`next hit ${controller.venom.damage}`} good={false} /> : null}
            <p style={label}>{fight.phase === "asleep" && kills.length > 0 ? `Last kill (${seconds(shown.ticks)})` : `This kill (${seconds(shown.ticks)})`}</p>
            <KillStats kill={shown} />
            {kills.length > 0 ? (
                <>
                    <p style={label}>Kills</p>
                    <Row name="Kill count" value={String(kills.length)} />
                    <Row name="Best time" value={seconds(best)} />
                </>
            ) : null}
        </div>
    );
}

/** His state, hitpoints and how many attacks until which special; acid and the spawn as alerts. */
function live(region: VorkathRegion): LiveInfo | null {
    const controller = region.controller;
    if (!controller) return null;
    const fight = controller.fight;
    const special = fight.nextSpecial === "acid" ? "acid walk" : "zombified spawn";
    const title = fight.phase === "asleep" ? "Asleep" : fight.phase === "waking" ? "Waking up" : fight.phase === "dying" ? "Dead" : "Fighting";
    const n = controller.attacksUntilSpecial;
    return {
        title,
        hp: fight.phase === "asleep" ? undefined : { now: fight.vorkath.hp, max: fight.vorkath.maxHp },
        alert:
            fight.phase === "asleep"
                ? "Poke him to start."
                : fight.acid
                  ? "Acid! Keep walking on clean tiles."
                  : fight.spawnPhase
                    ? "Frozen: kill the spawn with Crumble Undead."
                    : undefined,
        next: fight.phase !== "fighting" || fight.acid || fight.spawnPhase ? undefined : n === 0 ? `Next: ${special}` : `${n} attack${n === 1 ? "" : "s"}, then ${special}`,
        tip: "Woox walk the acid: step one tile beside your last, attack, step back.",
    };
}

/** For the death screen: how long you lasted, his hitpoints left and what hurt most. */
function deathNotes(region: VorkathRegion): string[] {
    const fight = region.controller?.fight;
    if (!fight || fight.current.ticks === 0) return [];
    const kill = fight.current;
    const notes = [`You lasted ${clock(kill.ticks)}.`];
    if (fight.phase === "fighting") notes.push(`Vorkath had ${fight.vorkath.hp} of ${fight.vorkath.maxHp} hitpoints left.`);
    const worst = (Object.keys(SOURCE_NAMES) as DamageSource[]).sort((a, b) => kill.taken[b] - kill.taken[a])[0];
    if (kill.taken[worst] > 0) notes.push(`Most damage from ${SOURCE_NAMES[worst].toLowerCase()}: ${kill.taken[worst]}.`);
    return notes;
}

export default bossSim<VorkathRegion>({
    create: (loadouts, params) => new VorkathRegion(loadouts ?? VORKATH_LOADOUTS, params),
    loadouts: VORKATH_LOADOUTS,
    Panel,
    live,
    deathNotes,
    drills: {
        acid: (region) => new AcidWalk(region.controller!.fight),
        spawn: (region) => new SpawnKill(region.controller!.fight),
    },
    sourceNames: SOURCE_NAMES,
    kills: (region) => region.controller?.fight.record.length ?? 0,
    setup: [
        startChoice([
            { value: "start", label: "Regular" },
            { value: "acid", label: "Acid first" },
            { value: "spawn", label: "Spawn first" },
        ]),
    ],
    /** Acid or spawn first: his first attack once awake is that special instead of six regular ones. */
    applyStart: (region, start) => {
        const fight = region.controller?.fight;
        if (!fight || fight.phase !== "fighting") return false;
        fight.nextSpecial = start as Special;
        fight.standardsDone = STANDARD_BEFORE_SPECIAL;
        return true;
    },
});
