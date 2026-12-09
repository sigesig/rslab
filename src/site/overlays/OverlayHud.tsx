import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Protection } from "../../core/actors";
import { metronomeBeat, tickClock } from "../../core/overlays";
import type { CheckResult, TickRecord } from "../../core/prayerLog";
import { MissedCheck, overlayFeed } from "./feed";
import { overlaySettings } from "./settings";

const ICONS: Record<Protection, string> = {
    magic: "site-sprites/overhead-magic.png",
    missiles: "site-sprites/overhead-ranged.png",
    melee: "site-sprites/overhead-melee.png",
};

const PRAYER_NAMES: Record<Protection, string> = {
    magic: "Protect from Magic",
    missiles: "Protect from Missiles",
    melee: "Protect from Melee",
};

const RESULT_ORDER: CheckResult[] = ["missed", "flicked", "prayed"];

const FLASH_MS = 1400;

/** Everything the site draws over the game view for training: metronome, fight timer, prayer strip, off-prayer flashes. */
export function OverlayHud() {
    const settings = useSyncExternalStore(overlaySettings.subscribe, overlaySettings.get, overlaySettings.get);
    const feed = useSyncExternalStore(overlayFeed.subscribe, overlayFeed.get, overlayFeed.get);
    const showCorner = settings.metronome || settings.fightTimer;
    return (
        <>
            {showCorner || settings.prayerStrip ? (
                <div className="hud">
                    {showCorner ? (
                        <div className="hud-box hud-row">
                            {settings.metronome ? <Metronome tick={feed.ticks} cycle={settings.metronomeCycle} /> : null}
                            {settings.fightTimer ? (
                                <span className="hud-timer" title="Fight time (ticks since the countdown ended)">
                                    <span className="hud-label">Fight</span> {tickClock(feed.fightTicks)}
                                    <span className="hud-ticks">{feed.fightTicks}t</span>
                                </span>
                            ) : null}
                        </div>
                    ) : null}
                    {settings.prayerStrip ? <PrayerStrip /> : null}
                </div>
            ) : null}
            {settings.offPrayerMarkers ? <OffPrayerFlash misses={feed.misses} /> : null}
        </>
    );
}

function Metronome({ tick, cycle }: { tick: number; cycle: number }) {
    const beat = metronomeBeat(Math.max(0, tick - 1), cycle);
    return (
        <span className="hud-metronome" title={`Tick metronome, ${cycle}-tick cycle`}>
            {Array.from({ length: cycle }, (_, i) => (
                <span key={i} className={`hud-beat${i + 1 === beat ? (i === 0 ? " on first" : " on") : ""}`} />
            ))}
            <span className="hud-beat-number">{beat}</span>
        </span>
    );
}

/** Smooth bar across the current tick, written straight to the DOM every frame. */
function TickBar() {
    const bar = useRef<HTMLDivElement>(null);
    useEffect(() => {
        let frame = 0;
        const draw = () => {
            if (bar.current) bar.current.style.transform = `scaleX(${overlayFeed.tickPercent()})`;
            frame = requestAnimationFrame(draw);
        };
        frame = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(frame);
    }, []);
    return (
        <div className="hud-tickbar" title="Progress through the current tick: click a prayer before it fills to have it on next tick">
            <div ref={bar} className="hud-tickbar-fill" />
        </div>
    );
}

function PrayerStrip() {
    const log = overlayFeed.log;
    const records = log.recent;
    const totals = log.totals;
    const cells: (TickRecord | null)[] = [...Array.from({ length: log.keep - records.length }, () => null), ...records];
    return (
        <div className="hud-box hud-prayer">
            <div className="hud-strip">
                {cells.map((record, i) => (
                    <StripCell key={record ? record.tick : `empty-${i}`} record={record} />
                ))}
            </div>
            <TickBar />
            <div className="hud-totals">
                <span className="hud-good">Prayed {totals.prayed}</span>
                <span className="hud-flick">Flicked {totals.flicked}</span>
                <span className="hud-bad">Missed {totals.missed}</span>
            </div>
        </div>
    );
}

function StripCell({ record }: { record: TickRecord | null }) {
    if (!record) return <span className="hud-cell" />;
    const worst = RESULT_ORDER.find((result) => record.checks.some((check) => check.result === result));
    const needed = record.checks.find((check) => check.result === "missed")?.protection;
    const icon = needed ?? record.overhead;
    const title = record.checks.length
        ? record.checks.map((check) => `${PRAYER_NAMES[check.protection]}: ${check.result}`).join(", ")
        : record.overhead
          ? PRAYER_NAMES[record.overhead]
          : "No overhead";
    return (
        <span className={`hud-cell${worst ? ` ${worst}` : ""}${record.overhead ? " lit" : ""}`} title={`Tick ${record.tick}: ${title}`}>
            {icon ? <img src={ICONS[icon]} alt="" /> : null}
        </span>
    );
}

/** The prayer an attack needed, flashed over the game view when it was checked off-prayer. */
function OffPrayerFlash({ misses }: { misses: readonly MissedCheck[] }) {
    const [shown, setShown] = useState<MissedCheck | null>(null);
    const seen = useRef(0);
    useEffect(() => {
        const latest = misses[misses.length - 1];
        if (!latest) setShown(null);
        if (!latest || latest.id <= seen.current) return;
        seen.current = latest.id;
        setShown(latest);
        const timer = window.setTimeout(() => setShown((now) => (now === latest ? null : now)), FLASH_MS);
        return () => window.clearTimeout(timer);
    }, [misses]);
    if (!shown) return null;
    return (
        <div key={shown.id} className="hud-miss">
            <img src={ICONS[shown.protection]} alt="" />
            <span className="hud-miss-text">
                <span className="hud-miss-title">Off prayer!</span>
                <span>Needed {PRAYER_NAMES[shown.protection]}</span>
            </span>
        </div>
    );
}
