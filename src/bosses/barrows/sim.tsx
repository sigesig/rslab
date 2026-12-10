import React, { useState } from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { ChoiceButton } from "../../site/ui";
import { usePoll } from "../../boss-kit/hooks";
import { SetupChoice } from "../../site/practice/choices";
import { ModelStrip, ModelSprite, spriteNamed } from "../../boss-kit/ModelStrip";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { type BarrowsController, BarrowsRegion } from "./BarrowsRegion";
import { BROTHERS, BROTHER_KEYS, PUZZLES, moundAt } from "./barrows";
import { barrowsLoadouts } from "./loadouts";
import SPRITES from "./sprites.json";
import "./BarrowsItems";

const sprites = SPRITES as ModelSprite[];

const intParam = (params: URLSearchParams, key: string) => {
    const value = Number(params.get(key));
    return params.has(key) && Number.isInteger(value) ? value : undefined;
};

const WHERE = { surface: "On the hills", crypt: "In the crypts", tunnels: "In the tunnels" } as const;

/** The barrows interfaces' olive (barrows_puzzle, barrows_overlay). */
const OLIVE = "#4d4d2f";
const OLIVE_TEXT = "#7d7d4b";

function Panel({ region }: { region: BarrowsRegion }) {
    usePoll(300);
    const [reveal, setReveal] = useState(false);
    const c = region.controller;
    if (!c) return null;
    const run = c.run;
    return (
        <div style={{ fontSize: 13 }}>
            <p style={{ color: "#ff981f", margin: "6px 0 2px" }}>Brothers</p>
            {BROTHER_KEYS.map((key) => (
                <p key={key} style={{ color: run.slain.has(key) ? "#00ff00" : "#ffffff", margin: "1px 0" }}>
                    {run.slain.has(key) ? "✓ " : ""}
                    {BROTHERS[key].name}
                    {reveal && run.hidden === key ? " (tunnel)" : ""}
                </p>
            ))}
            <p style={{ color: "#ff981f", margin: "6px 0 2px" }}>Rewards potential</p>
            <p style={{ color: "#ffffff", margin: "2px 0" }}>
                {c.potentialPercent}% ({run.potential} / 1,012){run.puzzleSolved ? " · puzzle solved" : ""}
            </p>
            <p style={{ color: "#9f9f9f", margin: "2px 0" }}>
                Chests: {c.chests}
                {c.lastRun !== null ? ` · last trip ${(c.lastRun * 0.6).toFixed(0)}s` : ""}
            </p>
            <ChoiceButton on={reveal} onClick={() => setReveal(!reveal)}>
                Show tunnel crypt
            </ChoiceButton>
        </div>
    );
}

/** What to do next: the brothers wait in their crypts under the mounds, not on the hills. */
function tipFor(c: BarrowsController): string {
    if (c.area === "tunnels") return "Find the chest in the middle room.";
    if (c.area === "crypt") return "Search the sarcophagus to wake the brother; one of the six hides the tunnel instead.";
    const on = moundAt(c.here());
    if (on) return `On ${BROTHERS[on].name.split(" ")[0]}'s mound: Dig with the spade to drop into his crypt.`;
    return "Walk onto a brother's mound and Dig with the spade. He waits in his crypt below, not on the hill.";
}

/** Where you are and what to do there; the brother who's up, with the prayer his style needs. */
function live(region: BarrowsRegion): LiveInfo | null {
    const c = region.controller;
    if (!c) return null;
    const out = c.brotherOut;
    const brother = out ? BROTHERS[out] : null;
    return {
        title: brother ? brother.name : WHERE[c.area],
        pray: brother ? brother.style : undefined,
        next: brother ? `${c.run.slain.size} of 6 slain` : undefined,
        tip: brother ? undefined : tipFor(c),
    };
}

/** The in-game barrows_overlay: brothers with a tick once slain, and the rewards potential. */
function BrotherOverlay({ region }: { region: BarrowsRegion }) {
    const c = region.controller;
    if (!c) return null;
    const tick = spriteNamed(sprites, "barrows-tick");
    return (
        <div style={{ position: "absolute", right: 200, bottom: 330, pointerEvents: "none", font: "16px Stats_12", textShadow: "1px 1px 0 black" }}>
            {BROTHER_KEYS.map((key) => (
                <div key={key} style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 3, height: 17, color: "#ff981f" }}>
                    {BROTHERS[key].name.split(" ")[0]}
                    <ModelStrip sprite={tick} style={{ width: 17, height: 17, visibility: c.run.slain.has(key) ? "visible" : "hidden" }} />
                </div>
            ))}
            <div style={{ color: OLIVE_TEXT, marginTop: 4, textAlign: "right" }}>Rewards potential: {c.potentialPercent}%</div>
        </div>
    );
}

