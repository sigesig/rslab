import { EntityNames, Location, Settings, TileMarker, Trainer } from "osrs-sdk";
import { OverlaySettings, parseOverlays, serializeOverlays } from "../../core/overlays";
import { installTilePacks } from "./tilePacks";

const STORAGE_KEY = "rs-lab-overlays";
const MARKERS_PREFIX = "rs-lab-tile-markers:";

let current: OverlaySettings = parseOverlays(read(STORAGE_KEY));
const listeners = new Set<() => void>();

function read(key: string): string | null {
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

function write(key: string, value: string) {
    try {
        window.localStorage.setItem(key, value);
    } catch {
        // Private windows may refuse storage; the choice still holds for this page.
    }
}

/** The site's overlay choices (src/core/overlays.ts), saved in this browser for every sim. */
export const overlaySettings = {
    get: () => current,
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
    set(patch: Partial<OverlaySettings>) {
        current = { ...current, ...patch };
        write(STORAGE_KEY, serializeOverlays(current));
        if (patch.metronomeSound !== undefined) Settings.set({ metronome: current.metronomeSound });
        showFpsMeter();
        listeners.forEach((listener) => listener());
    },
};

/** The engine always adds its FPS meter to the page; play.html hides it unless the body has .show-fps. */
export function showFpsMeter() {
    if (typeof document !== "undefined") document.body?.classList.toggle("show-fps", current.fpsMeter);
}
showFpsMeter();

let markersKey = "";
let loadingEngine = false;

/**
 * The engine's own switches (the minimap orb's Show/Hide xp drops, its Settings tab's Metronome) read and write the
 * site's settings, so both places always agree. The engine's saved values are ignored when it loads its settings.
 */
function shareSwitch(engine: "displayXpDrops" | "metronome", site: "xpDrops" | "metronomeSound") {
    Object.defineProperty(Settings, engine, {
        configurable: true,
        get: () => current[site],
        set: (on: boolean) => {
            if (!loadingEngine && on !== current[site]) overlaySettings.set({ [site]: !!on });
        },
    });
}

function savedMarkers(): Location[] | null {
    try {
        const parsed = JSON.parse(read(markersKey) ?? "null");
        return Array.isArray(parsed) ? parsed.filter((l) => typeof l?.x === "number" && typeof l?.y === "number") : null;
    } catch {
        return null;
    }
}

/**
 * Tile markers kept per fight: every sim uses its own region-local tiles, so one shared list (the engine's)
 * would put a Vorkath marker in the middle of Zulrah's shrine. The engine still reads and writes
 * Settings.tile_markers; this swaps that list for the page's own on the way in and out of storage, and
 * paints a newly marked tile in the chosen colour rather than the engine's fixed red.
 */
function keepMarkersPerSim(key: string) {
    markersKey = MARKERS_PREFIX + key;
    const readFromStorage = Settings.readFromStorage.bind(Settings);
    Settings.readFromStorage = () => {
        loadingEngine = true;
        try {
            readFromStorage();
        } finally {
            loadingEngine = false;
        }
        Settings.tile_markers = savedMarkers() as Location[];
    };
    const persistToStorage = Settings.persistToStorage.bind(Settings);
    Settings.persistToStorage = () => {
        const markers = Settings.tile_markers;
        TileMarker.onSetColor(Settings.tileMarkerColor);
        write(markersKey, JSON.stringify(markers ?? []));
        Settings.tile_markers = null as unknown as Location[];
        try {
            persistToStorage();
        } finally {
            Settings.tile_markers = markers;
        }
    };
}

/** Removes every marker the player placed in this fight. */
export function clearTileMarkers() {
    const region = Trainer.player?.region;
    if (region) {
        for (const entity of [...region.entities]) {
            if (entity.entityName() === EntityNames.TILE_MARKER && (entity as TileMarker).saveable) region.removeEntity(entity);
        }
    }
    Settings.tile_markers = [];
    Settings.persistToStorage();
}

export function tileMarkerCount(): number {
    return Settings.tile_markers?.length ?? 0;
}

let installed = false;

/** Per-sim tile markers for [simKey] (its CoX/ToA room too), and the saved tick sound. */
export function installOverlaySettings(simKey: string, params: URLSearchParams) {
    if (installed) return;
    installed = true;
    const room = params.get("room");
    const key = room ? `${simKey}:${room}` : simKey;
    keepMarkersPerSim(key);
    shareSwitch("displayXpDrops", "xpDrops");
    shareSwitch("metronome", "metronomeSound");
    installTilePacks(simKey, key);
    Settings.readFromStorage();
}
