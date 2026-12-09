import { cacheSound, Sound, SoundCache } from "osrs-sdk";
import { gv } from "../assets";
import type { Gameval } from "../generated/gamevals";

type Synth = Extract<Gameval, `synth.${string}`>;

/** The game's volume for a one-off sound effect (the engine's cache sounds use the same). */
const VOLUME = 0.1;

/**
 * Plays a cache sound for something no animation carries (a projectile landing, a floor tile going off).
 * With [at] it is an area sound heard within [range] tiles of that tile, like the game's; without, the
 * player hears it at full volume. Every synth.<name> named in src/ ships in the sound pack (npm run gen/assets).
 */
export function sfx(name: Synth, at?: { x: number; y: number }, range = 15, delayMs = 0) {
    const area = at ? { location: { x: at.x, y: at.y } as never, range, retain: 0 } : undefined;
    SoundCache.play(new Sound(cacheSound(gv(name)), VOLUME, delayMs, area));
}
