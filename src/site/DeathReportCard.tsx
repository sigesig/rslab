import React from "react";
import { PRAYER_NAMES } from "../core/deathReport";
import type { DeathReport, ReportHit } from "../core/deathReport";
import type { Protection } from "../core/actors";

const ICONS: Record<Protection, string> = {
    melee: "site-sprites/overhead-melee.png",
    missiles: "site-sprites/overhead-ranged.png",
    magic: "site-sprites/overhead-magic.png",
};

/** What killed the player, what to do about it, and the hits that led up to it. */
export function DeathReportCard({ report }: { report: DeathReport }) {
    const { killer, hits, lesson } = report;
    return (
        <div className="death-report">
            <div className="death-killer">
                <p className="death-by">
                    Killed by <b>{killer.source}</b>
                </p>
                <p className="death-numbers">
                    It hit <span className="death-damage">{killer.damage}</span>
                    {killer.hp !== undefined ? <> and you had {killer.hp} hitpoints</> : null}
                </p>
                <Advice hit={killer} />
                {lesson && lesson !== killer ? (
                    <>
                        <p className="death-by death-low">
                            What got you low: <b>{lesson.source}</b>
                        </p>
                        <Advice hit={lesson} />
                    </>
                ) : null}
            </div>
            <table className="death-hits">
                <thead>
                    <tr>
                        <th>Last hits</th>
                        <th>Damage</th>
                        <th>Hitpoints</th>
                        <th>Your play</th>
                    </tr>
                </thead>
                <tbody>
                    {hits.map((hit, i) => (
                        <tr key={i} className={hit === killer ? "death-final" : undefined}>
                            <td>{hit.source}</td>
                            <td className="death-damage">{hit.damage}</td>
                            <td>{hit.hp !== undefined ? `${hit.hp} → ${Math.max(0, hit.hp - hit.damage)}` : ""}</td>
                            <td>
                                <Play hit={hit} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function Advice({ hit }: { hit: ReportHit }) {
    return (
        <div className="death-advice">
            {hit.protection && !hit.through ? <img src={ICONS[hit.protection]} alt={PRAYER_NAMES[hit.protection]} title={PRAYER_NAMES[hit.protection]} /> : null}
            <div>
                <p className="death-act">{hit.act}</p>
                {hit.note ? <p className="death-note">{hit.note}</p> : null}
            </div>
        </div>
    );
}

function Play({ hit }: { hit: ReportHit }) {
    if (hit.mistake === "prayer") {
        return (
            <span className="attempt-bad" title={hit.up ? `You had ${PRAYER_NAMES[hit.up]} up` : "You had no protection prayer up"}>
                {hit.up ? "Wrong prayer" : "No prayer"}
            </span>
        );
    }
    if (hit.mistake === "dodge") return <span className="death-dodge">Avoidable</span>;
    if (hit.through) return <span className="attempt-good">Right prayer</span>;
    return <span className="attempt-dim">Unavoidable</span>;
}
