#!/usr/bin/env node
// Resolves every item named in src/bosses/*/gear.ts (in-game names, as the OSRS wiki's setups write
// them) against the cache and writes src/generated/gear-items.ts: cache id, equipment slot, two-handed,
// attack speed and range, and the equipment bonuses from the item's params. The sim builds items the
// engine doesn't have from these (src/site/gearItems.ts); the homescreen draws their icons.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "src", "generated", "gear-items.ts");
const { RSCache, IndexType, ConfigType } = await import(pathToFileURL(resolve(root, ".deps/osrscachereader/src/index.js")).href);
const cache = new RSCache(resolve(root, ".cache-render/openrs2/2499/cache"));
await cache.onload;

/** Kinds of rune a pouch holds (src/core/runes.ts POUCH_CAPACITY). */
const POUCH_KINDS = { "rune pouch": 3, "divine rune pouch": 4 };

const names = new Map();
for (const boss of readdirSync(join(root, "src/bosses"))) {
    const file = join(root, "src/bosses", boss, "gear.ts");
    if (!existsSync(file)) continue;
    const { GEAR } = await import(pathToFileURL(file).href);
    for (const setup of GEAR) {
        if (setup.inventory.length > 28) throw new Error(`${boss} ${setup.key}: ${setup.inventory.length} inventory slots`);
        for (const item of [...Object.values(setup.worn), ...setup.inventory]) if (item) names.set(item.toLowerCase(), `${boss}/${setup.key}`);
        const pouch = setup.inventory.find((item) => item && POUCH_KINDS[item.toLowerCase()]);
        if (pouch && !setup.pouch) throw new Error(`${boss} ${setup.key}: a ${pouch} with no runes named (pouch: [] if the wiki's is empty)`);
        if (!setup.pouch) continue;
        if (!pouch) throw new Error(`${boss} ${setup.key}: pouch runes without a rune pouch in the inventory`);
        if (setup.pouch.length > POUCH_KINDS[pouch.toLowerCase()]) throw new Error(`${boss} ${setup.key}: ${setup.pouch.length} kinds of rune in a ${pouch}`);
        for (const rune of setup.pouch) names.set((Array.isArray(rune) ? rune[0] : rune).toLowerCase(), `${boss}/${setup.key} pouch`);
    }
}

// The loadout builder's extra items: resolved like the setups' items, skipped with a warning when unknown.
const { BUILDER_ITEMS } = await import(pathToFileURL(join(root, "src/site/builderItems.ts")).href);
const optional = new Set();
for (const item of BUILDER_ITEMS) {
    const name = item.toLowerCase();
    if (!names.has(name)) {
        names.set(name, "builder");
        optional.add(name);
    }
}

const byName = new Map();
for (const def of await cache.getAllDefs(IndexType.CONFIGS.id, ConfigType.ITEM.id)) {
    if (!def?.name || def.name === "null") continue;
    if ((def.notedTemplate ?? -1) !== -1 || (def.placeholderTemplate ?? -1) !== -1) continue;
    const key = def.name.toLowerCase();
    if (!byName.has(key) || def.id < byName.get(key).id) byName.set(key, def);
}

/** Items newer than the rev 236 cache, played as the closest item it has (as the engine does for the first two). */
const STAND_INS = {
    "necklace of rupture": "necklace of anguish",
    "seeking dragon arrow": "dragon arrow",
    "dragon shortsword": "dragon sword",
    "heavy bonesack": "bonesack",
};

/**
 * Equipment bonuses the wiki (and its DPS calculator, weirdgloop/osrs-dps-calc equipment.json) gives
 * differently from the rev 236 cache: later rebalances, the charged Dragonfire ward, and the stand-ins'
 * own stats. They win over the cache. scripts/check-gear-stats.mjs lists any new difference.
 */
