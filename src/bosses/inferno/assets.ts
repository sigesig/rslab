import type { CacheAssets } from "osrs-sdk/asset-manifest";
import { gv } from "../../assets";

/**
 * Inferno requirements. Pose index = 0 idle and 1 walk (from the npc definition), then 2 + the position
 * of each entry in `animations`; the order below keeps upstream's GLB animation indices where it can.
 */
export const INFERNO_ASSETS = {
  npcs: {
    jalNib: {
      id: gv("npc.inferno_nibbler"),
      animations: { attack: gv("seq.jalnib_attack"), defend: gv("seq.jalnib_defend"), death: gv("seq.jalnib_death") },
    },
    jalMejRah: {
      id: gv("npc.inferno_creature_harpie"),
      animations: { attack: gv("seq.jalmejrah_attack"), defend: gv("seq.jalmejrah_defend"), death: gv("seq.jalmejrah_death") },
    },
    jalAk: {
      id: gv("npc.inferno_creature_splitter"),
      animations: {
        magic: gv("seq.jalak_attack_magic"),
        melee: gv("seq.jalak_attack_melee"),
        ranged: gv("seq.jalak_attack_ranged"),
        defend: gv("seq.jalak_defend"),
        death: gv("seq.jalak_death"),
      },
    },
    jalAkRekMej: { id: gv("npc.inferno_creature_splitter_mage"), animations: { attack: gv("seq.jalak_attack_magic"), death: gv("seq.jalak_death") } },
    jalAkRekXil: { id: gv("npc.inferno_creature_splitter_range"), animations: { attack: gv("seq.jalak_attack_ranged"), death: gv("seq.jalak_death") } },
    jalAkRekKet: { id: gv("npc.inferno_creature_splitter_melee"), animations: { attack: gv("seq.jalak_attack_melee"), death: gv("seq.jalak_death") } },
    jalImKot: {
      id: gv("npc.inferno_creature_melee"),
      animations: {
        attack: gv("seq.jalimkot_attack"),
        digDown: gv("seq.jalimkot_digdown"),
        digUp: gv("seq.jalimkot_digup"),
        defend: gv("seq.jalimkot_defend"),
        death: gv("seq.jalimkot_death"),
      },
    },
    jalXil: {
      id: gv("npc.inferno_creature_ranger"),
      animations: { ranged: gv("seq.jalxil_attack_ranged"), melee: gv("seq.jalxil_attack_melee"), death: gv("seq.jalxil_death"), defend: gv("seq.jalxil_defend") },
    },
    jalZek: {
      id: gv("npc.inferno_creature_mager"),
      animations: { magic: gv("seq.jalakxil_attack_magic"), resurrect: gv("seq.jalakxil_resurrect"), melee: gv("seq.jalakxil_attack_melee"), death: gv("seq.jalakxil_death") },
    },
    jalTokJad: {
      id: gv("npc.inferno_jad"),
      animations: {
        magic: gv("seq.jaltokjad_attack_magic"),
        ranged: gv("seq.jaltokjad_attack_ranged"),
        melee: gv("seq.jaltokjad_attack_melee"),
        defend: gv("seq.jaltokjad_defend"),
        death: gv("seq.jaltokjad_death"),
      },
    },
    ytHurKot: {
      id: gv("npc.inferno_jad_healer"),
      animations: { attack: gv("seq.lizard_cleric_attack"), heal: gv("seq.lizard_cleric_heal"), defend: gv("seq.lizard_cleric_defend"), death: gv("seq.lizard_cleric_death") },
    },
    tzKalZuk: {
      id: gv("npc.inferno_tzkalzuk_placeholder"),
      animations: { attack: gv("seq.zuk_attack"), defend: gv("seq.zuk_defend"), death: gv("seq.zuk_death"), spawn: gv("seq.zuk_spawn") },
    },
    zukShield: {
      id: gv("npc.inferno_moving_safespot"),
      animations: { hit: gv("seq.moving_safe_spot_hit"), death: gv("seq.moving_safe_spot_death") },
    },
    jalMejJak: {
      id: gv("npc.inferno_zuk_healer"),
      animations: {
        attack: gv("seq.dagannoth_water_creature_attack"),
        springUp: gv("seq.dagannoth_water_creature_spring_up"),
        defend: gv("seq.dagannoth_water_creature_defend"),
        death: gv("seq.dagannoth_water_creature_death"),
      },
    },
    rockySupport: { id: gv("npc.inferno_invisible_3x3"), animations: {} },
  },
  regions: {
    inferno: { id: 9043 },
  },
  spotAnims: {
    zukProjectile: { id: gv("spotanim.inferno_zuk_projectile") },
    zekProjectile: { id: gv("spotanim.inferno_zek_projectile") },
    xilProjectile: { id: gv("spotanim.inferno_xil_projectile") },
    splitterRange: { id: gv("spotanim.inferno_splitter_range") },
    babySplitterRange: { id: gv("spotanim.inferno_babysplitter_range") },
    splitterMage: { id: gv("spotanim.inferno_splitter_mage") },
    babySplitterMage: { id: gv("spotanim.inferno_babysplitter_mage") },
    harpieProjectile: { id: gv("spotanim.inferno_harpie_proj") },
    jadMage: { id: gv("spotanim.tzhaar_fire_spit_travel") },
    jadRange: { id: gv("spotanim.tzhaar_rock_smash") },
    healerSpark: { id: gv("spotanim.wild_falloff_meteor_flying") },
    healerSplat: { id: gv("spotanim.wild_falloff_meteor_blast") },
  },
  /** Cache sound ids named in upstream's .ogg files (see sounds.ts). */
  sounds: {
    infernoFireBlast: { id: 155 },
    infernoFireBreath: { id: 159 },
    infernoFireWaveCastAndFire: { id: 162 },
    infernoFireWaveHit: { id: 163 },
    infernoDragonHit: { id: 410 },
    infernoMageRanger: { id: 598 },
  },
} satisfies CacheAssets;

export const ASSETS = INFERNO_ASSETS satisfies CacheAssets;
