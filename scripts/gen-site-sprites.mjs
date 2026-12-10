#!/usr/bin/env node
// Extracts the interface sprites the site's homescreen is built from, straight from the cache: every
// hiscores boss icon, the overhead protection prayers, Combat Achievements tier swords, the dark
// interface backing, the equipment slot tile and empty-slot icons, and the steel window border and
// stone button as 9-slice images for CSS border-image. Sprite ids come from RuneLite's SpriteID
// gameval table (pinned like gen-gamevals). Writes public/site-sprites/*.png and sprites.json (which
// boss icons exist). Run after `npm run assets`.
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { deflateSync, gunzipSync } from "node:zlib";

const RUNELITE_SHA = "53b7a5ec927c2afd2d2ae9c43b369a86a0de23a1";
/** OpenRS2 cache (rev 243) the ToA invocation sprites are read from. */
const SPRITE_CACHE = 2796;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "public", "site-sprites");

const { RSCache, IndexType } = await import(pathToFileURL(resolve(root, ".deps/osrscachereader/src/index.js")).href);
const cache = new RSCache(resolve(root, ".cache-render/openrs2/2499/cache"));
await cache.onload;

const url = `https://raw.githubusercontent.com/runelite/runelite/${RUNELITE_SHA}/runelite-api/src/main/java/net/runelite/api/gameval/SpriteID.java`;
const java = await (await fetch(url)).text();

/** Named constants of one nested class of SpriteID (`TOP_LEFT = _0` resolved to its id). */
function spriteClass(name) {
    const body = java.match(new RegExp(`class ${name}\\s*\\{([^}]*)\\}`))?.[1];
    if (!body) throw new Error(`SpriteID.${name} not found`);
    const raw = Object.fromEntries([...body.matchAll(/int (\w+) = (\w+);/g)].map((m) => [m[1], m[2]]));
    return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Number(/^\d+$/.test(v) ? v : raw[v])]));
}

/** A sprite frame as ARGB on its full canvas (maxWidth x maxHeight), the way the client places it. */
async function sprite(id, frame = 0) {
    if (id === undefined) return null;
    const def = await cache.getDef(IndexType.SPRITES.id, id).catch(() => null);
    const s = def?.sprites?.[frame];
    if (!s) return null;
    const width = s.maxWidth || s.width;
    const height = s.maxHeight || s.height;
    const pixels = new Uint32Array(width * height);
    for (let y = 0; y < s.height; y++)
        for (let x = 0; x < s.width; x++) {
            const p = s.pixels[y * s.width + x];
            const alpha = (p >>> 24) & 255;
            if (alpha) pixels[(y + s.offsetY) * width + x + s.offsetX] = ((alpha << 24) | (p & 0xffffff)) >>> 0;
        }
    return { width, height, pixels };
}

const blank = (width, height) => ({ width, height, pixels: new Uint32Array(width * height) });

function blit(into, img, dx, dy, flipX = false, flipY = false) {
    for (let y = 0; y < img.height; y++)
        for (let x = 0; x < img.width; x++) {
            const p = img.pixels[(flipY ? img.height - 1 - y : y) * img.width + (flipX ? img.width - 1 - x : x)];
            const tx = dx + x, ty = dy + y;
            if (p && tx >= 0 && ty >= 0 && tx < into.width && ty < into.height) into.pixels[ty * into.width + tx] = p;
        }
}

/** Corners and edges into one image for CSS border-image: corners keep their size, edges sit between them once. */
function nineSlice({ tl, tr, bl, br, top, bottom, left, right }) {
    const cw = Math.max(tl.width, bl.width), ch = Math.max(tl.height, tr.height);
    const ew = Math.max(top.width, bottom.width, 1), eh = Math.max(left.height, right.height, 1);
    const out = blank(cw * 2 + ew, ch * 2 + eh);
    blit(out, top.img, cw, 0, false, top.flip);
    blit(out, bottom.img, cw, ch + eh + ch - bottom.height, false, bottom.flip);
    blit(out, left.img, 0, ch, left.flip, false);
    blit(out, right.img, cw + ew + cw - right.width, ch, right.flip, false);
    blit(out, tl, 0, 0);
    blit(out, tr, out.width - tr.width, 0);
    blit(out, bl, 0, out.height - bl.height);
    blit(out, br, out.width - br.width, out.height - br.height);
    return { image: out, slice: { x: cw, y: ch } };
}

