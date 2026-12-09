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

const mimeType = () => MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";

/**
 * Films the game canvas (3D view, prayer book, inventory, orbs, minimap: everything the engine draws) from
 * [start] until [stop], keeping when each game tick landed so the replay can step a tick at a time.
 */
export class Recording {
    readonly tickTimes: number[] = [];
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
        this.done = new Promise((resolve) => {
            if (!recorder) return resolve(null);
            recorder.ondataavailable = (event) => {
                if (event.data.size > 0) this.chunks.push(event.data);
            };
            recorder.onstop = () => {
                clearTimeout(cap);
                resolve(this.chunks.length > 0 ? new Blob(this.chunks, { type: recorder.mimeType || type }) : null);
            };
            recorder.onerror = () => {
                clearTimeout(cap);
                resolve(null);
            };
            recorder.start(1000);
            const cap = setTimeout(() => {
                this.capped = true;
                if (recorder.state !== "inactive") recorder.stop();
            }, MAX_RECORDING_MS);
        });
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
