import React, { useState } from "react";
import { createPortal } from "react-dom";
import type { BossCard } from "../card";
import { useEscape } from "../dialogs";
import { DrillCard, bestOf, chosenDrill, drillUrl, drillsOf } from "./drills";

/** Plain React and CSS (no engine), so the homescreen and the sims show the same window; the frame is the guide's. */
const CSS = `
@font-face { font-family: 'GuidePlain12'; src: url(fonts/RuneScape-Plain-12.woff2) format("woff2"); }
.drills-shade { position: fixed; inset: 0; z-index: 20000; display: flex; align-items: center; justify-content: center; background: rgba(0, 0, 0, 0.6); }
.drills-window {
  position: relative; box-sizing: border-box; width: min(560px, calc(100vw - 24px)); max-height: calc(100vh - 24px); display: flex; flex-direction: column;
  border-style: solid; border-width: 30px 25px; border-image: url(site-sprites/steel-border.png) 30 25 fill / 30px 25px repeat;
  background: #3e3529 url(site-sprites/backing-dark.png) repeat; image-rendering: pixelated;
  color: #fff; text-shadow: 1px 1px 0 #000; font: 16px 'GuidePlain12', monospace;
}
.drills-title { position: absolute; top: -24px; left: 0; right: 0; text-align: center; color: #ff981f; font: 16px 'OSRS', monospace; }
.drills-close { position: absolute; top: -27px; right: -18px; width: 24px; height: 22px; border: 0; background: none; color: #ff981f; font: 18px 'OSRS', monospace; text-shadow: 1px 1px 0 #000; cursor: pointer; }
.drills-close:hover { color: #ffff00; }
.drills-list { display: grid; gap: 6px; overflow-y: auto; padding: 4px 2px; }
.drill-row { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; align-items: center; padding: 8px 10px; background: rgba(0, 0, 0, 0.28); box-shadow: inset 1px 1px 0 #0e0c09, inset -1px -1px 0 #4b4135; }
.drill-row-name { color: #ff981f; font: 18px 'OSRS', monospace; }
.drill-row-goal { grid-column: 1; }
.drill-row-best { grid-column: 1; color: #c8b89a; }
.drill-row-best b { color: #00ff00; font-weight: normal; }
.drill-start {
  grid-column: 2; grid-row: 1 / span 3; min-width: 76px; padding: 4px 6px 3px; text-align: center; text-decoration: none; color: #ff981f; font: 16px 'OSRS', monospace;
  border-style: solid; border-width: 9px; border-image: url(site-sprites/stone-button.png) 9 / 9px repeat; background: #3e352a padding-box;
}
.drill-start:hover { color: #ffff00; }
`;

function Row({ boss, drill, on }: { boss: string; drill: DrillCard; on: boolean }) {
    const best = bestOf(boss, drill.key);
    return (
        <div className="drill-row">
            <span className="drill-row-name">{drill.name}</span>
            <span className="drill-row-goal">{drill.goal}</span>
            <span className="drill-row-best">
                {best ? (
                    <>
                        Best: <b>{best.ok}</b> of {best.total} clean
                        {drill.points ? `, ${best.points} ${drill.points}` : ""}
                    </>
                ) : (
                    `${drill.rounds} ${drill.round}s, not tried yet`
                )}
            </span>
            <a className="drill-start" href={drillUrl(boss, drill.key)}>
                {on ? "Restart" : "Start"}
            </a>
        </div>
    );
}

function DrillsWindow({ card, onClose }: { card: BossCard; onClose: () => void }) {
    useEscape(true, onClose);
    const on = chosenDrill(card.key, new URLSearchParams(window.location.search));
    return createPortal(
        <div className="drills-shade" onClick={(event) => event.currentTarget === event.target && onClose()}>
            <style>{CSS}</style>
            <div className="drills-window" role="dialog" aria-modal="true" aria-label={`${card.name} drills`}>
                <div className="drills-title">{card.name}: practise one mechanic</div>
                <button type="button" className="drills-close" aria-label="Close" onClick={onClose}>
                    ✕
                </button>
                <div className="drills-list">
                    {drillsOf(card.key).map((drill) => (
                        <Row key={drill.key} boss={card.key} drill={drill} on={drill === on} />
                    ))}
                    {on ? (
                        <div className="drill-row">
                            <span className="drill-row-name">Full fight</span>
                            <span className="drill-row-goal">Leave the drill and fight {card.name} from the start.</span>
                            <a className="drill-start" href={drillUrl(card.key, null)}>
                                Fight
                            </a>
                        </div>
                    ) : null}
                </div>
            </div>
        </div>,
        document.body,
    );
}

/** A button that opens [card]'s drills, or nothing when the boss has none. */
export function DrillsButton({ card, render }: { card: BossCard; render: (open: () => void, count: number) => React.ReactNode }) {
    const [open, setOpen] = useState(false);
    const count = drillsOf(card.key).length;
    if (count === 0) return null;
    return (
        <>
            {render(() => setOpen(true), count)}
            {open ? <DrillsWindow card={card} onClose={() => setOpen(false)} /> : null}
        </>
    );
}
