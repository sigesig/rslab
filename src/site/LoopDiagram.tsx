import React from "react";
import type { Step } from "./card";

export const STEP_COLOURS: Record<NonNullable<Step["kind"]> | "plain", string> = {
    melee: "#e0463a",
    ranged: "#5fc04a",
    magic: "#41a6ff",
    special: "#ffd23f",
    phase: "#c77dff",
    plain: "#c8b99a",
};

const WIDTH = 756;
const CHAR = 7.4;
const NODE_H = 26;

const nodeWidth = (step: Step) => Math.max(58, Math.round(step.label.length * CHAR + 26));

function Node({ step, x, y }: { step: Step; x: number; y: number }) {
    const w = nodeWidth(step);
    const colour = STEP_COLOURS[step.kind ?? "plain"];
    return (
        <g transform={`translate(${x - w / 2} ${y - NODE_H / 2})`}>
            <rect width={w} height={NODE_H} className="loop-node" />
            <rect width={4} height={NODE_H} fill={colour} />
            <text x={w / 2 + 2} y={NODE_H / 2 + 5} textAnchor="middle" className="loop-text">
                {step.label}
            </text>
        </g>
    );
}

/**
 * The fight at a glance. A boss's steps go round an ellipse clockwise from the top, the arrows
 * following it back to the start; a raid's steps run left to right.
 */
export function LoopDiagram({ steps, chain, icon }: { steps: Step[]; chain: boolean; icon: string }) {
    return (
        <>
            {chain ? <Chain steps={steps} /> : <Ring steps={steps} icon={icon} />}
            <ol className="loop-list well">
                {steps.map((step, i) => (
                    <li key={i} style={{ borderLeftColor: STEP_COLOURS[step.kind ?? "plain"] }}>
                        {step.label}
                    </li>
                ))}
                {chain ? null : <li className="loop-again">and again</li>}
            </ol>
        </>
    );
}

function Chain({ steps }: { steps: Step[] }) {
    const height = 58;
    const gap = 44;
    const widths = steps.map(nodeWidth);
    const total = widths.reduce((a, b) => a + b, 0) + gap * (steps.length - 1);
    const scale = Math.min(1, (WIDTH - 8) / total);
    let x = (WIDTH - total * scale) / 2;
    const centres = widths.map((w) => {
        const c = x + (w * scale) / 2;
        x += (w + gap) * scale;
        return c;
    });
    return (
        <svg className="loop well" viewBox={`0 0 ${WIDTH} ${height}`} role="img" aria-label={steps.map((s) => s.label).join(", then ")}>
            <defs>
                <Arrowhead />
            </defs>
            {centres.slice(0, -1).map((c, i) => (
                <line key={i} x1={c + (widths[i] * scale) / 2 + 3} x2={centres[i + 1] - (widths[i + 1] * scale) / 2 - 5} y1={height / 2} y2={height / 2} className="loop-arrow" markerEnd="url(#loop-head)" />
            ))}
            {steps.map((step, i) => (
                <g key={i} transform={`translate(${centres[i]} ${height / 2}) scale(${scale}) translate(${-centres[i]} ${-height / 2})`}>
                    <Node step={step} x={centres[i]} y={height / 2} />
                </g>
            ))}
        </svg>
    );
}

const ARROW_GAP = 9;
const ARC_SAMPLES = 120;

/** The stretch of the ring from one node to the next that neither node's box covers, or null when they all but touch. */
function arcBetween(at: (angle: number) => { x: number; y: number }, start: number, end: number, startWidth: number, endWidth: number) {
    const covers = (centre: number, width: number, p: { x: number; y: number }) => {
        const c = at(centre);
        return Math.abs(p.x - c.x) < width / 2 + ARROW_GAP && Math.abs(p.y - c.y) < NODE_H / 2 + ARROW_GAP;
    };
    const free = Array.from({ length: ARC_SAMPLES + 1 }, (_, i) => at(start + ((end - start) * i) / ARC_SAMPLES)).filter(
        (p) => !covers(start, startWidth, p) && !covers(end, endWidth, p),
    );
    const from = free[0];
    const to = free[free.length - 1];
    return from && Math.hypot(to.x - from.x, to.y - from.y) >= ARROW_GAP ? { from, to } : null;
}

function Ring({ steps, icon }: { steps: Step[]; icon: string }) {
    const height = 156;
    const cx = WIDTH / 2;
    const cy = height / 2;
    const rx = 250;
    const ry = 56;
    const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / steps.length;
    const at = (a: number) => ({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
    const arrows = steps.map((step, i) => {
        const next = (i + 1) % steps.length;
        return arcBetween(at, angle(i), angle(i + 1), nodeWidth(step), nodeWidth(steps[next]));
    });
    return (
        <svg className="loop well" viewBox={`0 0 ${WIDTH} ${height}`} role="img" aria-label={`${steps.map((s) => s.label).join(", then ")}, then again`}>
            <defs>
                <Arrowhead />
            </defs>
            {arrows.map((arrow, i) =>
                arrow ? <path key={i} d={`M ${arrow.from.x} ${arrow.from.y} A ${rx} ${ry} 0 0 1 ${arrow.to.x} ${arrow.to.y}`} className="loop-arrow" markerEnd="url(#loop-head)" /> : null,
            )}
            <image href={icon} x={cx - 25} y={cy - 25} width={50} height={50} className="loop-icon" />
            {steps.map((step, i) => {
                const p = at(angle(i));
                return <Node key={i} step={step} x={p.x} y={p.y} />;
            })}
        </svg>
    );
}

function Arrowhead() {
    return (
        <marker id="loop-head" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L8 4 L0 8 z" className="loop-head" />
        </marker>
    );
}
