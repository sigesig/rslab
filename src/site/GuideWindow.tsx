import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { BossCard, Step } from "./card";
import { STEP_COLOURS } from "./LoopDiagram";
import { GuideStep, guideOf, guideShot, partsOf } from "./guide";

/** Plain React and CSS (no engine), so the homescreen and the sims show the same window. */
const CSS = `
@font-face { font-family: 'GuidePlain12'; src: url(fonts/RuneScape-Plain-12.woff2) format("woff2"); }
@font-face { font-family: 'GuidePlain11'; src: url(fonts/RuneScape-Plain-11.woff2) format("woff2"); }
.guide-shade { position: fixed; inset: 0; z-index: 20000; display: flex; align-items: center; justify-content: center; background: rgba(0, 0, 0, 0.6); }
.guide-window {
  position: relative; box-sizing: border-box; width: min(950px, calc(100vw - 24px)); max-height: calc(100vh - 24px); display: flex; flex-direction: column;
  border-style: solid; border-width: 30px 25px; border-image: url(site-sprites/steel-border.png) 30 25 fill / 30px 25px repeat;
  background: #3e3529 url(site-sprites/backing-dark.png) repeat; image-rendering: pixelated;
  color: #fff; text-shadow: 1px 1px 0 #000; font: 16px 'GuidePlain12', monospace;
}
.guide-title { position: absolute; top: -24px; left: 0; right: 0; text-align: center; color: #ff981f; font: 16px 'OSRS', monospace; }
.guide-close { position: absolute; top: -27px; right: -18px; width: 24px; height: 22px; border: 0; background: none; color: #ff981f; font: 18px 'OSRS', monospace; text-shadow: 1px 1px 0 #000; cursor: pointer; }
.guide-close:hover { color: #ffff00; }
.guide-tabs { display: flex; flex-wrap: wrap; gap: 4px; padding: 2px 2px 8px; }
.guide-tabs .guide-tab { width: auto; flex: none; margin: 0; padding: 3px 8px; border: 0; background: rgba(0, 0, 0, 0.28); box-shadow: inset 1px 1px 0 #0e0c09, inset -1px -1px 0 #4b4135; color: #ff981f; font: 16px 'GuidePlain11', monospace; text-shadow: 1px 1px 0 #000; cursor: pointer; }
.guide-tabs .guide-tab:hover { color: #ffff00; }
.guide-tabs .guide-tab[aria-selected="true"] { background: #6b5c45; color: #ffff00; }
.guide-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 8px; overflow-y: auto; padding: 4px 2px; }
.guide-card { display: flex; flex-direction: column; gap: 5px; padding: 5px; background: rgba(0, 0, 0, 0.28); box-shadow: inset 1px 1px 0 #0e0c09, inset -1px -1px 0 #4b4135; }
.guide-pic { position: relative; aspect-ratio: 830 / 440; overflow: hidden; background: #1b1712; box-shadow: 0 0 0 1px #000; }
.guide-pic img { width: 100%; height: 100%; object-fit: cover; display: block; image-rendering: auto; }
.guide-ring { position: absolute; border: 2px solid #ffff00; border-radius: 50%; box-shadow: 0 0 0 1px #000, inset 0 0 0 1px #000; transform: translate(-50%, -50%); pointer-events: none; }
.guide-num { position: absolute; left: 4px; top: 4px; width: 22px; height: 22px; border-radius: 50%; background: #ffff00; color: #000; text-shadow: none; text-align: center; line-height: 23px; font: 16px 'OSRS', monospace; }
.guide-see { position: absolute; left: 4px; bottom: 4px; right: 4px; padding: 1px 6px; width: fit-content; background: rgba(0, 0, 0, 0.72); color: #ffff00; font: 16px 'GuidePlain11', monospace; }
.guide-act { display: flex; align-items: center; gap: 6px; font: 18px 'GuidePlain12', monospace; }
.guide-act::before { content: "\\25B6"; color: #ff981f; font-size: 13px; }
.guide-act img { width: 24px; height: 24px; image-rendering: pixelated; }
.guide-note { color: #c8b89a; font: 16px 'GuidePlain11', monospace; }
.guide-repeat { justify-content: center; align-items: center; text-align: center; }
.guide-repeat b { color: #ff981f; font: 20px 'OSRS', monospace; font-weight: normal; }
.guide-repeat ol { list-style: none; margin: 6px 0 0; padding: 0; display: flex; flex-direction: column; gap: 3px; }
.guide-repeat li { padding: 2px 10px; border-left: 4px solid; background: rgba(0, 0, 0, 0.3); text-align: left; }
.guide-open { cursor: pointer; }
`;

