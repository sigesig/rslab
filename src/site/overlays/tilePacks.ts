import * as THREE from "three";
import { GROUND_OVERLAY_Y, GroundOverlayRenderOrder, Settings, TileMarker, Trainer, createTileIndicator } from "osrs-sdk";
import type { Location3, Model, Region, UILayerProjector } from "osrs-sdk";
import {
    EnabledPacks,
    FILL_ALPHA,
    GroundMarker,
    PlacedMarker,
    TileFrame,
    TilePack,
    parseEnabledPacks,
    parseGroundMarkers,
    placeMarkers,
    togglePack,
} from "../../core/tilePacks";

const ENABLED_KEY = "rs-lab-tile-packs";
const IMPORT_PREFIX = "rs-lab-tile-import:";
export const IMPORT_PACK = "import";

const packFiles = import.meta.webpackContext("../../bosses", { recursive: true, regExp: /^\.\/[^/]+\/tiles\.ts$/ });

/** Every sim's curated packs, keyed by the sim's folder under src/bosses. */
const PACKS: Record<string, TilePack[]> = Object.fromEntries(
    packFiles.keys().map((path) => [path.split("/")[1], packFiles<{ TILE_PACKS: TilePack[] }>(path).TILE_PACKS]),
);

function read(key: string): string | null {
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

function write(key: string, value: string | null) {
    try {
        if (value === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, value);
    } catch {
        // Private windows may refuse storage; the choice still holds for this page.
    }
}

let simKey = "";
let importKey = "";
let enabled: EnabledPacks = parseEnabledPacks(read(ENABLED_KEY));
let imported: GroundMarker[] = [];
let version = 0;
const listeners = new Set<() => void>();

/** A region's tile grid on the map: RoomRegion and the Inferno/Colosseum define it, other regions take no packs. */
export function frameOf(region: Region | undefined | null): TileFrame | null {
    return ((region as unknown as { tileFrame?: TileFrame })?.tileFrame ?? null) as TileFrame | null;
}

/** Every grid [region] can show: the hills, crypts and tunnels for Barrows, the one grid elsewhere. */
function framesOf(region: Region): TileFrame[] {
    return (region as unknown as { tileFrames?: TileFrame[] }).tileFrames ?? [frameOf(region)].filter((frame): frame is TileFrame => !!frame);
}

const frameKey = (frame: TileFrame | null) => (frame ? `${frame.region}:${frame.planes.join(",")}:${frame.stitched ? 1 : 0}` : "");

const roomOf = (region: Region | undefined | null) => (region as unknown as { room?: string })?.room;

/** The packs this sim offers, plus the player's own RuneLite import when there is one. */
export function simPacks(): TilePack[] {
    const own: TilePack[] = imported.length
        ? [{ id: IMPORT_PACK, name: "Your RuneLite markers", hint: "Pasted from RuneLite's Ground Markers export", markers: imported }]
        : [];
    return [...(PACKS[simKey] ?? []), ...own];
}

/** How many of [pack]'s tiles land in the fight on screen now (0 for another CoX/ToA room or plane). */
export function tilesHere(pack: TilePack): number {
    const region = Trainer.player?.region;
    const frame = frameOf(region);
    if (!frame || (pack.room && pack.room !== roomOf(region))) return 0;
    return placeMarkers(pack.markers, frame).length;
}

export const tilePacks = {
    version: () => version,
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
    isOn: (pack: string) => (enabled[simKey] ?? []).includes(pack),
    set(pack: string, on: boolean) {
        enabled = togglePack(enabled, simKey, pack, on);
        write(ENABLED_KEY, JSON.stringify(enabled));
        changed();
    },
    /** Takes a RuneLite Ground Markers export; returns how many markers it read (0 leaves the old import alone). */
    importMarkers(text: string): number {
        const markers = parseGroundMarkers(text);
        if (!markers.length) return 0;
        imported = markers;
        write(importKey, JSON.stringify(markers));
        enabled = togglePack(enabled, simKey, IMPORT_PACK, true);
        write(ENABLED_KEY, JSON.stringify(enabled));
        changed();
        return markers.length;
    },
    removeImport() {
        imported = [];
        write(importKey, null);
        enabled = togglePack(enabled, simKey, IMPORT_PACK, false);
        write(ENABLED_KEY, JSON.stringify(enabled));
        changed();
    },
};

function changed() {
    version++;
    const region = Trainer.player?.region;
    if (region) {
        removePackMarkers(region);
        addPackMarkers(region);
    }
    listeners.forEach((listener) => listener());
}

function removePackMarkers(region: Region) {
    for (const entity of [...region.entities]) if (entity instanceof PackMarker) region.removeEntity(entity);
}

/**
 * Markers for every grid the region can show, not only the one on screen: Barrows resets (New fight, a death) while
 * the player is still underground, and a pack switched on in a crypt has its tiles on the hills.
 */
function addPackMarkers(region: Region) {
    const room = roomOf(region);
    for (const frame of framesOf(region)) {
        const key = frameKey(frame);
        for (const pack of simPacks()) {
            if (!tilePacks.isOn(pack.id) || (pack.room && pack.room !== room)) continue;
            for (const placed of placeMarkers(pack.markers, frame)) region.addEntity(new PackMarker(region, placed, key));
        }
    }
}

/**
 * A tile from a pack, drawn the way RuneLite's Ground Markers draws it: the border in the marker's colour and
 * alpha, a fill of the same colour at the plugin's default opacity, the label on the tile. It is never saveable,
 * so Mark / Unmark Tile, the saved markers and Clear markers don't see it. It hides once its region shows
 * another scene (Barrows going underground).
 */
class PackMarker extends TileMarker {
    constructor(
        region: Region,
        readonly placed: PlacedMarker,
        private readonly frame: string,
    ) {
        super(region, { x: placed.x, y: placed.y }, placed.color, 1, false);
    }

    override visible(): boolean {
        return frameKey(frameOf(this.region)) === this.frame;
    }

    override draw() {
        if (!this.visible()) return;
        const context = this.region.context;
        const size = Settings.tileSize;
        const x = this.location.x * size;
        const y = this.location.y * size;
        context.save();
        context.fillStyle = this.color;
        context.globalAlpha = FILL_ALPHA;
        context.fillRect(x, y, size, size);
        if (this.placed.alpha > 0) {
            context.globalAlpha = this.placed.alpha;
            context.lineWidth = 2;
            context.strokeStyle = this.color;
            context.strokeRect(x + 1, y + 1, size - 2, size - 2);
        }
        context.restore();
    }

    override drawUILayer(tickPercent: number, projector: UILayerProjector, context: OffscreenCanvasRenderingContext2D) {
        const label = this.placed.label;
        if (!label || !projector.visible || !this.visible()) return;
        const at = projector.atHeight(0);
        context.save();
        context.translate(at.x, at.y);
        if (!Settings.use3dView && Settings.rotated === "south") context.rotate(Math.PI);
        context.font = "16px OSRS";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillStyle = "black";
        context.fillText(label, 1, 1);
        context.fillStyle = this.placed.alpha > 0 ? this.color : "white";
        context.fillText(label, 0, 0);
        context.restore();
    }

    override create3dModel(): Model {
        return new PackMarkerModel(this);
    }
}

class PackMarkerModel implements Model {
    private readonly group = new THREE.Group();

    constructor(private readonly marker: PackMarker) {
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(1, 0);
        shape.lineTo(1, 1);
        shape.lineTo(0, 1);
        shape.closePath();
        const geometry = new THREE.ShapeGeometry(shape);
        geometry.rotateX(-Math.PI / 2);
        const fill = new THREE.Mesh(
            geometry,
            new THREE.MeshBasicMaterial({ color: marker.color, opacity: FILL_ALPHA, transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false }),
        );
        fill.renderOrder = GroundOverlayRenderOrder.MARKED_TILE - 1;
        this.group.add(fill);
        if (marker.placed.alpha > 0) {
            const outline = createTileIndicator(1, marker.color, GroundOverlayRenderOrder.MARKED_TILE, 0.04);
            (outline.material as THREE.MeshBasicMaterial).opacity = marker.placed.alpha;
            this.group.add(outline);
        }
    }

    draw(scene: THREE.Scene, clockDelta: number, tickPercent: number, location: Location3, rotation: number, pitch: number, visible: boolean) {
        if (this.group.parent !== scene) scene.add(this.group);
        this.group.visible = visible && this.marker.visible();
        this.group.position.set(location.x, GROUND_OVERLAY_Y + (location.z ?? 0), location.y);
    }

    destroy(scene: THREE.Scene) {
        if (this.group.parent === scene) scene.remove(this.group);
        this.group.traverse((object) => {
            if (object instanceof THREE.Mesh) {
                object.geometry.dispose();
                (object.material as THREE.Material).dispose();
            }
        });
    }

    getWorldPosition(): THREE.Vector3 {
        return this.group.getWorldPosition(new THREE.Vector3());
    }

    async preload() {}
}

let installed = false;

/** Curated tile packs for [sim] and the player's own RuneLite import ([markersKey], per sim and room), laid over every fight. */
export function installTilePacks(sim: string, markersKey: string) {
    simKey = sim;
    importKey = IMPORT_PREFIX + markersKey;
    imported = parseGroundMarkers(read(importKey) ?? "[]");
    if (installed) return;
    installed = true;
    const loadAll = TileMarker.loadAll.bind(TileMarker);
    TileMarker.loadAll = (region: Region) => {
        loadAll(region);
        addPackMarkers(region);
    };
}
