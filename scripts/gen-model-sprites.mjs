#!/usr/bin/env node
// Renders cache models to transparent PNGs the way the client draws interface model components
// (if3 type=model): lit like an item sprite, rotated by xan/yan/zan, perspective-projected at the
// component's zoom round its centre, or orthographic (modelorthog) scaled by zoom / 512.
// The list comes from every src/bosses/<key>/sprites.json:
//   [{ "name": "vardorvis-spore", "model": 48285, "width": 48, "height": 48, "zoom": 1400 }, ...]
// An entry with "seq" is a horizontal strip of "frames" poses, one every "step" client ticks (20 ms) of
// that animation. "obj" is the size the zoom is meant for (if3 modelobjwidth) when width differs.
// "projection" replaces the client's 3D zoom of 512 (resizable mode raises it with the view's size).
// An entry with "sprite" (and "frame") copies that cache sprite instead (an npc's overhead icon).
// An entry with "npc" or "item" draws that npc's (or item's inventory) models with its recolours;
// "fit" scales any drawing to fill the canvas, leaving that many pixels of margin.
// Writes public/model-sprites/<name>.png. Run after `npm run assets` has downloaded the cache.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { deflateSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = resolve(root, ".cache-render/openrs2/2499/cache");
const OUT = join(root, "public", "model-sprites");
const BRIGHTNESS = 0.6;
const PROJECTION = 512;

const SINE = Array.from({ length: 2048 }, (_, i) => Math.trunc(65536 * Math.sin(i * 0.0030679615)));
const COSINE = Array.from({ length: 2048 }, (_, i) => Math.trunc(65536 * Math.cos(i * 0.0030679615)));

const { RSCache, IndexType, ConfigType, ModelGroup } = await import(pathToFileURL(resolve(root, ".deps/osrscachereader/src/index.js")).href);
const cache = new RSCache(CACHE);
await cache.onload;

const bossDir = join(root, "src", "bosses");
const sprites = readdirSync(bossDir)
    .map((name) => join(bossDir, name, "sprites.json"))
    .filter((path) => existsSync(path))
    .flatMap((path) => JSON.parse(readFileSync(path, "utf8")));

function hslRgb(hsl) {
    const hue = ((hsl >> 10) & 63) / 64 + 0.5 / 64;
    const saturation = ((hsl >> 7) & 7) / 8 + 0.5 / 8;
    const luminance = (hsl & 127) / 128;
    const chroma = (1 - Math.abs(2 * luminance - 1)) * saturation;
    const x = chroma * (1 - Math.abs(((hue * 6) % 2) - 1));
    const m = luminance - chroma / 2;
    const [r, g, b] = [
        [chroma, x, 0],
        [x, chroma, 0],
        [0, chroma, x],
        [0, x, chroma],
        [x, 0, chroma],
        [chroma, 0, x],
    ][Math.min(5, Math.floor(hue * 6))].map((v) => v + m);
    const brighten = (v) => Math.min(255, Math.floor(Math.pow(Math.floor(v * 256) / 256, BRIGHTNESS) * 256));
    return (brighten(r) << 16) | (brighten(g) << 8) | brighten(b) || 1;
}

