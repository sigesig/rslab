/** The site's own training overlays, saved per browser for every sim. */
export interface OverlaySettings {
    /** Tick counter in the corner of the game view. */
    metronome: boolean;
    /** Ticks in one metronome cycle (1-8), like RuneLite's Metronome tick count. */
    metronomeCycle: number;
    /** Click on every tick (the engine's own metronome sound). */
    metronomeSound: boolean;
    /** Strip of recent ticks: the overhead held on each and how every prayer check went. */
    prayerStrip: boolean;
    /** Flash the prayer you needed when an attack lands off-prayer. */
    offPrayerMarkers: boolean;
    /** Fight timer in ticks and seconds. */
    fightTimer: boolean;
}

export const OVERLAY_DEFAULTS: OverlaySettings = {
    metronome: true,
    metronomeCycle: 4,
    metronomeSound: false,
    prayerStrip: true,
    offPrayerMarkers: true,
    fightTimer: true,
};

export const METRONOME_CYCLES = [1, 2, 3, 4, 5, 6, 7, 8];

/** Saved settings read leniently: anything missing or of the wrong type takes its default. */
export function parseOverlays(saved: string | null): OverlaySettings {
    let raw: unknown;
    try {
        raw = saved ? JSON.parse(saved) : null;
    } catch {
        raw = null;
    }
    const values = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const next = { ...OVERLAY_DEFAULTS };
    for (const key of Object.keys(OVERLAY_DEFAULTS) as (keyof OverlaySettings)[]) {
        const value = values[key];
        if (typeof value !== typeof OVERLAY_DEFAULTS[key]) continue;
        (next as Record<string, unknown>)[key] = value;
    }
    if (!METRONOME_CYCLES.includes(next.metronomeCycle)) next.metronomeCycle = OVERLAY_DEFAULTS.metronomeCycle;
    return next;
}

/** Which beat of the metronome [tick] falls on, from 1 to [cycle]. */
export function metronomeBeat(tick: number, cycle: number): number {
    return (((tick % cycle) + cycle) % cycle) + 1;
}

/** A tick count as the game's timers show it: m:ss.s (one tick is 0.6 s). */
export function tickClock(ticks: number): string {
    const tenths = Math.max(0, ticks) * 6;
    const minutes = Math.floor(tenths / 600);
    const seconds = Math.floor((tenths % 600) / 10);
    return `${minutes}:${String(seconds).padStart(2, "0")}.${tenths % 10}`;
}
