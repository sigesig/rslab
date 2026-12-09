import { Sound, cacheSound } from "osrs-sdk";
import { gv } from "../../assets";

/**
 * Upstream's .ogg files as cache sounds: each file name carries its cache id, named here by Jagex's sound
 * list. null = upstream's own recording with no id in its name; those stay silent.
 */
const INFERNO_SOUNDS = {
  fireBlast: gv("synth.fireblast_cast_and_fire"),
  fireBreath: gv("synth.firebreath"),
  fireWaveCastAndFire: gv("synth.firewave_cast_and_fire"),
  fireWaveHit: gv("synth.firewave_hit"),
  dragonHit: gv("synth.dragon_hit"),
  mageRanger: gv("synth.magmaquiris_attack"),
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
