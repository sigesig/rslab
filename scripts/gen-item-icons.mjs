#!/usr/bin/env node
// Renders the inventory icon of every "obj.x" item in src/generated/gamevals.ts and every gear-setup item
// in src/generated/gear-items.ts from the cache, the way the game client builds its 36x32 item sprites
// (ItemSpriteFactory in RuneLite's cache module):
// the inventory model lit with the item's ambient/contrast, rotated by xan2d/yan2d/zan2d, projected
// at zoom 512 round (16, 16), then given a black border and the 0x302020 drop shadow.
// Writes public/item-icons/<id>.png. Run after `npm run assets` has downloaded the cache.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { deflateSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = resolve(root, ".cache-render/openrs2/2499/cache");
const OUT = join(root, "public", "item-icons");
const WIDTH = 36;
const HEIGHT = 32;
const CENTRE = 16;
const ZOOM = 512;
const BRIGHTNESS = 0.6;
const BORDER = 0x010101;
const SHADOW = 0x302020;

const SINE = Array.from({ length: 2048 }, (_, i) => Math.trunc(65536 * Math.sin(i * 0.0030679615)));
const COSINE = Array.from({ length: 2048 }, (_, i) => Math.trunc(65536 * Math.cos(i * 0.0030679615)));

const { RSCache, IndexType, ConfigType } = await import(pathToFileURL(resolve(root, ".deps/osrscachereader/src/index.js")).href);
const cache = new RSCache(CACHE);
await cache.onload;

const gamevals = readFileSync(join(root, "src/generated/gamevals.ts"), "utf8");
const fromArgs = process.argv.slice(2).map(Number);
const gearFile = join(root, "src/generated/gear-items.ts");
const gear = existsSync(gearFile) ? readFileSync(gearFile, "utf8") : "";
const gearIds = [...gear.matchAll(/"id": (\d+)/g), ...gear.matchAll(/"doses": \[([\d,\s]+)\]/g)].flatMap((m) => m[1].split(",").map(Number));
const items = fromArgs.length
    ? fromArgs
    : [...new Set([...[...gamevals.matchAll(/"obj\.[a-z0-9_]+": (\d+)/g)].map((m) => Number(m[1])), ...gearIds])];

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
function light(model, colourOf, textureOf, ambient, contrast) {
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
        const texture = textureOf(f);
        // A textured face is lit as brightness alone (hsl 127): the texture gives its colour.
        const hsl = texture >= 0 ? 127 : colourOf(f);
        const corners = [model.faceVertexIndices1[f], model.faceVertexIndices2[f], model.faceVertexIndices3[f]];
        const colours =
            type(f) === 0
                ? corners.map((v) => shade(hsl, normals[v], scaled * Math.max(1, normals[v].n)))
                : corners.map(() => shade(hsl, faceNormals[f], Math.trunc(scaled / 2) + scaled));
        const uv = texture >= 0 ? [0, 1, 2].map((k) => [model.faceTextureUCoordinates?.[f]?.[k] ?? 0, model.faceTextureVCoordinates?.[f]?.[k] ?? 0]) : null;
        faces.push({ corners, colours, alpha: alpha & 0xff, texture, uv });
    }
    return faces;
}