/** [n] is the card's number in its part, [shot] its number in the whole guide (which names the picture). */
function Pic({ boss, n, shot, step }: { boss: string; n: number; shot: number; step: GuideStep }) {
    const [missing, setMissing] = useState(false);
    const ring = step.shot?.ring;
    return (
        <div className="guide-pic">
            {missing || !step.shot ? null : <img src={guideShot(boss, shot)} alt="" onError={() => setMissing(true)} />}
            {ring && !missing ? <span className="guide-ring" style={{ left: `${ring[0]}%`, top: `${(ring[1] * 830) / 440}%`, width: `${ring[2] * 2}%`, aspectRatio: "1" }} /> : null}
            <span className="guide-num">{n}</span>
            <span className="guide-see">{step.see}</span>
        </div>
    );
}

/** The guide's cards (of one [part], if it has parts), then the fight's loop as "then repeat". */
export function GuideCards({ card, steps, part }: { card: BossCard; steps: GuideStep[]; part?: string }) {
    const shown = steps.map((step, i) => ({ step, shot: i + 1 })).filter(({ step }) => step.part === part);
    return (
        <div className="guide-cards">
            {shown.map(({ step, shot }, i) => (
                <div key={shot} className="guide-card">
                    <Pic boss={card.key} n={i + 1} shot={shot} step={step} />
                    <span className="guide-act">
                        {step.pray ? <img src={`site-sprites/overhead-${step.pray}.png`} alt="" /> : null}
                        {step.act}
                    </span>
                    {step.note ? <span className="guide-note">{step.note}</span> : null}
                </div>
            ))}
            {card.loop.length && !part ? (
                <div className="guide-card guide-repeat">
                    <b>Then repeat</b>
                    <ol>
                        {card.loop.map((loopStep: Step, i) => (
                            <li key={i} style={{ borderLeftColor: STEP_COLOURS[loopStep.kind ?? "plain"] }}>
                                {loopStep.label}
                            </li>
                        ))}
                    </ol>
                </div>
            ) : null}
        </div>
    );
}

/** [openAt] is the part to open on; the first one if it is not given or the guide has no such part. */
export function GuideWindow({ card, openAt, onClose }: { card: BossCard; openAt?: string; onClose: () => void }) {
    const steps = guideOf(card.key);
    const parts = partsOf(steps);
    const [part, setPart] = useState(openAt && parts.includes(openAt) ? openAt : parts[0]);
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    return createPortal(
        <div className="guide-shade" onClick={(event) => event.currentTarget === event.target && onClose()}>
            <style>{CSS}</style>
            <div className="guide-window" role="dialog" aria-modal="true" aria-label={`${card.name} guide`}>
                <div className="guide-title">{card.name}: see it, do it</div>
                <button type="button" className="guide-close" aria-label="Close" onClick={onClose}>
                    ✕
                </button>
                {parts.length ? (
                    <div className="guide-tabs" role="tablist">
                        {parts.map((name) => (
                            <button key={name} type="button" role="tab" aria-selected={name === part} className="guide-tab" onClick={() => setPart(name)}>
                                {name}
                            </button>
                        ))}
                    </div>
                ) : null}
                <GuideCards key={part} card={card} steps={steps} part={part} />
            </div>
        </div>,
        document.body,
    );
}

/**
 * A button that opens [card]'s guide (at [part]), or nothing when the boss has none (or guides are off).
 * [render] gets how long the guide is: "8 steps", or "13 rooms" for a raid.
 */
export function GuideButton({ card, part, render }: { card: BossCard; part?: string; render: (open: () => void, size: string) => React.ReactNode }) {
    const [open, setOpen] = useState(false);
    const steps = guideOf(card.key);
    if (steps.length === 0) return null;
    return (
        <>
            {render(() => setOpen(true), card.kind === "raid" ? `${partsOf(steps).length} rooms` : `${steps.length} steps`)}
            {open ? <GuideWindow card={card} openAt={part} onClose={() => setOpen(false)} /> : null}
        </>
    );
}
