const MIME_TYPES = ["video/mp4;codecs=avc1", "video/webm;codecs=vp8", "video/webm;codecs=vp9", "video/webm", "video/mp4"];
const FRAMES_PER_SECOND = 30;
const BITS_PER_SECOND = 2_500_000;
/** Longest stretch filmed per attempt (about 375 MB at the top bitrate); the stats still cover the whole fight. */
export const MAX_RECORDING_MS = 20 * 60 * 1000;

export const recordingSupported = typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement.prototype.captureStream === "function";

let stream: MediaStream | null = null;
let streamCanvas: HTMLCanvasElement | null = null;

function gameStream(): MediaStream | null {
    const canvas = document.getElementById("world");
    if (!(canvas instanceof HTMLCanvasElement)) return null;
    if (stream && streamCanvas === canvas) return stream;
    stream = canvas.captureStream(FRAMES_PER_SECOND);
    streamCanvas = canvas;
    return stream;
}

/** Shortest gap between two kept mouse positions: about one a frame at 60 fps. */
const POINTER_SAMPLE_MS = 16;

export interface PointerClick {
    readonly time: number;
    readonly x: number;
    readonly y: number;
    readonly button: "left" | "right";
}

/**
 * The mouse over the game canvas on the recording's clock (ms since filming began). Positions are fractions of
 * the canvas (0..1, so they fit the video at any size); NaN marks the mouse leaving it.
 */
export interface PointerTrack {
    readonly times: number[];
    readonly xs: number[];
    readonly ys: number[];
    readonly clicks: PointerClick[];
}

const mimeType = () => MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";

/**
 * Films the game canvas (3D view, prayer book, inventory, orbs, minimap: everything the engine draws) from
 * [start] until [stop], keeping when each game tick landed so the replay can step a tick at a time.
 */
export class Recording {
    readonly tickTimes: number[] = [];
    readonly pointer: PointerTrack = { times: [], xs: [], ys: [], clicks: [] };
    private readonly unfollowPointer: () => void;
    readonly mimeType: string;
    private readonly recorder: MediaRecorder | null;
    private readonly chunks: Blob[] = [];
    private readonly startedAt = performance.now();
    private done: Promise<Blob | null>;
    private stopped = false;
    private capped = false;

    constructor() {
        const source = recordingSupported ? gameStream() : null;
        const type = source ? mimeType() : "";
        this.mimeType = type;
        let recorder: MediaRecorder | null = null;
        try {
            recorder = source ? new MediaRecorder(source, { mimeType: type || undefined, videoBitsPerSecond: BITS_PER_SECOND }) : null;
        } catch {
            recorder = null;
        }
        this.recorder = recorder;
        this.unfollowPointer = recorder ? this.followPointer() : () => {};
        this.done = new Promise((resolve) => {
            if (!recorder) return resolve(null);
            recorder.ondataavailable = (event) => {
                if (event.data.size > 0) this.chunks.push(event.data);
            };
            recorder.onstop = () => {
                clearTimeout(cap);
                this.unfollowPointer();
                resolve(this.chunks.length > 0 ? new Blob(this.chunks, { type: recorder.mimeType || type }) : null);
            };
            recorder.onerror = () => {
                clearTimeout(cap);
                this.unfollowPointer();
                resolve(null);
            };
            recorder.start(1000);
            const cap = setTimeout(() => {
                this.capped = true;
                if (recorder.state !== "inactive") recorder.stop();
            }, MAX_RECORDING_MS);
        });
    }

    private followPointer(): () => void {
        const { times, xs, ys, clicks } = this.pointer;
        const at = (event: PointerEvent): [number, number] | null => {
            const canvas = document.getElementById("world");
            if (!(canvas instanceof HTMLCanvasElement)) return null;
            const box = canvas.getBoundingClientRect();
            const x = (event.clientX - box.left) / box.width;
            const y = (event.clientY - box.top) / box.height;
            return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? [x, y] : null;
        };
        const keep = (time: number, x: number, y: number) => {
            const last = times.length - 1;
            if (last >= 0 && time - times[last] < POINTER_SAMPLE_MS && !Number.isNaN(xs[last]) && !Number.isNaN(x)) {
                times[last] = time;
                xs[last] = x;
                ys[last] = y;
                return;
            }
            if (last >= 0 && Number.isNaN(xs[last]) && Number.isNaN(x)) return;
            times.push(time);
            xs.push(x);
            ys.push(y);
        };
        const onMove = (event: PointerEvent) => {
            if (this.capped) return;
            const time = performance.now() - this.startedAt;
            const spot = at(event);
            keep(time, spot ? spot[0] : NaN, spot ? spot[1] : NaN);
        };
        const onDown = (event: PointerEvent) => {
            if (this.capped || (event.button !== 0 && event.button !== 2)) return;
            const spot = at(event);
            if (!spot) return;
            const time = performance.now() - this.startedAt;
            keep(time, spot[0], spot[1]);
            clicks.push({ time, x: spot[0], y: spot[1], button: event.button === 2 ? "right" : "left" });
        };
        window.addEventListener("pointermove", onMove, true);
        window.addEventListener("pointerdown", onDown, true);
        return () => {
            window.removeEventListener("pointermove", onMove, true);
            window.removeEventListener("pointerdown", onDown, true);
        };
    }

    get recording() {
        return this.recorder !== null && !this.stopped;
    }

    markTick() {
        if (this.capped) return;
        this.tickTimes.push(performance.now() - this.startedAt);
    }

    /** Stops filming after [afterMs] (so a death or kill animation makes it in) and resolves to the video. */
    stop(afterMs = 0): Promise<Blob | null> {
        if (!this.stopped) {
            this.stopped = true;
            const recorder = this.recorder;
            if (recorder) {
                setTimeout(() => {
                    if (recorder.state !== "inactive") recorder.stop();
                }, afterMs);
            }
        }
        return this.done;
    }

    get extension() {
        return this.mimeType.startsWith("video/mp4") ? "mp4" : "webm";
    }
}
