import React from "react";
import { bossSim } from "../../site/bossSim";
import type { SimModule } from "../../site/bossSim";
import type { LiveInfo, PrayStyle } from "../../site/LiveCard";
import { SetupChoice, startChoice } from "../../site/practice/choices";
import { usePoll } from "../hooks";
import { GWD_RESPAWN_TICKS, GwdChamber, GwdController, GwdFinish, GwdRegion, formatTicks } from "./chamber";

/** First kill: you come in through the door with everyone in the room. Next kill: you wait inside and they all respawn. */
export const GWD_START = startChoice([
    { value: "door", label: "First kill (door)" },
    { value: "respawn", label: "Next kill (respawn)" },
]);

/** What ends a run: the general, the whole room, or nothing (a trip: they keep respawning). */
export const GWD_FINISH: SetupChoice = {
    param: "finish",
    label: "Run ends",
    options: [
        { value: "general", label: "General dead" },
        { value: "room", label: "Whole room dead" },
        { value: "trip", label: "Trip (respawns)" },
    ],
};

/** Ticks you stand inside before a "next kill" respawn (guess: long enough to set up on your tile). */
export const NEXT_KILL_WAIT = 8;

const seedOf = (params: URLSearchParams) => (params.has("seed") ? Number(params.get("seed")) >>> 0 : null);

export interface GwdSimOptions {
    chamber: GwdChamber;
    /** The protection prayer the wiki has you on against the general right now, or null. */
    pray?: (c: GwdController) => PrayStyle | null;
    tip?: string;
    extraSetup?: SetupChoice[];
}

function Panel({ region }: { region: GwdRegion }) {
    usePoll(300);
    const c = region.controller;
    if (!c) return null;
    const prayed = c.attacks > 0 ? Math.round((100 * c.prayed) / c.attacks) : null;
    const guards = c.bodyguards.filter((s) => s.npc.alive).map((s) => s.member.name);
    return (
        <div style={{ fontSize: 13 }}>
            <p style={{ color: "#ffffff", margin: "6px 0 2px" }}>
                Kills: {c.kills}
                {c.killTicks.length ? ` (last ${formatTicks(c.killTicks[c.killTicks.length - 1])}, best ${formatTicks(Math.min(...c.killTicks))})` : ""}
            </p>
            <p style={{ color: "#ffffff", margin: "2px 0" }}>
                {c.general.member.name} attacks prayed: {c.prayed} / {c.attacks}
                {prayed !== null ? ` (${prayed}%)` : ""}
            </p>
            <p style={{ color: "#ffffff", margin: "2px 0" }}>Bodyguards up: {guards.length ? guards.join(", ") : "none"}</p>
        </div>
    );
}

/** The sim page of one god's chamber. */
export function gwdSim(options: GwdSimOptions): SimModule {
    const { chamber } = options;
    const live = (region: GwdRegion): LiveInfo | null => {
        const c = region.controller;
        if (!c) return null;
        const general = c.general;
        if (c.respawnAt >= 0) {
            const left = Math.max(0, c.respawnAt - c.fightTicks);
            return { title: `Respawn in ${(left * 0.6).toFixed(0)}s`, next: `${general.member.name} and any dead bodyguards come back together.` };
        }
        if (!general.npc.alive) return { title: `${general.member.name} dead`, colour: "#00ff00", next: c.bodyguards.some((s) => s.npc.alive) ? "Bodyguards still up" : undefined };
        const clock = c.killClock;
        return {
            title: general.member.name,
            hp: { now: general.npc.hp, max: general.npc.maxHp },
            pray: options.pray?.(c) ?? undefined,
            next: clock !== null ? `Kill time ${formatTicks(clock)}` : undefined,
            tip: options.tip,
        };
    };
    return bossSim<GwdRegion>({
        create: (loadouts, params) => {
            const finish = (params.get("finish") ?? "general") as GwdFinish;
            const respawn = params.get("phase") === "respawn";
            const region = new GwdRegion(loadouts ?? [], chamber, {
                finish: ["general", "room", "trip"].includes(finish) ? finish : "general",
                spawnDelay: respawn ? NEXT_KILL_WAIT : 0,
            });
            const seed = seedOf(params);
            if (seed !== null) region.seed = seed;
            return region;
        },
        loadouts: [],
        Panel,
        live,
        kills: (region) => region.controller?.kills ?? 0,
        setup: [GWD_START, GWD_FINISH, ...(options.extraSetup ?? [])],
        phaseNow: () => null,
        deathNotes: (region) => {
            const c = region.controller;
            if (!c) return [];
            const worst = [...c.taken.entries()].sort((a, b) => b[1] - a[1])[0];
            return [`${c.general.member.name} attacks prayed: ${c.prayed} / ${c.attacks}.`, ...(worst ? [`Most damage from ${worst[0]}: ${worst[1]}.`] : [])];
        },
    });
}

export { GWD_RESPAWN_TICKS };
