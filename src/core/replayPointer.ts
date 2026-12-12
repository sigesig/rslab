/** The mouse as recorded alongside a replay; positions are fractions of the game canvas, NaN when off it. */
export interface PointerSamples {
    readonly times: readonly number[];
    readonly xs: readonly number[];
    readonly ys: readonly number[];
}

export interface Click {
    readonly time: number;
    readonly x: number;
    readonly y: number;
    readonly button: "left" | "right";
}

/** Two samples further apart than this weren't one movement: the pointer holds still in between. */
const GLIDE_MS = 50;
/** How long a click marker stays on screen. */
export const CLICK_MARK_MS = 600;

/** Index of the last sample at or before [time], or -1. */
function sampleAt(times: ArrayLike<number> | readonly { time: number }[], time: number): number {
    const timeOf = (i: number) => {
        const entry = times[i];
        return typeof entry === "number" ? entry : entry.time;
    };
    let low = 0;
    let high = times.length - 1;
    let found = -1;
    while (low <= high) {
        const middle = (low + high) >> 1;
        if (timeOf(middle) <= time) {
            found = middle;
            low = middle + 1;
        } else high = middle - 1;
    }
    return found;
}

/** Where the mouse was at [time] (ms on the recording's clock), gliding between close samples; null off the canvas. */
export function pointerAt(samples: PointerSamples, time: number): { x: number; y: number } | null {
    const i = sampleAt(samples.times, time);
    if (i < 0) return null;
    const x = samples.xs[i];
    const y = samples.ys[i];
    if (Number.isNaN(x)) return null;
    const next = i + 1;
    if (next < samples.times.length && !Number.isNaN(samples.xs[next])) {
        const gap = samples.times[next] - samples.times[i];
        if (gap > 0 && gap <= GLIDE_MS) {
            const t = (time - samples.times[i]) / gap;
            return { x: x + (samples.xs[next] - x) * t, y: y + (samples.ys[next] - y) * t };
        }
    }
    return { x, y };
}

/** Clicks still showing at [time], with how far through their marker they are (0 just clicked, 1 gone). */
export function clicksShowing(clicks: readonly Click[], time: number): { click: Click; age: number }[] {
    const shown: { click: Click; age: number }[] = [];
    for (let i = sampleAt(clicks, time); i >= 0; i--) {
        const age = (time - clicks[i].time) / CLICK_MARK_MS;
        if (age >= 1) break;
        shown.push({ click: clicks[i], age });
    }
    return shown;
}
