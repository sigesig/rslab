import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Trainer } from "osrs-sdk";
import { Modal, RuneScapeButton, RuneScapePanel } from "osrs-sdk-react";
import { formatTicks, tickAt } from "../../core/attempts";
import { fightLog } from "./fightLog";
import type { Attempt } from "./fightLog";
import { PointerLayer, useShowPointer } from "./PointerLayer";
import { MAX_RECORDING_MS } from "./recorder";
import { countDownThenResume } from "./takeover";

const SPEEDS = [0.25, 0.5, 1, 2] as const;
/** How far into a tick a still frame is taken, so it shows that tick's result rather than the one before. */
const FRAME_INTO_TICK_MS = 120;

const STYLE_WORDS: Record<string, string> = { stab: "melee", slash: "melee", crush: "melee", range: "ranged", magic: "magic" };

interface Moment {
    readonly tick: number;
    readonly kind: "taken" | "dealt" | "missed";
    readonly text: string;
    readonly damage: number;
}

function momentsOf(attempt: Attempt): Moment[] {
    const { log } = attempt;
    const missedTicks = new Set(log.prayers.filter((p) => !p.prayed).map((p) => p.tick));
    return [
        ...log.taken.map((h) => ({ tick: h.tick, kind: "taken" as const, damage: h.damage, text: `Took ${h.damage} from ${h.source}${STYLE_WORDS[h.style] && !h.source.toLowerCase().includes(h.style) ? ` (${STYLE_WORDS[h.style]})` : ""}` })),
        ...log.dealt.map((h) => ({ tick: h.tick, kind: "dealt" as const, damage: h.damage, text: `Hit ${h.damage}${h.target ? ` on ${h.target}` : ""}` })),
        ...[...missedTicks].map((tick) => ({ tick, kind: "missed" as const, damage: 0, text: "Wrong prayer" })),
    ].sort((a, b) => a.tick - b.tick);
}

/** Stops the live fight while a replay is open, and starts it again on close if it was running (unless [takenOver]). */
function usePausedWorld(takenOver: React.MutableRefObject<boolean>) {
    useEffect(() => {
        const world = Trainer.player?.region?.world;
        if (!world || world.isPaused) return;
        world.stopTicking();
        return () => {
            if (!takenOver.current) world.startTicking();
        };
    }, []);
}