function render(def, model, textures) {
    const recolour = new Map((def.recolorToFind ?? []).map((c, i) => [c, def.recolorToReplace[i]]));
    const colourOf = (f) => {
        const c = model.faceColors?.[f] ?? 0;
        return recolour.get(c) ?? c;
    };
    const retexture = new Map((def.retextureToFind ?? []).map((t, i) => [t, def.retextureToReplace[i]]));
    const textureOf = (f) => {
        const t = model.faceTextures?.[f] ?? -1;
        return t >= 0 && textures.has(retexture.get(t) ?? t) ? (retexture.get(t) ?? t) : -1;
    };
    const sx = (def.resizeX ?? 128) / 128, sy = (def.resizeY ?? 128) / 128, sz = (def.resizeZ ?? 128) / 128;
    const vx = Array.from(model.vertexPositionsX, (v) => Math.trunc(v * sx));
    const vy = Array.from(model.vertexPositionsY, (v) => Math.trunc(v * sy));
    const vz = Array.from(model.vertexPositionsZ, (v) => Math.trunc(v * sz));
    const lit = light({ ...model, vertexPositionsX: vx, vertexPositionsY: vy, vertexPositionsZ: vz }, colourOf, textureOf, (def.ambient ?? 0) + 64, (def.contrast ?? 0) + 768);
    const height = Math.max(0, ...vy.map((y) => -y));
    const zoom = def.zoom2d;
    const xan = def.xan2d & 2047, yan = def.yan2d & 2047, zan = def.zan2d & 2047;
    const yOffset = (height >> 1) + ((zoom * SINE[xan]) >> 16) + def.yOffset2d;
    const zOffset = ((zoom * COSINE[xan]) >> 16) + def.yOffset2d;
    const sinP = SINE[xan], cosP = COSINE[xan];
    const zBase = (sinP * yOffset + cosP * zOffset) >> 16;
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
        x += def.xOffset2d;
        y += yOffset;
        z += zOffset;
        t = (y * cosP - z * sinP) >> 16;
        z = (y * sinP + z * cosP) >> 16;
        return { x: CENTRE + (x * ZOOM) / z, y: CENTRE + (t * ZOOM) / z, z: z - zBase };
    });
    const pixels = new Int32Array(WIDTH * HEIGHT);
    const depth = new Float64Array(WIDTH * HEIGHT).fill(Infinity);
    for (const face of lit) {
        const [a, b, c] = face.corners.map((v) => screen[v]);
        const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
        if (area >= 0) continue;
        const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x))), maxX = Math.min(WIDTH - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
        const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y))), maxY = Math.min(HEIGHT - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
        for (let py = minY; py <= maxY; py++)
            for (let px = minX; px <= maxX; px++) {
                const cx = px + 0.5, cy = py + 0.5;
                const w0 = ((b.x - cx) * (c.y - cy) - (c.x - cx) * (b.y - cy)) / area;
                const w1 = ((c.x - cx) * (a.y - cy) - (a.x - cx) * (c.y - cy)) / area;
                const w2 = 1 - w0 - w1;
                if (w0 < 0 || w1 < 0 || w2 < 0) continue;
                const z = w0 * a.z + w1 * b.z + w2 * c.z;
                const i = py * WIDTH + px;
                if (z >= depth[i]) continue;
                const texel = face.texture >= 0 ? sampleTexture(textures.get(face.texture), face.uv, w0, w1, w2) : undefined;
                if (texel === null) continue;
                depth[i] = z;
                const [h0, h1, h2] = face.colours;
                const lum = Math.round(w0 * (h0 & 127) + w1 * (h1 & 127) + w2 * (h2 & 127));
                pixels[i] = texel === undefined ? hslRgb((h0 & 0xff80) | lum) : shadeTexel(texel, lum);
            }
    }
    const bordered = Int32Array.from(pixels, (p, i) => {
        if (p) return p;
        const x = i % WIDTH, y = Math.floor(i / WIDTH);
        const near = (x > 0 && pixels[i - 1]) || (y > 0 && pixels[i - WIDTH]) || (x < WIDTH - 1 && pixels[i + 1]) || (y < HEIGHT - 1 && pixels[i + WIDTH]);
        return near ? BORDER : 0;
    });
    for (let y = HEIGHT - 1; y > 0; y--)
        for (let x = WIDTH - 1; x > 0; x--) {
            const i = y * WIDTH + x;
            if (!bordered[i] && bordered[i - 1 - WIDTH]) bordered[i] = SHADOW;
        }
    return bordered;
}

/** The texel under barycentric (w0, w1, w2) of a face's corner uvs, wrapping like the client; null where it is see-through. */
function sampleTexture(texture, uv, w0, w1, w2) {
    const u = w0 * uv[0][0] + w1 * uv[1][0] + w2 * uv[2][0];
    const v = w0 * uv[0][1] + w1 * uv[1][1] + w2 * uv[2][1];
    const x = ((Math.floor(u * texture.width) % texture.width) + texture.width) % texture.width;
    const y = ((Math.floor(v * texture.height) % texture.height) + texture.height) % texture.height;
    const argb = texture.pixels[y * texture.width + x] >>> 0;
    return argb >>> 24 === 0 ? null : argb & 0xffffff;
}

/** A texel lit by the face's brightness (0-127, 128 leaves it as is) and brightened like the client's palette. */
function shadeTexel(rgb, lum) {
    const channel = (c) => Math.min(255, Math.floor(Math.pow(Math.min(1, (c / 256) * (lum / 128)), BRIGHTNESS) * 256));
    return (channel((rgb >> 16) & 255) << 16) | (channel((rgb >> 8) & 255) << 8) | channel(rgb & 255) || 1;
}

function png(pixels) {
    const raw = Buffer.alloc(HEIGHT * (WIDTH * 4 + 1));
    for (let y = 0; y < HEIGHT; y++)
        for (let x = 0; x < WIDTH; x++) {
            const p = pixels[y * WIDTH + x];
            const o = y * (WIDTH * 4 + 1) + 1 + x * 4;
            raw[o] = (p >> 16) & 255;
            raw[o + 1] = (p >> 8) & 255;
            raw[o + 2] = p & 255;
            raw[o + 3] = p ? 255 : 0;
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
    ihdr.writeUInt32BE(WIDTH, 0);
    ihdr.writeUInt32BE(HEIGHT, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const textureCache = new Map();
async function texturesOf(def, model) {
    const ids = new Set([...(model.faceTextures ?? []), ...(def.retextureToReplace ?? [])].filter((t) => t >= 0));
    const out = new Map();
    for (const id of ids) {
        if (!textureCache.has(id)) {
            const texture = await cache.getDef(IndexType.TEXTURES.id, 0, id, { loadSprites: true }).catch(() => null);
            textureCache.set(id, texture?.sprites?.[0]?.def?.sprites?.[0] ?? null);
        }
        if (textureCache.get(id)) out.set(id, textureCache.get(id));
    }
    return out;
}

mkdirSync(OUT, { recursive: true });
for (const id of items) {
    const def = await cache.getDef(IndexType.CONFIGS.id, ConfigType.ITEM.id, id);
    const model = await cache.getDef(IndexType.MODELS.id, def.inventoryModel);
    writeFileSync(join(OUT, `${id}.png`), png(render(def, model, await texturesOf(def, model))));
}
console.log(`Wrote ${items.length} item icons to ${OUT}`);
process.exit(0);
