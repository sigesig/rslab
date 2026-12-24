import { Sound, cacheSound } from "osrs-sdk";
import { gv } from "../../assets";

/**
 * The sounds the server sends for each monster, named by Jagex's sound list (which ones: Scim.GG's
 * recordings, MIT, docs/architecture/audio-sound-ids.md).
 */
const INFERNO_SOUNDS = {
  fireBlast: gv("synth.fireblast_cast_and_fire"),
  fireBreath: gv("synth.firebreath"),
  fireWaveCastAndFire: gv("synth.firewave_cast_and_fire"),
  fireWaveHit: gv("synth.firewave_hit"),
  dragonHit: gv("synth.dragon_hit"),
  mageRanger: gv("synth.magmaquiris_attack"),
  mageRangerHit: gv("synth.magmaquiris_hit"),
  mageRangerDeath: gv("synth.magmaquiris_death"),
  fireBlastHit: gv("synth.fireblast_hit"),
  dragonDeath: gv("synth.dragon_death"),
  bat: gv("synth.firebat_attack"),
  batHit: gv("synth.firebat_hit"),
  batDeath: gv("synth.firebat_death"),
  blob: gv("synth.lavabeast_attack"),
  blobHit: gv("synth.lavabeast_hit"),
  blobDeath: gv("synth.lavabeast_death"),
  blobMagicLand: gv("synth.surok_mindcontrol_impact"),
  blobRangedLand: gv("synth.fi_rock_hit"),
  meleer: gv("synth.lizard_cleric_attack"),
  meleerHit: gv("synth.lizard_cleric_hit"),
  meleerDeath: gv("synth.lizard_cleric_death"),
  digDown: gv("synth.mole_burrow_down"),
  digUp: gv("synth.mole_burrow_up"),
  resurrect: gv("synth.zanik_resurrection"),
  pillarCollapse: gv("synth._100_cauldron_explodes"),
  healerHit: gv("synth.water_creature_hit"),
  healerDeath: gv("synth.water_creature_death"),
} as const satisfies Record<string, number>;

export function infernoSound(key: keyof typeof INFERNO_SOUNDS, volume = 0.1): Sound {
  return new Sound(cacheSound(INFERNO_SOUNDS[key]), volume);
}
