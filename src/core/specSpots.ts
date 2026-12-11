import type { Gameval } from "../generated/gamevals.js";

/**
 * The graphics a weapon's special attack shows, by lower-case item name: a spotanim on the player as the special
 * starts, one on the target as the hit lands, and the projectile it flies instead of the weapon's usual one.
 * Heights are the server's, in cache units (128 = one tile). Names are Jagex's spotanim gamevals.
 */
export interface SpecSpot {
    player?: Gameval;
    playerHeight?: number;
    target?: Gameval;
    targetHeight?: number;
    projectile?: Gameval;
}

const WHIP: SpecSpot = { target: "spotanim.sp_attack_abyssal_whip", targetHeight: 100 };
const SHOVE: SpecSpot = { target: "spotanim.sp_attack_shove_spotanim", targetHeight: 100 };
const BALLISTA: SpecSpot = { target: "spotanim.ballista_special", targetHeight: 146 };
const SNAPSHOT: SpecSpot = { player: "spotanim.sp_attack_snapshot_spotanim", playerHeight: 92, projectile: "spotanim.sp_attack_glow_arrow_travel" };

export const SPEC_SPOTS: Record<string, SpecSpot> = {
    "abyssal bludgeon": { target: "spotanim.abyssal_miasma_spotanim_bludgeon" },
    "abyssal dagger": { player: "spotanim.abyssal_dagger_special_spotanim" },
    "abyssal tentacle": WHIP,
    "abyssal whip": WHIP,
    arclight: { player: "spotanim.dark_spec_spot" },
    emberlight: { player: "spotanim.vfx_emberlight_spec_02" },
    "bandos godsword": { player: "spotanim.dh_sword_update_bandos_special_spotanim" },
    "bone dagger": { player: "spotanim.dttd_dagger_sp_attack_spotanim" },
    "burning claws": { player: "spotanim.vfx_burning_claws_spec_02" },
    "dragon 2h sword": { player: "spotanim.dh_sword_update_dragon_2h_sword_special_spotanim" },
    "dragon crossbow": { target: "spotanim.firewave_impact" },
    "dragon claws": { player: "spotanim.dragon_claws_spot" },
    "dragon dagger": { player: "spotanim.sp_attack_puncture_spotanim", playerHeight: 100 },
    "dragon mace": { player: "spotanim.sp_attack_shatter_spotanim", playerHeight: 100 },
    "dragon warhammer": { player: "spotanim.dragon_warhammer_sa_spotanim" },
    "eclipse atlatl": { player: "spotanim.special_atlatl_cast_spotanim", playerHeight: 96, target: "spotanim.special_atlatl_impact_spotanim", targetHeight: 96 },
    "elder maul": { player: "spotanim.spotanim_elder_maul_special", target: "spotanim.spotanim_elder_maul_special_impact" },
    "eye of ayak": { player: "spotanim.vfx_ayak_player_special_spotanim", target: "spotanim.vfx_ayak_impact_special_spotanim", targetHeight: 124 },
    "heavy ballista": BALLISTA,
    "light ballista": BALLISTA,
    "keris partisan of the sun": { player: "spotanim.keris_partisan_special01" },
    "magic shortbow": SNAPSHOT,
    "magic shortbow (i)": SNAPSHOT,
    "noxious halberd": { player: "spotanim.vfx_noxious_halberd_spec" },
    "osmumten's fang": { player: "spotanim.spotanim_weapon_sword_osmumten_special" },
    "rune thrownaxe": { player: "spotanim.sp_attack_chainhit_launch_spotanim", projectile: "spotanim.sp_attack_chainhit_travel_spotanim" },
    "scorching bow": { player: "spotanim.vfx_human_scorching_bow_special_attack_01" },
    "toxic blowpipe": { projectile: "spotanim.toxic_blowpipe_specialattack" },
    "ursine chainmace": { player: "spotanim.fx_ursine02_special" },
    voidwaker: { player: "spotanim.fx_voidwaker02_special", target: "spotanim.fx_voidwaker_impact" },
    "volatile nightmare staff": { player: "spotanim.nightmare_staff_volatile_cast_spotanim", target: "spotanim.nightmare_staff_volatile_hit_spotanim" },
    "webweaver bow": { player: "spotanim.fx_webweaver01_launch_spotanim", target: "spotanim.fx_webweaver01_impact_spotanim" },
    "zamorakian hasta": SHOVE,
    "zamorakian spear": SHOVE,
    "zaryte crossbow": { projectile: "spotanim.zcb_specialattack" },
};

for (const poisoned of ["(p)", "(p+)", "(p++)"]) {
    SPEC_SPOTS[`abyssal dagger ${poisoned}`] = SPEC_SPOTS["abyssal dagger"];
    SPEC_SPOTS[`bone dagger ${poisoned}`] = SPEC_SPOTS["bone dagger"];
    SPEC_SPOTS[`dragon dagger${poisoned}`] = SPEC_SPOTS["dragon dagger"];
}

/** Purge casts the demonbane spell the player's Magic level allows (82 dark, 62 superior, else inferior). */
export function purgeSpots(magic: number): SpecSpot {
    if (magic >= 82) return { player: "spotanim.dark_demonbane_cast_spotanim", target: "spotanim.dark_demonbane_hit_spotanim" };
    if (magic >= 62) return { player: "spotanim.superior_demonbane_cast_spotanim", target: "spotanim.superior_demonbane_hit_spotanim" };
    return { player: "spotanim.inferior_demonbane_cast_spotanim", target: "spotanim.inferior_demonbane_hit_spotanim" };
}

/** Every spotanim above, for the asset build. */
export const SPEC_SPOT_NAMES: readonly Gameval[] = [
    ...new Set(
        [...Object.values(SPEC_SPOTS), purgeSpots(99), purgeSpots(70), purgeSpots(1)].flatMap((spot) => [spot.player, spot.target, spot.projectile]).filter((name): name is Gameval => !!name),
    ),
];
