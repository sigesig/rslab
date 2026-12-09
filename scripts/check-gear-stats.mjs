#!/usr/bin/env node
// Lists every item in src/generated/gear-items.ts whose bonuses differ from the wiki DPS calculator's
// (weirdgloop/osrs-dps-calc cdn/json/equipment.json), matched by id, else by name. Differences that are
// right on the wiki belong in WIKI_STATS in scripts/gen-gear.mjs. Exits 1 when any are left.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const URL = "https://raw.githubusercontent.com/weirdgloop/osrs-dps-calc/main/cdn/json/equipment.json";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "src/generated/gear-items.ts"), "utf8");
const gear = JSON.parse(source.slice(source.indexOf("= {") + 2, source.lastIndexOf("}") + 1));
const wiki = await (await fetch(URL)).json();
const byId = new Map(wiki.map((item) => [item.id, item]));
const byName = new Map();
for (const item of wiki) if (!byName.has(item.name.toLowerCase())) byName.set(item.name.toLowerCase(), item);

let differ = 0;
for (const [name, item] of Object.entries(gear)) {
    const w = byName.get(name) && item.name.toLowerCase() !== name ? byName.get(name) : byId.get(item.id) ?? byName.get(name);
    if (!w || item.slot === null) continue;
    const ours = { attack: item.attack, defence: item.defence, meleeStrength: item.meleeStrength, rangedStrength: item.rangedStrength, magicDamage: item.magicDamage, prayer: item.prayer };
    const theirs = {
        attack: ["stab", "slash", "crush", "magic", "ranged"].map((k) => w.offensive[k]),
        defence: ["stab", "slash", "crush", "magic", "ranged"].map((k) => w.defensive[k]),
        meleeStrength: w.bonuses.str,
        rangedStrength: w.bonuses.ranged_str,
        magicDamage: w.bonuses.magic_str / 1000,
        prayer: w.bonuses.prayer,
    };
    const fields = Object.keys(ours).filter((k) => JSON.stringify(ours[k]) !== JSON.stringify(theirs[k]));
    if (!fields.length) continue;
    differ++;
    console.log(`${name}: ${fields.map((k) => `${k} ${JSON.stringify(ours[k])} -> ${JSON.stringify(theirs[k])}`).join(", ")}`);
}
console.log(`${Object.keys(gear).length} items, ${differ} differ from the wiki`);
process.exit(differ ? 1 : 0);
