// The pinned osrscachereader, plus stitched regions for arenas that straddle a map region border
// (Zulrah's shrine sits across regions 9007 and 9008). A region whose y is STITCHED_Y or more and that the
// cache doesn't have (real underground regions such as the Barrows crypts live up there too) is the
// 64x64 window that starts halfway up region (x, y - STITCHED_Y): its south half is the north half of
// that region and its north half is the south half of the region above. Tiles, floor heights and locs
// keep their own region's values, so the window renders and collides like one region.
//
// It also fixes loc recolours: the loader stores them as recolorToFind/recolorToReplace and
// retextureToFind/textureToReplace, but ObjectDefinition.getModel reads recolorFrom/recolorTo and
// retextureFrom/retextureTo, so every recoloured loc in a scene kept its model's own colours.
//
// And it adds the sims' own animation sounds (src/bosses/<key>/sounds.ts, put on globalThis.RS_LAB_SEQ_SOUNDS
// by osrs-assets.config.ts) to the sequences, as area sounds, so they ship and play like cache frame sounds.
import { RSCache as BaseCache, ConfigType, IndexType } from "../../../.deps/osrscachereader/src/index.js";

export * from "../../../.deps/osrscachereader/src/index.js";

export const STITCHED_Y = 128;
const HALF = 32;

const isLocDef = (indexId, archiveId) => indexId === IndexType.CONFIGS.id && archiveId === ConfigType.OBJECT.id;
const isSeqDef = (indexId, archiveId) => indexId === IndexType.CONFIGS.id && archiveId === ConfigType.SEQUENCE.id;
const SEQ_SOUND_RANGE = 15;
const withSounds = new WeakSet();

function withSeqSounds(def, id) {
    const extra = globalThis.RS_LAB_SEQ_SOUNDS?.[id ?? def?.id];
    if (!def || !extra || withSounds.has(def)) return def;
    withSounds.add(def);
    def.frameSounds = Array.isArray(def.frameSounds) ? [...def.frameSounds] : [];
    for (const { frame, id: sound } of extra)
        (def.frameSounds[frame] ??= []).push({ id: sound, loops: 1, location: SEQ_SOUND_RANGE, retain: 0, weight: 1 });
    return def;
}

function withRecolours(def) {
    if (!def) return def;
    def.recolorFrom ??= def.recolorToFind?.length ? def.recolorToFind : undefined;
    def.recolorTo ??= def.recolorToReplace;
    def.retextureFrom ??= def.retextureToFind?.length ? def.retextureToFind : undefined;
    def.retextureTo ??= def.textureToReplace;
    return def;
}

export class RSCache extends BaseCache {
    #stitched = new Map();

    /** Whether (x, y) is a stitched window: high enough, and no map square of the cache's own. */
    async #isStitched(x, y) {
        if (y < STITCHED_Y) return false;
        const key = `${x},${y}`;
        if (!this.#stitched.has(key)) {
            let missing;
            try {
                missing = !(await super.getMap(x, y));
            } catch {
                missing = true;
            }
            this.#stitched.set(key, missing);
        }
        return this.#stitched.get(key);
    }

    async getDef(indexId, archiveId, fileId = 0, options = {}) {
        const def = await super.getDef(indexId, archiveId, fileId, options);
        if (isSeqDef(indexId, archiveId)) return withSeqSounds(def, fileId);
        return isLocDef(indexId, archiveId) ? withRecolours(def) : def;
    }

    async getAllDefs(indexId, archiveId, options = {}) {
        const defs = await super.getAllDefs(indexId, archiveId, options);
        if (isSeqDef(indexId, archiveId)) return defs?.map((def) => withSeqSounds(def));
        return isLocDef(indexId, archiveId) ? defs?.map(withRecolours) : defs;
    }

    async getMap(x, y) {
        if (!(await this.#isStitched(x, y))) return super.getMap(x, y);
        const south = await super.getMap(x, y - STITCHED_Y);
        const north = await super.getMap(x, y - STITCHED_Y + 1);
        const southHeights = south.getHeights();
        const northHeights = north.getHeights();
        const stitch = (a, b) => a.map((plane, p) =>
            plane.map((_, tx) => Array.from({ length: 64 }, (_, ty) => (ty < HALF ? a[p][tx][ty + HALF] : b[p][tx][ty - HALF]))));
        const map = Object.create(Object.getPrototypeOf(south));
        return Object.assign(map, south, {
            regionY: y,
            tiles: stitch(south.tiles, north.tiles),
            heights: stitch(southHeights, northHeights),
        });
    }

    async getLoc(x, y) {
        if (!(await this.#isStitched(x, y))) return super.getLoc(x, y);
        const south = await super.getLoc(x, y - STITCHED_Y);
        const north = await super.getLoc(x, y - STITCHED_Y + 1);
        const shifted = (locations, dy) =>
            (locations ?? [])
                .map((loc) => ({ ...loc, position: { ...loc.position, localY: loc.position.localY + dy } }))
                .filter((loc) => loc.position.localY >= 0 && loc.position.localY < 64);
        const def = Object.create(Object.getPrototypeOf(south));
        return Object.assign(def, south, {
            regionY: y,
            locations: [...shifted(south.locations, -HALF), ...shifted(north.locations, 64 - HALF)],
        });
    }
}
