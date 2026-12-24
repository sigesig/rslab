import { Sound, SoundCache, cacheSound } from "osrs-sdk";
import { gv } from "../../assets";

/**
 * The sounds the server sends during the waves, named by Jagex's sound list (which ones and when: Scim.GG's
 * recordings, MIT, docs/architecture/audio-sound-ids.md). The rest is in the monsters' own animations.
 */
const SOUNDS = {
  doom: gv("synth.doom_player_impact03"),
  javelinHit: gv("synth.varlamore_colossi_javelin_range_attack_hit_player_01"),
  artilleryFall: gv("synth.varlamore_colossi_javelin_artillery_attack_falling_whoosh_01"),
  artilleryLand: gv("synth.varlamore_colossi_javelin_range_attack_hit_floor_01"),
  javelinHurt: gv("synth.varlamore_colossi_javelin_hit_01"),
  shockwaveLand: gv("synth.toa_akka_projectle_impact_01"),
  manticoreThrow: gv("synth.manticore_triple_throw_projectile01"),
  orbLand: gv("synth.manticore_projectile01_impact_12"),
  manticoreHurt: gv("synth.magmaquiris_hit"),
  manticoreDeath: gv("synth.magmaquiris_death"),
  shamanLand: gv("synth.varl_serpent_shaman_water_impact_01"),
  seerCast: gv("synth.varlamore_fremennik_mage_fire_hit_01"),
  humanHurt: gv("synth.human_hit"),
  explosion: gv("synth.varl_audio_modifier_volatility_02"),
  bigExplosion: gv("synth.varl_audio_modifier_volatility_large_02"),
  jarFall: gv("synth.varl_audio_modifier_bee_swarm_jar_falling_01"),
  jarBreak: gv("synth.varl_audio_modifier_bee_swarm_jar_break02"),
  jarBreakAfter: gv("synth.varl_audio_modifier_bee_swarm_jar_break02_b"),
} as const satisfies Record<string, number>;

const CYCLE_MS = 20;

/** [delay] in 20 ms client cycles. */
export function colosseumSound(key: keyof typeof SOUNDS, delay = 0, volume = 0.1): Sound {
  return new Sound(cacheSound(SOUNDS[key]), volume, delay * CYCLE_MS);
}

export function playColosseumSound(key: keyof typeof SOUNDS, delay = 0) {
  SoundCache.play(colosseumSound(key, delay));
}
