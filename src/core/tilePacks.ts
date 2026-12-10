/** One tile from a RuneLite Ground Markers export: map region, tile inside it (y north), plane, colour #AARRGGBB. */
export interface GroundMarker {
    regionId: number;
    regionX: number;
    regionY: number;
    z: number;
    color?: string;
    label?: string;
}

/**
 * How a fight's tile grid sits on the map: the map region its grid is cut from, the planes it shows, and how
 * region-local tiles become trainer tiles (x = local x + dx, y = top - local y; trainer y grows south).
 * A stitched window starts halfway up region (x, y - 128), as scripts/reader builds Zulrah's shrine.
 */
export interface TileFrame {
    region: number;
    planes: readonly number[];
    stitched?: boolean;
    dx?: number;
    top?: number;
}

/** A marker placed in a fight's trainer grid, with RuneLite's colours split into CSS colour and alpha. */
export interface PlacedMarker {
    x: number;
    y: number;
    color: string;
    alpha: number;
    label?: string;
}

/** RuneLite's default Ground Markers fill opacity (50 of 255). */
export const FILL_ALPHA = 50 / 255;

const GRID = 64;
const STITCHED_Y = 128;

const isMarker = (value: unknown): value is GroundMarker => {
    const m = value as GroundMarker;
    return (
        !!m &&
        Number.isInteger(m.regionId) &&
        Number.isInteger(m.regionX) &&
        Number.isInteger(m.regionY) &&
        m.regionX >= 0 &&
        m.regionX < GRID &&
        m.regionY >= 0 &&
        m.regionY < GRID
    );
};

/** The markers in a RuneLite Ground Markers export (the JSON array the World Map orb's Export copies); bad entries are dropped. */
export function parseGroundMarkers(text: string): GroundMarker[] {
    let parsed: unknown;
    try {
        parsed = JSON.parse(text.trim());
    } catch {
        return [];
    }
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isMarker).map((m) => ({
        regionId: m.regionId,
        regionX: m.regionX,
        regionY: m.regionY,
        z: Number.isInteger(m.z) ? m.z : 0,
        ...(typeof m.color === "string" ? { color: m.color } : {}),
        ...(typeof m.label === "string" && m.label.trim() ? { label: m.label.trim().slice(0, 40) } : {}),
    }));
}

/** RuneLite writes colours as #AARRGGBB (or #RRGGBB without alpha); this gives the CSS colour and its alpha. */
export function splitColour(colour: string | undefined): { color: string; alpha: number } {
    const hex = (colour ?? "").replace("#", "");
    if (/^[0-9a-fA-F]{8}$/.test(hex)) return { color: `#${hex.slice(2).toUpperCase()}`, alpha: parseInt(hex.slice(0, 2), 16) / 255 };
    if (/^[0-9a-fA-F]{6}$/.test(hex)) return { color: `#${hex.toUpperCase()}`, alpha: 1 };
    return { color: "#FFFF00", alpha: 1 };
}

/** The trainer tile of [marker] in [frame], or null when the marker is on another region, plane or off the grid. */
export function placeMarker(marker: GroundMarker, frame: TileFrame): PlacedMarker | null {
    if (!frame.planes.includes(marker.z)) return null;
    const worldX = (marker.regionId >> 8) * GRID + marker.regionX;
    const worldY = (marker.regionId & 255) * GRID + marker.regionY;
    const originX = (frame.region >> 8) * GRID;
    const originY = frame.stitched ? ((frame.region & 255) - STITCHED_Y) * GRID + GRID / 2 : (frame.region & 255) * GRID;
    const localX = worldX - originX;
    const localY = worldY - originY;
    if (localX < 0 || localY < 0 || localX >= GRID || localY >= GRID) return null;
    const { color, alpha } = splitColour(marker.color);
    return {
        x: localX + (frame.dx ?? 0),
        y: (frame.top ?? GRID - 1) - localY,
        color,
        alpha,
        ...(marker.label ? { label: marker.label } : {}),
    };
}

/** Every marker of [markers] that lands in [frame]; one per tile, the later one winning as in RuneLite. */
export function placeMarkers(markers: readonly GroundMarker[], frame: TileFrame): PlacedMarker[] {
    const byTile = new Map<string, PlacedMarker>();
    for (const marker of markers) {
        const placed = placeMarker(marker, frame);
        if (placed) byTile.set(`${placed.x},${placed.y}`, placed);
    }
    return [...byTile.values()];
}

/** Which packs are switched on, per sim: { "<sim>": ["<pack id>", ...] }. */
export type EnabledPacks = Record<string, string[]>;

export function parseEnabledPacks(text: string | null): EnabledPacks {
    try {
        const parsed = JSON.parse(text ?? "{}");
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
        const out: EnabledPacks = {};
        for (const [sim, ids] of Object.entries(parsed)) {
            if (Array.isArray(ids)) out[sim] = ids.filter((id): id is string => typeof id === "string");
        }
        return out;
    } catch {
        return {};
    }
}

export function togglePack(enabled: EnabledPacks, sim: string, pack: string, on: boolean): EnabledPacks {
    const ids = new Set(enabled[sim] ?? []);
    if (on) ids.add(pack);
    else ids.delete(pack);
    return { ...enabled, [sim]: [...ids] };
}

/** A set of tiles for one fight, shown on top of the player's own markers when switched on. */
export interface TilePack {
    id: string;
    name: string;
    /** One line on what the tiles are for. */
    hint: string;
    /** Where its tiles are, when the fight moves between places (Barrows' hills, crypts and tunnels). */
    where?: string;
    /** Only in this CoX/ToA room (its SCENES key); other rooms share map regions. */
    room?: string;
    /** Where the tiles come from, credited in the panel. */
    source?: { label: string; url: string };
    markers: readonly GroundMarker[];
}

const WIKI = "https://oldschool.runescape.wiki/w/";

/** Credit for a pack taken from an OSRS Wiki tile marker module. */
export const wikiSource = (module: string): { label: string; url: string } => ({
    label: `OSRS Wiki, ${module}`,
    url: `${WIKI}Module:Tile_markers/${encodeURIComponent(module.replace(/ /g, "_"))}.json`,
});