/** barrows_puzzle (if 25): 512 x 334 over the game, three shapes and a "?", then three to choose from. */
function PuzzleWindow({ region }: { region: BarrowsRegion }) {
    const c = region.controller;
    const puzzle = c?.puzzle;
    if (!c || !puzzle) return null;
    const box = (i: number) => ({ position: "absolute" as const, inset: i, border: `1px solid ${OLIVE}`, opacity: (255 - (125 + (7 - i) * 18)) / 255 });
    const label = { font: "14px Stats_11", color: OLIVE_TEXT, textShadow: "1px 1px 0 black" };
    return (
        <div style={{ position: "absolute", left: "40%", top: "42%", width: 512, height: 334, transform: "translate(-50%, -50%)" }}>
            <div style={{ position: "absolute", inset: 7, background: OLIVE, opacity: (255 - 125) / 255 }} />
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} style={box(i)} />
            ))}
            <div style={{ position: "absolute", left: (512 - 355) / 2, top: 66, width: 355, height: 93, display: "flex" }}>
                {PUZZLES[puzzle.type].shown.map((model, i) => (
                    <div key={model} style={{ position: "relative", width: 93, height: 93 }}>
                        <ModelStrip sprite={spriteNamed(sprites, `barrows-puzzle-${model}`)} style={{ width: 93, height: 93 }} />
                        <span style={{ ...label, position: "absolute", left: 0, top: 0 }}>{i + 1}.</span>
                    </div>
                ))}
                <div style={{ position: "relative", width: 76, height: 93 }}>
                    <ModelStrip sprite={spriteNamed(sprites, "barrows-puzzle-next")} style={{ width: 76, height: 93 }} />
                    <span style={{ ...label, position: "absolute", left: 0, top: 0 }}>4.</span>
                </div>
            </div>
            <div style={{ ...label, position: "absolute", left: 0, right: 0, top: 167 - 12, height: 25, textAlign: "center", lineHeight: "25px" }}>
                Which is the next shape in the above sequence?
            </div>
            {puzzle.choices.map((model, i) => (
                <PuzzleChoice key={model} model={model} left={i === 0 ? 70 : i === 1 ? (512 - 95) / 2 : 512 - 70 - 95} onSelect={() => c.answer(model)} />
            ))}
        </div>
    );
}

function PuzzleChoice({ model, left, onSelect }: { model: number; left: number; onSelect: () => void }) {
    const [hover, setHover] = useState(false);
    return (
        <div
            title="Select"
            onClick={onSelect}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            style={{ position: "absolute", left, bottom: 25, width: 95, height: 95, cursor: "pointer", outline: hover ? `1px solid ${OLIVE}` : "none" }}
        >
            <ModelStrip sprite={spriteNamed(sprites, `barrows-puzzle-${model}`)} style={{ position: "absolute", left: 1, top: 1, width: 93, height: 93 }} />
        </div>
    );
}

/** A dialogue in the chatbox: the message, then Select an Option. */
function PromptBox({ region }: { region: BarrowsRegion }) {
    const c = region.controller;
    const prompt = c?.prompt;
    if (!prompt) return null;
    return (
        <div style={{ position: "absolute", left: 6, bottom: 40, width: 500, padding: "8px 0", background: "#c8b897", border: "2px solid #5a4a33", font: "16px Stats_12", textAlign: "center" }}>
            <div style={{ color: "#000000", marginBottom: 6 }}>{prompt.text}</div>
            <div style={{ color: "#800000" }}>Select an Option</div>
            {prompt.options.map((o) => (
                <PromptOption key={o.label} label={o.label} onChoose={o.choose} />
            ))}
        </div>
    );
}

function PromptOption({ label, onChoose }: { label: string; onChoose: () => void }) {
    const [hover, setHover] = useState(false);
    return (
        <div onClick={onChoose} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} style={{ cursor: "pointer", color: hover ? "#ffffff" : "#000000", padding: "2px 0" }}>
            {label}
        </div>
    );
}

/** The chest's reward window (barrows_reward): what came out of it. */
function RewardWindow({ region }: { region: BarrowsRegion }) {
    const c = region.controller;
    const reward = c?.reward;
    if (!c || !reward) return null;
    return (
        <div
            className="steel"
            style={{ position: "absolute", left: "40%", top: "40%", transform: "translate(-50%, -50%)", width: 300, padding: "14px 20px", background: "#3e3529", border: "2px solid #6b5b3e", color: "#ff981f", textShadow: "1px 1px 0 black", font: "16px Stats_12" }}
        >
            <div style={{ textAlign: "center", marginBottom: 8 }}>Barrows chest</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center" }}>
                {reward.map((item, i) => (
                    <div key={i} title={item.name} style={{ position: "relative", width: 36, height: 32 }}>
                        <img src={`item-icons/${gv(item.obj as Gameval)}.png`} alt={item.name} style={{ width: 36, height: 32 }} />
                        {item.count > 1 ? <span style={{ position: "absolute", left: 0, top: -2, color: "#ffff00", font: "14px Stats_11" }}>{item.count.toLocaleString()}</span> : null}
                    </div>
                ))}
            </div>
            <div style={{ color: "#ffffff", marginTop: 8, textAlign: "center", fontSize: 14 }}>{reward.map((item) => `${item.count > 1 ? `${item.count.toLocaleString()} x ` : ""}${item.name}`).join(", ")}</div>
            <button type="button" style={{ padding: 4, fontSize: 13, marginTop: 8 }} onClick={() => c.closeReward()}>
                Close
            </button>
        </div>
    );
}

function Overlay({ region }: { region: BarrowsRegion }) {
    usePoll(100);
    return (
        <>
            <BrotherOverlay region={region} />
            <PromptBox region={region} />
            <PuzzleWindow region={region} />
            <RewardWindow region={region} />
        </>
    );
}

/** The hills are the real start; a brother's crypt starts with him up, the tunnels with the other five slain. */
const START: SetupChoice = {
    param: "at",
    label: "Start at",
    start: true,
    options: [
        { value: "", label: "Hills" },
        ...BROTHER_KEYS.map((key) => ({ value: key, label: key[0].toUpperCase() + key.slice(1) })),
        { value: "tunnels", label: "Tunnels" },
    ],
};

export default bossSim({
    create: (loadouts, params) => new BarrowsRegion(loadouts ?? [barrowsLoadouts[0]], intParam(params, "seed"), params.get("at") ?? undefined),
    loadouts: barrowsLoadouts,
    Panel,
    live,
    Overlay,
    kills: (region) => region.controller?.run.looted ? 1 : 0,
    setup: [START],
});
