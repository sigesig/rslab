import React from "react";
import { RuneScapeButton } from "osrs-sdk-react";
import { bossSim } from "../../site/bossSim";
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
            <p style={{ color: "#ff981f", margin: "2px 0" }}>Demons</p>
            <div style={{ display: "flex", gap: 4 }}>
                {[1, 2, 3].map((n) => (
                    <RuneScapeButton key={n} type="button" disabled={region.count === n} onClick={() => setParam("demons", String(n))}>
                        {n}
                    </RuneScapeButton>
                ))}
            </div>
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

export default bossSim({
    create: (loadouts, params) => {
        const region = new TormentedRegion(loadouts ?? [tormentedLoadouts[0]], countOf(params));
        const seed = seedOf(params);
        if (seed !== null) region.seed = seed;
        return region;
    },
    loadouts: tormentedLoadouts,
    Panel,
    kills: (region) => region.controller?.kills.length ?? 0,
});
