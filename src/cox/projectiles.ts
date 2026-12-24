import type { ProjectileHeights } from "../core/fx.js";

/*
 * How each Chambers of Xeric projectile flies, in the client's terms: start and end heights in cache units
 * (128 a tile) above the floor, the client cycles (20 ms) before it shows, launch angle (1/256 turn) and start
 * distance (cache units). Spotanim ids are Jagex's own names (RuneLite gamevals); shapes follow the server
 * projectile types (projanim.arrow/thrown/magic_spell) and a 2020 reference server's CoX, whose heights are
 * quarter units (90 there is 360 here). Flight time stays with each room's tick timing.
 */

/*
 * The Great Olm's own values, from recorded raids (Scim.GG's Great Olm facts, MIT): every shot leaves the mouth tile
 * beside the wall, a little higher when the head is turned.
 */
const OLM_SHOT = { delay: 32, angle: 5, progress: 0 };
const OLM_MOUTH_HEIGHT = { front: 340, left: 355, right: 360 } as const;
/** A shot from Olm's mouth at a player's chest, or landing on a floor tile. */
export const olmShot = (facing: keyof typeof OLM_MOUTH_HEIGHT, at: "player" | "floor"): ProjectileHeights => ({
    ...OLM_SHOT,
    start: OLM_MOUTH_HEIGHT[facing],
    end: at === "player" ? 160 : 0,
});
/** Fire running back along a row towards Olm from its far end: the launch angle for each tile further along. */
export const OLM_FLAME_SPREAD_ANGLES = [50, 44, 38, 33, 27, 22, 16, 11, 5] as const;
export const olmFlameSpread = (tiles: number): ProjectileHeights => ({ start: 0, end: 0, delay: 0, angle: OLM_FLAME_SPREAD_ANGLES[tiles - 1] ?? 5, progress: 0 });
/** A crystal dropping out of the ceiling onto its tile, thrown from the next tile over. */
export const OLM_FALLING_CRYSTAL: ProjectileHeights = { start: 1000, end: 0, delay: 0, angle: 10, progress: 64 };

/** Tekton's lava sparks: lobbed steeply out of the lava onto the floor. */
export const TEKTON_SPARK: ProjectileHeights = { start: 0, end: 0, delay: 0, angle: 45, progress: 0 };

/** Vasa's crystal boulders and the blast after a teleport, from the crystal head. */
export const VASA_LOB: ProjectileHeights = { start: 360, end: 0, delay: 25, angle: 16, progress: 0 };

/** Vanguard ranged rocks: low and short. */
export const VANGUARD_RANGED: ProjectileHeights = { start: 20, end: 0, delay: 20, angle: 16, progress: 64 };
/** Vanguard magic: lobbed almost straight up. */
export const VANGUARD_MAGIC: ProjectileHeights = { start: 20, end: 0, delay: 20, angle: 60, progress: 64 };

/** Ice demon snowballs and ice bursts. */
export const ICE_DEMON: ProjectileHeights = { start: 240, end: 0, delay: 50, angle: 16, progress: 127 };

/** Skeletal mystics' fire blast and vulnerability. */
export const MYSTIC_SPELL: ProjectileHeights = { start: 280, end: 124, delay: 34, angle: 16, progress: 127 };

/** Muttadiles' spit and fireball, from the snout. */
export const MUTTADILE: ProjectileHeights = { start: 80, end: 124, delay: 20, angle: 15, progress: 10 };

/** Lizardman shamans' spit at a player and the acid blob they lob onto a tile. */
export const SHAMAN_SPIT: ProjectileHeights = { start: 480, end: 120, delay: 50, angle: 5, progress: 10 };
export const SHAMAN_ACID: ProjectileHeights = { start: 420, end: 0, delay: 61, angle: 30, progress: 128 };

/** Deathly rangers' arrows (projanim.arrow) and deathly mages' spells (projanim.magic_spell). */
export const DEATHLY_ARROW: ProjectileHeights = { start: 163, end: 146, delay: 41, angle: 15, progress: 11 };
export const DEATHLY_SPELL: ProjectileHeights = { start: 172, end: 124, delay: 51, angle: 16, progress: 64 };

/** Vespula's poison spit while she flies. */
export const VESPULA_FLYING: ProjectileHeights = { start: 280, end: 172, delay: 30, angle: 30, progress: 0 };
