import type { ProjectileHeights } from "../core/fx.js";

/*
 * How each Chambers of Xeric projectile flies, in the client's terms: start and end heights in cache units
 * (128 a tile) above the floor, the client cycles (20 ms) before it shows, launch angle (1/256 turn) and start
 * distance (cache units). Spotanim ids are Jagex's own names (RuneLite gamevals); shapes follow the server
 * projectile types (projanim.arrow/thrown/magic_spell) and a 2020 reference server's CoX, whose heights are
 * quarter units (90 there is 360 here). Flight time stays with each room's tick timing.
 */

/** Olm's magic and ranged autos, spheres and Burn with me, from the mouth 1.5 tiles out of the head. */
export const OLM_MOUTH: ProjectileHeights = { start: 360, end: 172, delay: 35, angle: 16, progress: 192 };
export const OLM_SPHERE: ProjectileHeights = { ...OLM_MOUTH, delay: 30 };
/** Acid smothering a player (drips after). */
export const OLM_ACID_DRIP: ProjectileHeights = { start: 360, end: 172, delay: 30, angle: 16, progress: 0 };
/** Spit that lands on a floor tile: acid pools, crystal bombs, siphon shields. */
export const OLM_TO_FLOOR: ProjectileHeights = { start: 360, end: 0, delay: 30, angle: 16, progress: 0 };
/** The two flames that fly to the near end of each fire wall row, landing a tick before the wall burns. */
export const OLM_FLAME_WALL: ProjectileHeights = { start: 360, end: 0, delay: 15, angle: 16, progress: 127 };
/** Fire running along a row from its near end, starting as the first flame lands there. */
export const OLM_FLAME_SPREAD: ProjectileHeights = { start: 0, end: 0, delay: 0, angle: 16, progress: 0 };
/** A crystal dropping out of the ceiling onto its tile, thrown from the next tile over. */
export const OLM_FALLING_CRYSTAL: ProjectileHeights = { start: 600, end: 0, delay: 0, angle: 0, progress: 0 };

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
