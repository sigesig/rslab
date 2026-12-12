/**
 * The site's RuneLite-style plugins: each one is a RuneLite core or plugin-hub plugin the real client has, with that
 * plugin's own option names and defaults. Saved per browser for every sim.
 */
export interface NpcIndicatorsSettings {
    on: boolean;
    /** RuneLite's "NPCs to highlight": comma-separated names, `*` as wildcard. */
    names: string;
    tile: boolean;
    trueTile: boolean;
    southWestTrueTile: boolean;
    colour: string;
    /** "Highlight menu style: Name": the NPC's name in menus and hover text takes the highlight colour. */
    menuNames: boolean;
    ignoreDead: boolean;
}

export interface EntityHiderSettings {
    on: boolean;
    hideDeadNpcs: boolean;
}

export interface AttackTimerSettings {
    on: boolean;
    showTick: boolean;
    colour: string;
    lastColour: string;
    fontSize: number;
    zeroBased: boolean;
    showLostTicks: boolean;
    maxLostTicks: number;
    lostColour: string;
    showBar: boolean;
}

export interface MenuSwapsSettings {
    on: boolean;
    rules: string;
}

export interface AntiDragSettings {
    on: boolean;
    /** Client ticks of 20 ms; RuneLite's default is one game tick. */
    delay: number;
    onShiftOnly: boolean;
    disableOnCtrl: boolean;
}

export interface PluginSettings {
    npcIndicators: NpcIndicatorsSettings;
    entityHider: EntityHiderSettings;
    attackTimer: AttackTimerSettings;
    menuSwaps: MenuSwapsSettings;
    antiDrag: AntiDragSettings;
}

export type PluginKey = keyof PluginSettings;

/** RuneLite's defaults, except that every plugin starts off here so nobody's fight changes until they ask. */
export const PLUGIN_DEFAULTS: PluginSettings = {
    npcIndicators: { on: false, names: "", tile: false, trueTile: true, southWestTrueTile: false, colour: "#00ffff", menuNames: false, ignoreDead: true },
    entityHider: { on: false, hideDeadNpcs: true },
    attackTimer: {
        on: false,
        showTick: true,
        colour: "#00ffff",
        lastColour: "#00ffff",
        fontSize: 15,
        zeroBased: false,
        showLostTicks: true,
        maxLostTicks: 2,
        lostColour: "#ff0000",
        showBar: false,
    },
    menuSwaps: { on: false, rules: "" },
    antiDrag: { on: false, delay: 30, onShiftOnly: true, disableOnCtrl: false },
};

/** The vanilla client's drag delay in client ticks, used whenever Anti Drag isn't holding the item. */
export const VANILLA_DRAG_DELAY = 5;

const LIMITS: Partial<Record<string, [number, number]>> = {
    fontSize: [8, 40],
    maxLostTicks: [0, 10],
    delay: [1, 100],
};

function isColour(value: unknown): value is string {
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

/** Saved settings read leniently, option by option: anything missing or of the wrong type takes its default. */
export function parsePlugins(saved: string | null): PluginSettings {
    let raw: unknown;
    try {
        raw = saved ? JSON.parse(saved) : null;
    } catch {
        raw = null;
    }
    const source = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const out = {} as Record<string, Record<string, unknown>>;
    for (const key of Object.keys(PLUGIN_DEFAULTS) as PluginKey[]) {
        const defaults = PLUGIN_DEFAULTS[key] as unknown as Record<string, unknown>;
        const stored = source[key] && typeof source[key] === "object" ? (source[key] as Record<string, unknown>) : {};
        const next: Record<string, unknown> = { ...defaults };
        for (const option of Object.keys(defaults)) {
            const value = stored[option];
            const fallback = defaults[option];
            if (typeof value !== typeof fallback) continue;
            if (typeof fallback === "string" && isColour(fallback) && !isColour(value)) continue;
            if (typeof value === "number") {
                const [min, max] = LIMITS[option] ?? [-Infinity, Infinity];
                if (!Number.isFinite(value)) continue;
                next[option] = Math.min(max, Math.max(min, Math.round(value)));
                continue;
            }
            next[option] = value;
        }
        out[key] = next;
    }
    return out as unknown as PluginSettings;
}

export function serializePlugins(settings: PluginSettings): string {
    return JSON.stringify(settings);
}

function wildcard(pattern: string): (name: string) => boolean {
    if (!pattern.includes("*")) return (name) => name === pattern;
    const source = pattern
        .split("*")
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join(".*");
    const regex = new RegExp(`^${source}$`);
    return (name) => regex.test(name);
}

/** RuneLite's "NPCs to highlight" list as a matcher: case-insensitive, `*` matches any run of characters. */
export function npcNameMatcher(names: string): (name: string) => boolean {
    const patterns = splitNames(names).map((name) => wildcard(name.toLowerCase()));
    if (patterns.length === 0) return () => false;
    return (name) => {
        const lower = name.toLowerCase();
        return patterns.some((matches) => matches(lower));
    };
}

export function splitNames(names: string): string[] {
    return names
        .split(",")
        .map((name) => name.trim())
        .filter((name) => name.length > 0);
}

/** RuneLite's shift-right-click Tag / Un-tag: adds the exact name, or removes every entry that is exactly it. */
export function toggleNpcTag(names: string, name: string): string {
    const list = splitNames(names);
    const lower = name.toLowerCase();
    const kept = list.filter((entry) => entry.toLowerCase() !== lower);
    return (kept.length === list.length ? [...list, name] : kept).join(",");
}

/**
 * What the Attack Timer Metronome shows over the player this tick: the cooldown count, or the ticks lost since the
 * player could have attacked. [delay] is the engine's attack delay (ticks until the next attack is allowed), [lost]
 * how many ticks the player has been able to attack without doing so while fighting.
 */
export function attackTimerLabel(delay: number, lost: number, settings: AttackTimerSettings): { text: string; kind: "tick" | "last" | "lost" } | null {
    if (delay > 0) {
        const count = settings.zeroBased ? delay - 1 : delay;
        return { text: String(count), kind: delay === 1 ? "last" : "tick" };
    }
    if (settings.showLostTicks && lost > 0 && lost <= settings.maxLostTicks) return { text: String(-lost), kind: "lost" };
    return null;
}

/** RuneLite Anti Drag's delay for one press: the plugin's delay, or the client's own when the plugin lets go. */
export function dragDelay(settings: AntiDragSettings, keys: { shift: boolean; ctrl: boolean }): number {
    if (!settings.on) return VANILLA_DRAG_DELAY;
    if (settings.disableOnCtrl && keys.ctrl) return VANILLA_DRAG_DELAY;
    if (settings.onShiftOnly && !keys.shift) return VANILLA_DRAG_DELAY;
    return settings.delay;
}