function ReplayDialog({ attempt, title, onClose }: { attempt: Attempt; title: string; onClose: () => void }) {
    const takenOver = useRef(false);
    usePausedWorld(takenOver);
    const [showPointer, setShowPointer] = useShowPointer();
    const video = useRef<HTMLVideoElement>(null);
    const url = useMemo(() => (attempt.video ? URL.createObjectURL(attempt.video) : ""), [attempt.video]);
    useEffect(() => () => URL.revokeObjectURL(url), [url]);
    const times = attempt.tickTimes;
    const firstTick = attempt.videoFromTick;
    const lastTick = firstTick + Math.max(0, times.length - 1);
    const [tick, setTick] = useState(firstTick);
    const [playing, setPlaying] = useState(false);
    const [speed, setSpeed] = useState<number>(1);
    const [ready, setReady] = useState(false);
    const moments = useMemo(() => momentsOf(attempt).filter((m) => m.tick >= firstTick && m.tick <= lastTick), [attempt, firstTick, lastTick]);
    const cutShort = attempt.log.endTick > lastTick + 1;
    const biggest = useMemo(() => Math.max(1, ...moments.filter((m) => m.kind === "taken").map((m) => m.damage)), [moments]);

    const seekTick = (target: number) => {
        const element = video.current;
        const clamped = Math.max(firstTick, Math.min(lastTick, target));
        setTick(clamped);
        if (!element) return;
        element.pause();
        element.currentTime = ((times[clamped - firstTick] ?? 0) + FRAME_INTO_TICK_MS) / 1000;
    };

    useEffect(() => {
        const element = video.current;
        if (!element) return;
        // Recorded video has no duration until the browser has looked through it; seeking needs one.
        const onMeta = () => {
            if (Number.isFinite(element.duration)) return setReady(true);
            const settle = () => {
                if (!Number.isFinite(element.duration)) return;
                element.removeEventListener("durationchange", settle);
                element.currentTime = 0;
                setReady(true);
            };
            element.addEventListener("durationchange", settle);
            element.currentTime = 1e7;
        };
        const onTime = () => setTick(firstTick + tickAt(times, element.currentTime * 1000));
        const onPlay = () => setPlaying(true);
        const onPause = () => setPlaying(false);
        element.addEventListener("loadedmetadata", onMeta);
        element.addEventListener("timeupdate", onTime);
        element.addEventListener("play", onPlay);
        element.addEventListener("pause", onPause);
        element.addEventListener("ended", onPause);
        return () => {
            element.removeEventListener("loadedmetadata", onMeta);
            element.removeEventListener("timeupdate", onTime);
            element.removeEventListener("play", onPlay);
            element.removeEventListener("pause", onPause);
            element.removeEventListener("ended", onPause);
        };
    }, [url]);

    useEffect(() => {
        if (video.current) video.current.playbackRate = speed;
    }, [speed]);

    const togglePlay = () => {
        const element = video.current;
        if (!element) return;
        if (element.paused) {
            if (tick >= lastTick) element.currentTime = 0;
            void element.play();
        } else element.pause();
    };

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const step = event.shiftKey ? 10 : 1;
            if (event.key === "Escape") onClose();
            else if (event.key === "ArrowLeft" || event.key === ",") seekTick(tick - step);
            else if (event.key === "ArrowRight" || event.key === ".") seekTick(tick + step);
            else if (event.key === " " || event.key === "k") togglePlay();
            else if (event.key === "m") setShowPointer(!showPointer);
            else if (event.key !== "Enter") return;
            event.preventDefault();
            event.stopPropagation();
        };
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    });

    const scrub = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.type === "pointermove" && event.buttons !== 1) return;
        const box = event.currentTarget.getBoundingClientRect();
        const fraction = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
        seekTick(firstTick + Math.round(fraction * (lastTick - firstTick)));
    };
    const at = (t: number) => `${((t - firstTick) / Math.max(1, lastTick - firstTick)) * 100}%`;
    const now = moments.filter((m) => m.tick === tick);
    const nextHit = moments.find((m) => m.kind === "taken" && m.tick > tick);
    const prevHit = [...moments].reverse().find((m) => m.kind === "taken" && m.tick < tick);
    const noTakeOver = fightLog.whyNoTakeOver(attempt, tick);
    const takeOver = () => {
        video.current?.pause();
        if (!fightLog.takeOver(attempt, tick)) return;
        takenOver.current = true;
        onClose();
        countDownThenResume(`Taking over at ${formatTicks(tick)}`, () => fightLog.resume());
    };
    const extension = attempt.videoType.startsWith("video/mp4") ? "mp4" : "webm";
    const fileName = `rs-lab-${attempt.log.sim}-${new Date(attempt.log.startedAt).toISOString().slice(0, 19).replace(/[T:]/g, "-")}.${extension}`;

    return (
        <Modal open style={{ position: "fixed" }}>
            <RuneScapePanel className="replay-panel">
                <p className="replay-title">{title}</p>
                <div className="replay-screen">
                    <video ref={video} src={url} preload="auto" playsInline muted onClick={togglePlay} />
                    {showPointer && ready ? <PointerLayer video={video} pointer={attempt.pointer} /> : null}
                    {!ready ? <p className="replay-loading">Loading replay…</p> : null}
                </div>
                <div className="replay-timeline" onPointerDown={scrub} onPointerMove={scrub} title="Click or drag to jump to a tick">
                    {moments.map((m, i) => (
                        <span
                            key={i}
                            className={`replay-mark replay-${m.kind}`}
                            style={{ left: at(m.tick), height: m.kind === "taken" ? `${30 + 70 * (m.damage / biggest)}%` : undefined }}
                        />
                    ))}
                    {cutShort ? null : <span className={`replay-end replay-end-${attempt.log.outcome}`} style={{ left: at(attempt.log.endTick) }} />}
                    <span className="replay-cursor" style={{ left: at(tick) }} />
                </div>
                <div className="replay-controls">
                    <RuneScapeButton type="button" disabled={!prevHit} onClick={() => prevHit && seekTick(prevHit.tick)} title="Previous hit taken">⏮</RuneScapeButton>
                    <RuneScapeButton type="button" onClick={() => seekTick(tick - 1)} title="Back one tick (←)">◀ Tick</RuneScapeButton>
                    <RuneScapeButton type="button" onClick={togglePlay} title="Play or pause (Space)">{playing ? "Pause" : "Play"}</RuneScapeButton>
                    <RuneScapeButton type="button" onClick={() => seekTick(tick + 1)} title="Forward one tick (→)">Tick ▶</RuneScapeButton>
                    <RuneScapeButton type="button" disabled={!nextHit} onClick={() => nextHit && seekTick(nextHit.tick)} title="Next hit taken">⏭</RuneScapeButton>
                    <span className="replay-clock">
                        Tick <b>{tick}</b> / {lastTick} · {formatTicks(tick)}
                    </span>
                    <label className="replay-toggle" title="Show the mouse and where it clicked (M)">
                        <input type="checkbox" checked={showPointer} onChange={(event) => setShowPointer(event.currentTarget.checked)} />
                        Mouse
                    </label>
                    <select className="replay-speed" value={speed} onChange={(event) => setSpeed(Number(event.currentTarget.value))} title="Playback speed">
                        {SPEEDS.map((s) => (
                            <option key={s} value={s}>
                                {s}x
                            </option>
                        ))}
                    </select>
                </div>
                <div className="replay-now">
                    {now.length > 0 ? (
                        now.map((m, i) => (
                            <span key={i} className={`replay-now-${m.kind}`}>
                                {m.text}
                            </span>
                        ))
                    ) : (
                        <span className="replay-now-quiet">Nothing landed this tick.</span>
                    )}
                </div>
                <div className="replay-footer">
                    <span className="replay-hint">
                        ← → step a tick (Shift: 10) · Space plays · M mouse · Esc closes{cutShort ? ` · Video covers the first ${MAX_RECORDING_MS / 60000} minutes` : ""}
                    </span>
                    <RuneScapeButton
                        type="button"
                        className="replay-takeover"
                        disabled={noTakeOver !== null}
                        onClick={takeOver}
                        title={noTakeOver ?? "Play on yourself from this tick: the fight is put back exactly as it was here"}
                    >
                        Take over here
                    </RuneScapeButton>
                    <a className="replay-download" href={url} download={fileName}>Download video</a>
                    <RuneScapeButton type="button" onClick={onClose}>Close</RuneScapeButton>
                </div>
            </RuneScapePanel>
        </Modal>
    );
}

/** Opens [attempt]'s replay over everything else. */
export function ReplayViewer({ attempt, title, onClose }: { attempt: Attempt; title: string; onClose: () => void }) {
    return createPortal(<ReplayDialog attempt={attempt} title={title} onClose={onClose} />, document.body);
}

/** What the "Watch replay" button says while the video isn't there. */
export function replayLabel(attempt: Attempt): string | null {
    switch (attempt.videoState) {
        case "ready":
            return null;
        case "saving":
            return "Saving replay…";
        case "dropped":
            return "Replay no longer kept";
        default:
            return "Replays need a browser that can record video";
    }
}
