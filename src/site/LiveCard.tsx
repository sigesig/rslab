import React from "react";
import type { Region } from "osrs-sdk";
import { usePoll } from "../boss-kit/hooks";

export type PrayStyle = "melee" | "ranged" | "magic";

/** What the top of a fight's sidebar shows mid-fight: where the fight is and what to do about it. */
export interface LiveInfo {
    /** Phase, form or state, e.g. "Phase 2: Electric". */
    title: string;
    colour?: string;
    hp?: { now: number; max: number; label?: string; fill?: string };
    /** The protection prayer to be on now; null says none helps. */
    pray?: PrayStyle | null;
    /** What comes next, e.g. "Special in 2 attacks". */
    next?: string;
    /** Something to act on right now, drawn in yellow. */
    alert?: string;
    tip?: string;
}

const PRAY_NAMES: Record<PrayStyle, string> = { melee: "Protect from Melee", ranged: "Protect from Missiles", magic: "Protect from Magic" };

/** The live card at the top of a sim's sidebar, refreshed a few times a tick. */
export function LiveCard<R extends Region>({ region, live }: { region: R; live: (region: R) => LiveInfo | null }) {
    usePoll(150);
    const info = live(region);
    if (!info) return null;
    const hp = info.hp && info.hp.max > 0 ? Math.max(0, Math.min(1, info.hp.now / info.hp.max)) : null;
    return (
        <div className="live-card" aria-live="polite">
            <p className="live-title" style={info.colour ? { color: info.colour } : undefined}>
                {info.title}
            </p>
            {info.hp && hp !== null ? (
                <div className="live-hp" title="Boss hitpoints">
                    <i style={{ width: `${hp * 100}%`, ...(info.hp.fill ? { background: info.hp.fill } : {}) }} />
                    <span>
                        {info.hp.label ?? ""}
                        {info.hp.now} / {info.hp.max}
                    </span>
                </div>
            ) : null}
            {info.alert ? <p className="live-alert">{info.alert}</p> : null}
            {info.pray !== undefined || info.next ? (
                <div className="live-next">
                    {info.pray !== undefined ? (
                        <span className={`live-pray${info.pray ? "" : " none"}`} title={info.pray ? PRAY_NAMES[info.pray] : "No prayer helps"}>
                            {info.pray ? <img src={`site-sprites/overhead-${info.pray}.png`} alt={PRAY_NAMES[info.pray]} /> : "–"}
                        </span>
                    ) : null}
                    <span className="live-next-text">
                        {info.pray !== undefined ? <span className="live-pray-name">{info.pray ? PRAY_NAMES[info.pray] : "No prayer helps"}</span> : null}
                        {info.next ? <span className="live-next-line">{info.next}</span> : null}
                    </span>
                </div>
            ) : null}
            {info.tip ? <p className="live-tip">{info.tip}</p> : null}
        </div>
    );
}
