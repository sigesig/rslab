import React from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { ChoiceGroup } from "../../site/ui";
import { setParam, usePoll } from "../../boss-kit/hooks";
import { TormentedRegion, formatSeconds } from "./TormentedRegion";
import { tormentedLoadouts } from "./loadouts";

const countOf = (params: URLSearchParams) => Math.max(1, Math.min(3, Number(params.get("demons")) || 1));
const seedOf = (params: URLSearchParams) => (params.has("seed") ? Number(params.get("seed")) >>> 0 : null);

function Panel({ region }: { region: TormentedRegion }) {
    usePoll(300);
    const controller = region.controller;
    const fight = controller?.fight;
    const prayed = fight && fight.autos > 0 ? Math.round((100 * fight.prayed) / fight.autos) : null;
    return (
        <div style={{ fontSize: 13 }}>
            <ChoiceGroup
                label="Demons"
                value={region.count}
                options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))}
                onPick={(n) => setParam("demons", String(n))}
            />
            {fight ? (
                <>
                    <p style={{ color: "#ffffff", margin: "6px 0 2px" }}>
                        Prayed {fight.prayed} / {fight.autos} attacks{prayed !== null ? ` (${prayed}%)` : ""}
                    </p>
                    <p style={{ color: "#ffffff", margin: "2px 0" }}>Fire bombs taken: {fight.bombHits}</p>
                    <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Damage taken: {fight.damageTaken}</p>
                    <p style={{ color: "#ffffff", margin: "2px 0" }}>Kills: {controller!.kills.length}</p>
                    {controller!.killSeconds > 0 ? <p style={{ color: "#ffffff", margin: "2px 0" }}>Time {formatSeconds(controller!.killSeconds)}</p> : null}
                    {controller!.kills.length > 0 ? (
                        <p style={{ color: "#9f9f9f", margin: "2px 0" }}>Best {formatSeconds(Math.min(...controller!.kills))}</p>
                    ) : null}
                </>
            ) : null}
        </div>
    );
}

const PROTECT = { melee: "Melee", ranged: "Missiles", magic: "Magic" } as const;

/** The demon fighting you: its hitpoints, the style it attacks with (what to pray) and the one it prays against. */
function live(region: TormentedRegion): LiveInfo | null {
    const fight = region.controller?.fight;
    const demon = fight?.demons.find((d) => d.alive && d.engaged) ?? fight?.demons.find((d) => d.alive);
    if (!fight || !demon) return null;
    const others = fight.demons.filter((d) => d.alive && d !== demon).length;
    return {
        title: `Demon ${demon.index + 1}${others ? ` (+${others} more)` : ""}`,
        hp: { now: demon.npc.hp, max: demon.npc.maxHp },
        pray: demon.engaged ? demon.style : undefined,
        next: `It prays Protect from ${PROTECT[demon.prayer]}: hit it with another style`,
        alert: fight.boundFor > 0 ? "Bound: fire bombs are coming, walk off them" : undefined,
    };
}

export default bossSim({
    create: (loadouts, params) => {
        const region = new TormentedRegion(loadouts ?? [tormentedLoadouts[0]], countOf(params));
        const seed = seedOf(params);
        if (seed !== null) region.seed = seed;
        return region;
    },
    loadouts: tormentedLoadouts,
    Panel,
    live,
    kills: (region) => region.controller?.kills.length ?? 0,
});