/** Per-corner HSL colours of each face after the client's model lighting (Model.light). */
function light(model, colourOf, ambient, contrast) {
    const L = { x: -50, y: -10, z: -50 };
    const normals = Array.from({ length: model.vertexCount }, () => ({ x: 0, y: 0, z: 0, n: 0 }));
    const faceNormals = [];
    const type = (f) => {
        const t = model.faceRenderTypes?.[f];
        return t == null || t < 0 ? 0 : t & 3;
    };
    for (let f = 0; f < model.faceCount; f++) {
        const a = model.faceVertexIndices1[f], b = model.faceVertexIndices2[f], c = model.faceVertexIndices3[f];
        const X = model.vertexPositionsX, Y = model.vertexPositionsY, Z = model.vertexPositionsZ;
        const ab = [X[b] - X[a], Y[b] - Y[a], Z[b] - Z[a]];
        const ac = [X[c] - X[a], Y[c] - Y[a], Z[c] - Z[a]];
        let nx = ab[1] * ac[2] - ac[1] * ab[2], ny = ab[2] * ac[0] - ac[2] * ab[0], nz = ab[0] * ac[1] - ac[0] * ab[1];
        while (Math.abs(nx) > 8192 || Math.abs(ny) > 8192 || Math.abs(nz) > 8192) {
            nx >>= 1;
            ny >>= 1;
            nz >>= 1;
        }
        const len = Math.max(1, Math.floor(Math.hypot(nx, ny, nz)));
        const normal = { x: Math.trunc((nx * 256) / len), y: Math.trunc((ny * 256) / len), z: Math.trunc((nz * 256) / len) };
        if (type(f) === 0)
            for (const v of [a, b, c]) {
                normals[v].x += normal.x;
                normals[v].y += normal.y;
                normals[v].z += normal.z;
                normals[v].n++;
            }
        else faceNormals[f] = normal;
    }
    const scaled = (Math.floor(Math.hypot(L.x, L.y, L.z)) * contrast) >> 8;
    const shade = (hsl, n, divisor) => {
        const brightness = Math.trunc((L.x * n.x + L.y * n.y + L.z * n.z) / Math.max(1, divisor)) + ambient;
        const lum = Math.min(126, Math.max(2, ((hsl & 127) * brightness) >> 7));
        return (hsl & 0xff80) + lum;
    };
    const faces = [];
    for (let f = 0; f < model.faceCount; f++) {
        const alpha = model.faceAlphas?.[f] ?? 0;
        if (alpha === -2 || type(f) === 3) continue;
        const hsl = colourOf(f);
        const corners = [model.faceVertexIndices1[f], model.faceVertexIndices2[f], model.faceVertexIndices3[f]];
        const colours =
            type(f) === 0
                ? corners.map((v) => shade(hsl, normals[v], scaled * Math.max(1, normals[v].n)))
                : corners.map(() => shade(hsl, faceNormals[f], Math.trunc(scaled / 2) + scaled));
        faces.push({ corners, colours, alpha: alpha & 0xff });
    }
    return faces;
}

function render(spec, model, box) {
    const { width: W, height: H, zoom } = spec;
    const xan = (spec.xan ?? 0) & 2047, yan = (spec.yan ?? 0) & 2047, zan = (spec.zan ?? 0) & 2047;
    const colourOf = (f) => model.faceColors?.[f] ?? 0;
    const vx = Array.from(model.vertexPositionsX), vy = Array.from(model.vertexPositionsY), vz = Array.from(model.vertexPositionsZ);
    const lit = light(model, colourOf, 64 + (spec.ambient ?? 0), 768 + (spec.contrast ?? 0));
    const yOffset = (zoom * SINE[xan]) >> 16;
    const projection = spec.projection ?? PROJECTION;
    const zOffset = (zoom * COSINE[xan]) >> 16;
    const sinP = SINE[xan], cosP = COSINE[xan];
    const screen = vx.map((_, i) => {
        let x = vx[i], y = vy[i], z = vz[i], t;
        if (zan) {
            t = (y * SINE[zan] + x * COSINE[zan]) >> 16;
            y = (y * COSINE[zan] - x * SINE[zan]) >> 16;
            x = t;
        }
        if (yan) {
            t = (z * SINE[yan] + x * COSINE[yan]) >> 16;
            z = (z * COSINE[yan] - x * SINE[yan]) >> 16;
            x = t;
        }
        if (spec.ortho) {
            t = (y * cosP - z * sinP) >> 16;
            z = (y * sinP + z * cosP) >> 16;
            const scale = (zoom / PROJECTION) * (W / (spec.obj ?? W));
            return { x: W / 2 + x * scale, y: H / 2 + t * scale, z };
        }
        y += yOffset;
        z += zOffset;
        t = (y * cosP - z * sinP) >> 16;
        z = (y * sinP + z * cosP) >> 16;
        return { x: W / 2 + (x * projection) / z, y: H / 2 + (t * projection) / z, z };
    });
    if (box) fitTo(screen, box, W, H, spec.fit);
    const rgba = new Float64Array(W * H * 4);
    const faces = lit
        .map((face) => ({ ...face, pts: face.corners.map((v) => screen[v]) }))
        .map((face) => ({ ...face, depth: (face.pts[0].z + face.pts[1].z + face.pts[2].z) / 3 }))
        .sort((a, b) => b.depth - a.depth);
    for (const face of faces) {
        const [a, b, c] = face.pts;
        const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
        if (area >= 0) continue;
        const opacity = 1 - face.alpha / 255;
        const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x))), maxX = Math.min(W - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
        const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y))), maxY = Math.min(H - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
        for (let py = minY; py <= maxY; py++)
            for (let px = minX; px <= maxX; px++) {
                const cx = px + 0.5, cy = py + 0.5;
                const w0 = ((b.x - cx) * (c.y - cy) - (c.x - cx) * (b.y - cy)) / area;
                const w1 = ((c.x - cx) * (a.y - cy) - (a.x - cx) * (c.y - cy)) / area;
                const w2 = 1 - w0 - w1;
                if (w0 < 0 || w1 < 0 || w2 < 0) continue;
                const [h0, h1, h2] = face.colours;
                const lum = Math.round(w0 * (h0 & 127) + w1 * (h1 & 127) + w2 * (h2 & 127));
                const rgb = hslRgb((h0 & 0xff80) | lum);
                const o = (py * W + px) * 4;
                const src = [(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255];
                const keep = 1 - opacity;
                for (let k = 0; k < 3; k++) rgba[o + k] = src[k] * opacity + rgba[o + k] * keep;
                rgba[o + 3] = opacity + rgba[o + 3] * keep;
            }
    }
    return rgba;
}