const WIKI_STATS = {
    "pegasian boots": { rangedStrength: 1 },
    "master wand": { magicDamage: 0.1 },
    "blood ancient sceptre": { magicDamage: 0.1 },
    "dragonfire ward": { defence: [25, 30, 28, 28, 68] },
    "ghrazi rapier": { attack: [100, 55, 0, 0, 0], meleeStrength: 93 },
    "blade of saeldor (c)": { attack: [55, 100, 0, 0, 0], meleeStrength: 93 },
    "inquisitor's mace": { attack: [52, -4, 102, 0, 0], meleeStrength: 96 },
    "inquisitor's great helm": { attack: [0, 0, 10, -5, -5], meleeStrength: 6 },
    "inquisitor's hauberk": { attack: [0, 0, 16, -11, -10] },
    "inquisitor's plateskirt": { attack: [0, 0, 12, -9, -5] },
    "bellator ring": { attack: [0, 20, 0, 0, 0], meleeStrength: 6 },
    "soulreaper axe": { meleeStrength: 125 },
    "ursine chainmace": { defence: [0, 0, 0, 0, 0] },
    "viggora's chainmace": { defence: [0, 1, 0, 0, 0] },
    "necklace of rupture": { attack: [0, 0, 0, 0, 20], rangedStrength: 8, prayer: 3 },
    "seeking dragon arrow": { attack: [0, 0, 0, 0, 20], rangedStrength: 60 },
    "dragon shortsword": { attack: [65, 55, -2, 0, 0], defence: [0, 2, 1, 0, 0], meleeStrength: 63 },
};

// The reader decodes param keys with a signed low byte, so 189 (ranged strength) arrives as -67, where
// other params whose low byte is 189 land too: trust it only on ammo and ranged gear.
const param = (def, key) => Number(def.params?.[key] ?? def.params?.[key - 256] ?? 0);
const DOSES = /^(.*)\(([1-4])\)$/;

const items = {};
const missing = [];
for (const [name, where] of [...names].sort()) {
    const def = byName.get(name) ?? byName.get(STAND_INS[name]);
    if (!def && optional.has(name)) {
        console.warn(`Loadout builder item not in the cache, skipped: ${name}`);
        continue;
    }
    if (!def) {
        const near = [...byName.keys()].filter((k) => k.includes(name.split(/[ (]/)[0])).slice(0, 4);
        missing.push(`${name} (${where})${near.length ? ` - did you mean: ${near.join(", ")}` : ""}`);
        continue;
    }
    const attack = [0, 1, 2, 3, 4].map((k) => param(def, k));
    const slot = def.wearPos1 ?? null;
    const dosed = slot === null ? DOSES.exec(name) : null;
    const doses = dosed ? [1, 2, 3, 4].map((n) => byName.get(`${dosed[1]}(${n})`)?.id ?? null) : undefined;
    items[name] = {
        id: def.id,
        name: def.name,
        slot,
        twoHanded: def.wearPos2 === 5,
        stackable: def.stackable === 1,
        speed: param(def, 14) || undefined,
        range: param(def, 13) || undefined,
        attack,
        defence: [5, 6, 7, 8, 9].map((k) => param(def, k)),
        meleeStrength: param(def, 10),
        rangedStrength: param(def, 12) + (slot === 13 || attack[4] > 0 ? param(def, 189) : 0),
        magicDamage: param(def, 299) / 1000,
        prayer: param(def, 11),
        ...WIKI_STATS[name],
        ...(doses ? { doses } : {}),
    };
}
if (missing.length) {
    console.error(`Unknown item names in gear setups:\n  ${missing.join("\n  ")}`);
    process.exit(1);
}

mkdirSync(dirname(out), { recursive: true });
writeFileSync(
    out,
    `// Generated by scripts/gen-gear.mjs from cache 2499. Do not edit.\n` +
        `// Keyed by lower-case item name. slot is the cache wear position (0 head, 1 cape, 2 neck, 3 weapon, 4 body,\n` +
        `// 5 shield, 7 legs, 9 hands, 10 feet, 12 ring, 13 ammo); attack/defence are stab, slash, crush, magic, ranged.\n` +
        `export interface GearItem {\n    id: number;\n    name: string;\n    slot: number | null;\n    twoHanded: boolean;\n    stackable: boolean;\n    speed?: number;\n    range?: number;\n` +
        `    attack: number[];\n    defence: number[];\n    meleeStrength: number;\n    rangedStrength: number;\n    magicDamage: number;\n    prayer: number;\n` +
        `    /** A potion's ids at 1, 2, 3 and 4 doses. */\n    doses?: (number | null)[];\n}\n\n` +
        `export const GEAR_ITEMS: Record<string, GearItem> = ${JSON.stringify(items, null, 1)};\n`,
);
console.log(`Resolved ${Object.keys(items).length} gear items to ${out}`);
process.exit(0);
