import { existsSync, readdirSync } from "node:fs";
import { defineConfig } from "osrs-sdk-assets";
import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { COX_ASSETS } from "./src/assets";
import { GEAR_ITEMS } from "./src/generated/gear-items";
import { GAMEVALS } from "./src/generated/gamevals";
import { WEAPON_SOUNDS } from "./src/generated/weapon-sounds";
import { seqSoundTable, SimSounds } from "./src/core/sounds";
import { PLAYER_SPOTS } from "./src/core/playerSpots";
import { SPEC_SPOT_NAMES } from "./src/core/specSpots";

/** Each src/bosses/<key>/assets.ts exports its npcs, spot anims, rooms, ... as ASSETS. */
const bossDir = new URL("./src/bosses/", import.meta.url);
const bosses = readdirSync(bossDir).filter((name) => existsSync(new URL(`${name}/assets.ts`, bossDir)));
const modules = await Promise.all(bosses.map(async (name) => await import(`./src/bosses/${name}/assets.ts`)));
const fragments: CacheAssets[] = modules.map((module) => module.ASSETS);

/** A boss's assets.ts may also export sceneLocation(regionId, location) to drop or change scenery in its scenes. */
type SceneHook = <L>(regionId: number, location: L) => L | null;
const sceneHooks: SceneHook[] = modules.map((module) => module.sceneLocation).filter((hook): hook is SceneHook => typeof hook === "function");

/** Every wearable item in a boss's gear.ts setups, so the player model can show it on. */
const GEAR_ASSETS = {
    items: Object.fromEntries(Object.values(GEAR_ITEMS).filter((item) => item.slot !== null).map((item) => [`gear${item.id}`, { id: item.id }])),
} as CacheAssets;

/** What player weapons shoot and their specials show (src/core/playerSpots.ts, src/core/specSpots.ts, the shadow spells and crossbows of src/boss-kit/gear.ts). */
const PLAYER_ASSETS = {
    spotAnims: Object.fromEntries(
        [
            ...PLAYER_SPOTS,
            ...SPEC_SPOT_NAMES,
            "spotanim.acb_crossbowbolt_travel",
            "spotanim.dragon_crossbowbolt_travel",
            "spotanim.shadow_rush_travel",
            "spotanim.shadow_blitz_travel",
            "spotanim.shadow_rush_impact",
            "spotanim.shadow_burst_impact",
            "spotanim.shadow_blitz_impact",
            "spotanim.shadow_barrage_impact",
            "spotanim.xbows_blood_sacrifice_spot_anim",
        ].map((name) => [name.slice("spotanim.".length), { id: GAMEVALS[name as keyof typeof GAMEVALS] }]),
    ),
} as CacheAssets;

/**
 * Sounds: every synth.<name> a sim names (sfx calls, sounds.ts) and every weapon attack sound. Each
 * src/bosses/<key>/sounds.ts is baked into its animations by scripts/reader (see src/core/sounds.ts).
 */
const simSounds: SimSounds[] = await Promise.all(
    bosses.filter((name) => existsSync(new URL(`${name}/sounds.ts`, bossDir))).map(async (name) => (await import(`./src/bosses/${name}/sounds.ts`)).SOUNDS),
);
(globalThis as { RS_LAB_SEQ_SOUNDS?: unknown }).RS_LAB_SEQ_SOUNDS = seqSoundTable(simSounds, GAMEVALS);
const soundIds = new Set([
    ...Object.entries(GAMEVALS).filter(([name]) => name.startsWith("synth.")).map(([, id]) => id),
    ...Object.values(WEAPON_SOUNDS).flat().filter((id) => id > 0),
]);
const SOUND_ASSETS = { sounds: Object.fromEntries([...soundIds].map((id) => [`synth${id}`, { id }])) } as CacheAssets;

/** Category by category; two bosses may share an entry only if it is the same cache id. */
function merge(parts: CacheAssets[]): CacheAssets {
    const out: Record<string, Record<string, { id: number }>> = {};
    for (const part of parts)
        for (const [category, entries] of Object.entries(part)) {
            const into = (out[category] ??= {});
            for (const [name, entry] of Object.entries(entries as Record<string, { id: number }>)) {
                if (into[name] && into[name].id !== entry.id) throw new Error(`Two different ${category}.${name} assets: ${into[name].id} and ${entry.id}`);
                into[name] = entry;
            }
        }
    return out as CacheAssets;
}

export default defineConfig({
    cache: { openrs2: 2499 },
    assets: merge([COX_ASSETS, GEAR_ASSETS, PLAYER_ASSETS, SOUND_ASSETS, ...fragments]),
    outDir: "./public/osrs-assets",
    hooks: { sceneLocation: (regionId: number, location: unknown) => sceneHooks.reduce<unknown>((at, hook) => (at === null ? null : hook(regionId, at)), location) },
});
