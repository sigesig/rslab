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
    /** The engine's frames-per-second meter in the top-left corner. */
    fpsMeter: boolean;
    /** Xp drops rising beside the minimap, as in the game (the minimap's xp orb toggles it too). */
    xpDrops: boolean;
    /** One drop per tick with every skill's icon (the game's default), or one drop per skill. */
    xpGrouped: boolean;
    /** The damage behind a drop after its xp, as RuneLite's xp drop plugins show it. */
    xpPredictedHit: boolean;
    /** Panel with the player's expected and actual damage per second. */
    dpsPanel: boolean;
    /** The rolls behind it: accuracy, max hit, attack and defence rolls, hits landed. */
    dpsDetails: boolean;
}

export const OVERLAY_DEFAULTS: OverlaySettings = {
    metronome: false,
    metronomeCycle: 4,
    metronomeSound: false,
    prayerStrip: false,
    offPrayerMarkers: true,
    fightTimer: true,
    fpsMeter: false,
    xpDrops: true,
    xpGrouped: true,
    xpPredictedHit: false,
    dpsPanel: false,
    dpsDetails: true,
};

/**
 * Saved settings carry this so a change of defaults can reach people who already saved theirs.
 * Version 2 turned the metronome and the prayer flick strip off by default.
 */
export const OVERLAYS_VERSION = 2;

export const METRONOME_CYCLES = [1, 2, 3, 4, 5, 6, 7, 8];

/**
 * Saved settings read leniently: anything missing or of the wrong type takes its default. Settings saved before
 * [OVERLAYS_VERSION] 2 start with the metronome and flick strip off, since those were only on as the old default.
 */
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
    if (typeof values.version !== "number" || values.version < 2) {
        next.metronome = false;
        next.prayerStrip = false;
    }
    return next;
}

/** [settings] as saved in the browser, stamped with [OVERLAYS_VERSION]. */
export function serializeOverlays(settings: OverlaySettings): string {
    return JSON.stringify({ ...settings, version: OVERLAYS_VERSION });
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
