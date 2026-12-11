import type { Gameval } from "../generated/gamevals.js";
import type { Element } from "./weakness.js";

/**
 * The cache spotanim each player weapon shoots, for weapons that don't name their own (the engine's and the
 * gear setups' classes drew a coloured ball instead). Bows and crossbows show the ammo they fire.
 */

export const WEAPON_SPOTS: Record<string, Gameval> = {
    "bow of faerdhinen": "spotanim.sp_attack_arrow_travel_faerdhinen",
    "crystal bow": "spotanim.sp_attack_glow_arrow_travel",
    "karil's crossbow": "spotanim.crossbowbolt_travel",
    "dragon knife": "spotanim.dragon_tknife_travel",
    "rune thrownaxe": "spotanim.rune_taxe_travel",
    "dragon thrownaxe": "spotanim.dragon_taxe_travel",
    "toktz-xil-ul": "spotanim.tzhaar_ring_throw_attack",
    "black chinchompa": "spotanim.black_chinchompa_grenade",
    "eclipse atlatl": "spotanim.vfx_atlatl_projectile_01",
    "heavy ballista": "spotanim.ballista_travel",
    "trident of the seas": "spotanim.slayer_tots_projectile",
    "trident of the swamp": "spotanim.toxic_tots_projectile",
    "sanguinesti staff": "spotanim.sanguinesti_staff_travel",
    "tumeken's shadow": "spotanim.tumekens_shadow_travel",
    "warped sceptre": "spotanim.vfx_warped_sceptre_projectile_projectile",
    "iban's staff": "spotanim.ibanblast_travel",
};

/** Ammo by name, first match wins (dragon bolts before plain bolts). */
export const AMMO_SPOTS: [RegExp, Gameval][] = [
    [/dragon arrow/, "spotanim.ii_dragon_arrow_normal_projanim"],
    [/amethyst arrow/, "spotanim.amethyst_arrow_travel"],
    [/rune arrow/, "spotanim.rune_arrow_travel"],
    [/dragon .*bolts|dragon bolts/, "spotanim.dragon_crossbowbolt_travel"],
    [/bolts/, "spotanim.crossbowbolt_travel"],
    [/javelin/, "spotanim.ballista_travel"],
    [/atlatl dart/, "spotanim.vfx_atlatl_projectile_01"],
];

export const SURGE_SPOTS: Record<Element, Gameval> = {
    air: "spotanim.windsurge_travel",
    water: "spotanim.watersurge_travel",
    earth: "spotanim.earthsurge_travel",
    fire: "spotanim.firesurge_travel",
};

/** Every spotanim above, for the asset build. */
/** Dark Demonbane (a purging staff autocasting at demons, src/site/gearItems.ts): cast and hit, no projectile. */
export const DEMONBANE_SPOTS: readonly Gameval[] = ["spotanim.dark_demonbane_cast_spotanim", "spotanim.dark_demonbane_hit_spotanim"];

export const PLAYER_SPOTS: readonly Gameval[] = [...new Set([...Object.values(WEAPON_SPOTS), ...AMMO_SPOTS.map(([, spot]) => spot), ...Object.values(SURGE_SPOTS), ...DEMONBANE_SPOTS])];

