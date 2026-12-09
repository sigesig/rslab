import { Sound, cacheSound } from "osrs-sdk";

/**
 * Cache sound ids for upstream's .ogg files (the number in each file name is its cache id).
 * null = upstream's own recording with no id in its name yet; those stay silent until mapped.
 */
export const INFERNO_SOUNDS = {
  fireBlast: 155,
  fireBreath: 159,
  fireWaveCastAndFire: 162,
  fireWaveHit: 163,
  dragonHit: 410,
  mageRanger: 598,
  meleer: null,
  bat: null,
  blob: null,
  meleeHit: null,
  rangerMagerHit: null,
} as const satisfies Record<string, number | null>;

export function infernoSound(key: keyof typeof INFERNO_SOUNDS, volume = 0.1): Sound | undefined {
  const id = INFERNO_SOUNDS[key];
  return id === null ? undefined : new Sound(cacheSound(id), volume);
}