const edge = (img, flip = false) => ({ img, flip, width: img.width, height: img.height });

function png({ width, height, pixels }) {
    const raw = Buffer.alloc(height * (width * 4 + 1));
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const p = pixels[y * width + x];
            const o = y * (width * 4 + 1) + 1 + x * 4;
            raw[o] = (p >> 16) & 255;
            raw[o + 1] = (p >> 8) & 255;
            raw[o + 2] = p & 255;
            raw[o + 3] = (p >>> 24) & 255;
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
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

mkdirSync(OUT, { recursive: true });
const save = (name, img) => img && writeFileSync(join(OUT, `${name}.png`), png(img));
const manifest = { bosses: [], slices: {} };

// Only the 25x25 set carries the boss names; the 50x50 set lists the same bosses in the same order.
const small = spriteClass("IconBoss25x25");
const large = spriteClass("IconBoss50x50");
const smallIndex = Object.fromEntries(Object.entries(small).filter(([k]) => k.startsWith("_")).map(([k, id]) => [id, k]));
for (const [name, id] of Object.entries(small)) {
    if (name.startsWith("_")) continue;
    const img = await sprite(large[smallIndex[id]]);
    if (!img) continue;
    save(`boss-${name.toLowerCase()}`, img);
    manifest.bosses.push(name);
}

// Bosses the hiscores don't list get an item icon of theirs instead (see BossIcon in src/site/card.ts).
const ITEM_ICONS = { TORMENTED_DEMON: "TORMENTED_SYNAPSE" };
const itemJava = await (await fetch(url.replace("SpriteID.java", "ItemID.java"))).text();
for (const [name, item] of Object.entries(ITEM_ICONS)) {
    const id = Number(itemJava.match(new RegExp(`^\\tpublic static final int ${item} = (\\d+);`, "m"))?.[1]);
    if (!id) continue;
    execFileSync(process.execPath, [join(root, "scripts/gen-item-icons.mjs"), String(id)], { stdio: "ignore" });
    const icon = join(root, "public/item-icons", `${id}.png`);
    if (!existsSync(icon)) continue;
    copyFileSync(icon, join(OUT, `boss-${name.toLowerCase()}.png`));
    manifest.bosses.push(name);
}

const overheads = { melee: 0, ranged: 1, magic: 2 };
for (const [style, frame] of Object.entries(overheads)) save(`overhead-${style}`, await sprite(Number(java.match(/HEADICONS_PRAYER = (\d+);/)[1]), frame));

const swords = spriteClass("CaTierSwords");
for (let tier = 1; tier <= 6; tier++) save(`tier-${tier}`, await sprite(swords[`_${tier - 1}`]));

const backing = (name) => Number(java.match(new RegExp(`int ${name} = (\\d+);`))[1]);
save("backing-dark", await sprite(backing("TRADEBACKING_DARK")));
save("backing", await sprite(backing("TRADEBACKING")));

const steel = spriteClass("Steelborder");
const steelEdges = spriteClass("Steelborder2");
const [stl, str, sbl, sbr, stop, sright] = await Promise.all(
    [steel.TOP_LEFT, steel.TOP_RIGHT, steel.BOTTOM_LEFT, steel.BOTTOM_RIGHT, steelEdges.EDGE_TOP, steelEdges.EDGE_RIGHT].map((id) => sprite(id)),
);
const steelSlice = nineSlice({ tl: stl, tr: str, bl: sbl, br: sbr, top: edge(stop), bottom: edge(stop, true), left: edge(sright, true), right: edge(sright) });
save("steel-border", steelSlice.image);
manifest.slices.steel = steelSlice.slice;

for (const [file, cls] of [["stone-button", "V2StoneButton"], ["stone-button-in", "V2StoneButtonIn"]]) {
    const b = spriteClass(cls);
    const k = (n) => b[n] ?? b[`A_${n}`];
    const [tl, tr, bl, br, l, t, r, bo] = await Promise.all(["TOP_LEFT", "TOP_RIGHT", "BOTTOM_LEFT", "BOTTOM_RIGHT", "LEFT", "TOP", "RIGHT", "BOTTOM"].map((n) => sprite(k(n))));
    const slice = nineSlice({ tl, tr, bl, br, top: edge(t), bottom: edge(bo), left: edge(l), right: edge(r) });
    save(file, slice.image);
    manifest.slices[file] = slice.slice;
}

// The equipment tab's slot tile and the silhouettes of empty slots, for the homescreen's gear panel.
save("slot-tile", await sprite(spriteClass("Miscgraphics").EQUIPMENT_SLOT_TILE));
const worn = spriteClass("Wornicons");
for (const slot of ["HEAD", "CAPE", "NECK", "WEAPON", "RING", "TORSO", "SHIELD", "LEGS", "HANDS", "FEET", "AMMUNITION"]) save(`worn-${slot.toLowerCase()}`, await sprite(worn[slot]));

const divider = spriteClass("SteelborderDivider");
for (const [i, id] of Object.values(divider).entries()) save(`divider-${i}`, await sprite(id));

const spellOn = spriteClass("Magicon");
const spellOff = spriteClass("Magicoff");
save("spell-crumble_undead", await sprite(spellOn.CRUMBLE_UNDEAD));
save("spell-crumble_undead-off", await sprite(spellOff.CRUMBLE_UNDEAD));

// The loadout builder: the side panel's stone backing, prayer icons and skill icons.
save("side-background", await sprite(backing("SIDE_BACKGROUND")));
const prayers = spriteClass("Prayeron");
for (const name of ["PIETY", "RIGOUR", "AUGURY", "CHIVALRY", "EAGLE_EYE", "MYSTIC_MIGHT"]) save(`prayer-${name.toLowerCase()}`, await sprite(prayers[name]));
const stats = spriteClass("Staticons");
for (const name of ["ATTACK", "STRENGTH", "DEFENCE", "RANGED", "PRAYER", "MAGIC", "HITPOINTS"]) save(`stat-${name.toLowerCase()}`, await sprite(stats[name]));

// The ToA invocation picker: the lobby's invocation icons (lit and dark), the raid mode icons and the level bar.
// The pinned render cache predates these sprite ids, so they come from a newer OpenRS2 cache one group at a time.
const { default: SpriteLoader } = await import(pathToFileURL(resolve(root, ".deps/osrscachereader/src/cacheReader/loaders/SpriteLoader.js")).href);
async function newerSprite(id) {
    const res = await fetch(`https://archive.openrs2.org/caches/runescape/${SPRITE_CACHE}/archives/8/groups/${id}.dat`);
    if (!res.ok) return null;
    const box = Buffer.from(await res.arrayBuffer());
    const length = box.readInt32BE(1);
    const bytes = box[0] === 0 ? box.subarray(5, 5 + length) : box[0] === 2 ? gunzipSync(box.subarray(9, 9 + length)) : null;
    if (!bytes) return null;
    const s = new SpriteLoader().load(new Uint8Array(bytes), id).sprites[0];
    const width = s.maxWidth || s.width;
    const height = s.maxHeight || s.height;
    const pixels = new Uint32Array(width * height);
    for (let y = 0; y < s.height; y++)
        for (let x = 0; x < s.width; x++) {
            const p = s.pixels[y * s.width + x];
            const alpha = (p >>> 24) & 255;
            if (alpha) pixels[(y + s.offsetY) * width + x + s.offsetX] = ((alpha << 24) | (p & 0xffffff)) >>> 0;
        }
    return { width, height, pixels };
}
for (const [file, cls] of [["toa-inv", "ToaInvocationIcons"], ["toa-inv-off", "ToaInvocationIconsBlack"], ["toa-mode", "ToaDifficultyIcons"], ["toa-bar", "ToaInvocationsProgresBar"]])
    for (const [i, id] of Object.values(spriteClass(cls)).entries()) save(`${file}-${i}`, await newerSprite(id).catch(() => null));

writeFileSync(join(OUT, "sprites.json"), JSON.stringify(manifest, null, 1));
console.log(`Wrote ${manifest.bosses.length} boss icons and the interface sprites to ${OUT}`);
process.exit(0);