function png(rgba, W, H) {
    const raw = Buffer.alloc(H * (W * 4 + 1));
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 4;
            const o = y * (W * 4 + 1) + 1 + x * 4;
            const a = rgba[i + 3];
            for (let k = 0; k < 3; k++) raw[o + k] = a > 0 ? Math.min(255, Math.round(rgba[i + k] / a)) : 0;
            raw[o + 3] = Math.round(a * 255);
        }
    const crcTable = Array.from({ length: 256 }, (_, n) => {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        return c >>> 0;
    });
    const crc = (buf) => {
        let c = 0xffffffff;
        for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
        return (c ^ 0xffffffff) >>> 0;
    };
    const chunk = (type, data) => {
        const head = Buffer.alloc(8);
        head.writeUInt32BE(data.length, 0);
        head.write(type, 4, "ascii");
        const tail = Buffer.alloc(4);
        tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
        return Buffer.concat([head, data, tail]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(W, 0);
    ihdr.writeUInt32BE(H, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

/** The model posed at every [spec.step]th client tick of [spec.seq] ([spec.frames] poses), or as stored. */
async function posesOf(spec, model) {
    if (spec.seq == null) return [model];
    const anim = await model.loadAnimation(cache, spec.seq, true);
    const alphas = await alphasOf(spec.seq, model);
    const timeline = anim.vertexData.flatMap((vertices, i) => Array(anim.lengths[i]).fill({ vertices, alphas: alphas?.[i] ?? model.faceAlphas }));
    const step = spec.step ?? 1;
    const count = spec.frames ?? Math.ceil(timeline.length / step);
    return Array.from({ length: count }, (_, k) => {
        const { vertices, alphas } = timeline[(k * step) % timeline.length];
        return Object.assign(Object.create(Object.getPrototypeOf(model)), model, {
            faceAlphas: alphas,
            vertexPositionsX: vertices.map((v) => v[0]),
            vertexPositionsY: vertices.map((v) => -v[1]),
            vertexPositionsZ: vertices.map((v) => v[2]),
        });
    });
}

/**
 * Face transparency per frame of a frame-based [seq]: the client's Model.transform type 5 adds 8 x the
 * frame's x value to every face in the label's alpha group (osrscachereader skips this transform).
 */
async function alphasOf(seq, model) {
    const def = (await cache.getFile(IndexType.CONFIGS.id, ConfigType.SEQUENCE.id, seq)).def;
    if (!model.faceLabelsAlpha || def.animMayaID > 0 || !def.frameIDs) return null;
    const frames = await Promise.all(def.frameIDs.map((id) => cache.getDef(IndexType.FRAMES.id, id >> 16, id & 65535)));
    return frames.map((frame) => {
        const alphas = Array.from({ length: model.faceCount }, (_, f) => (model.faceAlphas?.[f] ?? 0) & 255);
        for (let j = 0; j < frame.translator_x.length; j++) {
            const type = frame.indexFrameIds[j];
            if (frame.framemap.types[type] !== 5) continue;
            for (const label of frame.framemap.frameMaps[type])
                for (const face of model.faceLabelsAlpha[label] ?? []) alphas[face] = Math.max(0, Math.min(255, alphas[face] + frame.translator_x[j] * 8));
        }
        return alphas;
    });
}

const PROBE = 512;

/** The span of [mass] left once the outer 2% of it each side is dropped (stray slivers and loose bits). */
function trimmed(mass) {
    const total = mass.reduce((sum, v) => sum + v, 0);
    let from = 0, to = mass.length, seen = 0;
    while (from < mass.length && (seen += mass[from]) <= total * 0.02) from++;
    seen = 0;
    while (to > from && (seen += mass[to - 1]) <= total * 0.02) to--;
    return total > 0 ? [from, to] : [0, 0];
}

/**
 * Where the visible pixels of [spec]'s drawing lie, relative to the canvas centre at the spec's own zoom: drawn on a
 * PROBE x PROBE canvas at a zoom small enough for the whole model to land on it, then made larger while it stays small.
 */
function probeBox(spec, model) {
    for (let factor = 1 / 16; ; factor *= 4) {
        const rgba = render({ ...spec, fit: undefined, zoom: spec.zoom * factor, width: PROBE, height: PROBE }, model);
        const cols = new Float64Array(PROBE), rows = new Float64Array(PROBE);
        for (let y = 0; y < PROBE; y++)
            for (let x = 0; x < PROBE; x++) {
                const alpha = rgba[(y * PROBE + x) * 4 + 3];
                cols[x] += alpha;
                rows[y] += alpha;
            }
        const [minX, maxX] = trimmed(cols), [minY, maxY] = trimmed(rows);
        const size = Math.max(maxX - minX, maxY - minY);
        if ((size >= PROBE / 8 && minX > 0 && minY > 0 && maxX < PROBE && maxY < PROBE) || factor >= 64) {
            const at = (v) => (v - PROBE / 2) / factor;
            return { minX: at(minX), maxX: at(maxX), minY: at(minY), maxY: at(maxY) };
        }
    }
}

/** Scales and centres projected [screen] points so what the probe saw in [box] fills W x H less [margin] pixels. */
function fitTo(screen, box, W, H, margin) {
    const scale = Math.min((W - margin * 2) / Math.max(1, box.maxX - box.minX), (H - margin * 2) / Math.max(1, box.maxY - box.minY));
    const cx = (box.minX + box.maxX) / 2, cy = (box.minY + box.maxY) / 2;
    for (const p of screen) {
        p.x = W / 2 + (p.x - W / 2 - cx) * scale;
        p.y = H / 2 + (p.y - H / 2 - cy) * scale;
    }
}

/** An npc's models (or an item's inventory model) merged into one, with the definition's recolours. */
async function configModel(spec) {
    const npc = spec.npc != null;
    const def = npc ? await cache.getNPC(spec.npc) : await cache.getItem(spec.item);
    const ids = npc ? (spec.chathead ? def.chatheadModels : def.models) : [def.inventoryModel];
    const parts = await Promise.all(ids.map((id) => cache.getDef(IndexType.MODELS.id, id)));
    const model = parts.length === 1 ? parts[0] : new ModelGroup(parts).getMergedModel();
    (def.recolorToFind ?? []).forEach((from, i) => model.recolor(from, def.recolorToReplace[i]));
    return model;
}

/** Lays [frames] (each W x H) side by side. */
function strip(frames, W, H) {
    const out = new Float64Array(W * frames.length * H * 4);
    frames.forEach((rgba, f) => {
        for (let y = 0; y < H; y++) out.set(rgba.subarray(y * W * 4, (y + 1) * W * 4), (y * W * frames.length + f * W) * 4);
    });
    return out;
}

/** A cache sprite frame on its full canvas, as premultiplied RGBA for [png]. */
async function cacheSprite(spec) {
    const s = (await cache.getDef(IndexType.SPRITES.id, spec.sprite)).sprites[spec.frame ?? 0];
    const width = s.maxWidth || s.width;
    const height = s.maxHeight || s.height;
    const rgba = new Float64Array(width * height * 4);
    for (let y = 0; y < s.height; y++)
        for (let x = 0; x < s.width; x++) {
            const p = s.pixels[y * s.width + x];
            const alpha = ((p >>> 24) & 255) / 255;
            if (!alpha) continue;
            const i = ((y + s.offsetY) * width + x + s.offsetX) * 4;
            rgba.set([((p >> 16) & 255) * alpha, ((p >> 8) & 255) * alpha, (p & 255) * alpha, alpha], i);
        }
    return { rgba, width, height };
}

mkdirSync(OUT, { recursive: true });
for (const spec of sprites) {
    if (spec.sprite != null) {
        const { rgba, width, height } = await cacheSprite(spec);
        writeFileSync(join(OUT, `${spec.name}.png`), png(rgba, width, height));
        continue;
    }
    const model = spec.npc != null || spec.item != null ? await configModel(spec) : await cache.getDef(IndexType.MODELS.id, spec.model);
    const frames = (await posesOf(spec, model)).map((pose) => render(spec, pose, spec.fit != null ? probeBox(spec, pose) : undefined));
    writeFileSync(join(OUT, `${spec.name}.png`), png(strip(frames, spec.width, spec.height), spec.width * frames.length, spec.height));
}
console.log(`Wrote ${sprites.length} model sprites to ${OUT}`);
process.exit(0);
