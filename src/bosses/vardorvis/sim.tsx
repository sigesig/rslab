import React, { useMemo } from "react";
import { bossSim } from "../../site/bossSim";
import type { LiveInfo } from "../../site/LiveCard";
import { usePoll } from "../../boss-kit/hooks";
import { DT2_MODE, startChoice } from "../../site/practice/choices";
import { ModelStrip, spriteNamed } from "../../boss-kit/ModelStrip";
import SPRITES from "./sprites.json";
import { VardorvisRegion, vardorvisLoadout, vardorvisScytheLoadout } from "./VardorvisRegion";
import { ENRAGE_FRACTION, MODES, VardorvisMode } from "./vardorvis";

const modeOf = (params: URLSearchParams): VardorvisMode => (params.get("mode") === "awakened" ? "awakened" : "normal");

/** The strangle's spore layer, laid out like vardorvis_qte: 12 cells of 240x144, spores at random cells. */
const QTE_WIDTH = 240;
const QTE_HEIGHT = 144;
const SPORE = 48;
const CELL_W = (QTE_WIDTH - 20) / 4;
const CELL_H = (QTE_HEIGHT - 20) / 3;

function sporePositions(count: number, seed: number) {
    let state = seed >>> 0 || 1;
    const next = (bound: number) => {
        state = (Math.imul(state, 1103515245) + 12345) >>> 0;
        return bound <= 0 ? 0 : (state >>> 8) % (bound + 1);
    };
    const cells = Array.from({ length: 12 }, (_, i) => i);
    for (let i = 11; i > 0; i--) {
        const j = next(i);
        [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    return cells.slice(0, count).map((cell) => ({
        x: Math.floor(CELL_W * (cell % 4)) + 10 + next(Math.floor(CELL_W) - SPORE),
        y: Math.floor(CELL_H * Math.floor(cell / 4)) + 10 + next(Math.floor(CELL_H) - SPORE),
    }));
}

function Strangle({ region }: { region: VardorvisRegion }) {
    usePoll(50);
    const fight = region.controller?.fight;
    const strangle = fight?.strangle ?? null;
    const seed = useMemo(() => Math.floor(Math.random() * 2 ** 31), [strangle]);
    if (!fight || !strangle) return null;
    const spots = sporePositions(strangle.spores.length, seed);
    return (
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
            <ModelStrip sprite={BACKGROUND} style={LAYER} />
            <ModelStrip sprite={TENTACLES} style={LAYER} />
            <div
                style={{
                    position: "absolute",
                    left: "50%",
                    top: "50%",
                    width: QTE_WIDTH,
                    height: QTE_HEIGHT,
                    transform: "translate(-50%, -50%)",
                    pointerEvents: "auto",
                }}
            >
                {strangle.spores.map((alive, i) =>
                    alive ? (
                        <div
                            key={i}
                            title="Destroy"
                            style={{ position: "absolute", left: spots[i].x, top: spots[i].y, width: SPORE, height: SPORE, cursor: "pointer" }}
                            onMouseDown={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                fight.destroySpore(i);
                            }}
                        >
                            <ModelStrip sprite={SPORE_SPRITE} fadeInMs={SPORE_FADE_MS} style={SPORE_MODEL} />
                        </div>
                    ) : null,
                )}
            </div>
        </div>
    );
}

const BACKGROUND = spriteNamed(SPRITES, "vardorvis-qte-background");
const TENTACLES = spriteNamed(SPRITES, "vardorvis-qte-tentacles");
const SPORE_SPRITE = spriteNamed(SPRITES, "vardorvis-spore");
/** vardorvis_qte_fade takes 15 transparency off per client tick, from 255. */
const SPORE_FADE_MS = Math.ceil(255 / 15) * 20;
/** The spore model is bigger than its 48px button; interface models aren't clipped to their component. */
const SPORE_MODEL: React.CSSProperties = {
    position: "absolute",
    left: (SPORE - SPORE_SPRITE.width) / 2,
    top: (SPORE - SPORE_SPRITE.height) / 2,
    width: SPORE_SPRITE.width,
    height: SPORE_SPRITE.height,
    pointerEvents: "none",
};

/** The QTE's background glow and tentacles: square models as wide as the game view, centred on it. */
const LAYER: React.CSSProperties = { position: "absolute", left: "50%", top: "50%", width: "100%", aspectRatio: "1", transform: "translate(-50%, -50%)" };

function Panel({ region }: { region: VardorvisRegion }) {
    usePoll(300);
    const fight = region.controller?.fight;
    const mode = region.mode;
    const rules = MODES[mode];
    return (
        <div style={{ fontSize: 13 }}>
            <p style={{ color: "#9f9f9f", margin: "2px 0" }}>
                Strength {fight?.strength ?? rules.strength[0]}, defence {fight?.defence ?? rules.defence[0]}
            </p>
            {region.controller && region.controller.killSeconds > 0 ? (
                <p style={{ color: "#ffffff", margin: "2px 0" }}>{fight?.dead ? "Kill" : "Time"} {formatSeconds(region.controller.killSeconds)}</p>
            ) : null}
        </div>
    );
}

/** Hitpoints, Protect from Melee for his axes and swings, and the bleed as an alert. */
function live(region: VardorvisRegion): LiveInfo | null {
    const fight = region.controller?.fight;
    const rules = MODES[region.mode];
    if (!fight) return null;
    return {
        title: fight.dead ? "Dead" : fight.enraged ? "Enraged" : "Fighting",
        colour: fight.enraged ? "#ff0000" : undefined,
        hp: { now: fight.boss.hp, max: rules.hitpoints },
        pray: fight.dead ? undefined : "melee",
        alert: fight.bleeding ? "Bleeding: stand still" : undefined,
    };
}

function formatSeconds(s: number) {
    return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

export default bossSim({
    create: (loadouts, params) => new VardorvisRegion(loadouts ?? [vardorvisLoadout], modeOf(params)),
    loadouts: [vardorvisLoadout, vardorvisScytheLoadout],
    Panel,
    live,
    phaseNow: (region) => (region.controller?.fight.enraged ? "enrage" : null),
    Overlay: Strangle,
    kills: (region) => region.controller?.fight.dead ? 1 : 0,
    setup: [
        DT2_MODE,
        startChoice([
            { value: "start", label: "Full hitpoints" },
            { value: "enrage", label: "Near enrage" },
        ]),
    ],
    /** Near enrage: a third of his hitpoints left, so the first hit that lands enrages him. */
    applyStart: (region) => {
        const fight = region.controller?.fight;
        if (!fight) return false;
        fight.boss.hp = Math.ceil(fight.boss.maxHp * ENRAGE_FRACTION);
        return true;
    },
});
