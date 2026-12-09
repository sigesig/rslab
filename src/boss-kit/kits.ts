/**
 * The default male body (identity kits, cache config 3): hair, jaw, torso, arms, hands, legs, feet.
 * A boss's assets.ts lists these under `kits` to draw a player who isn't wearing a full set.
 */
export const BASE_KIT = { hair: 0, jaw: 10, torso: 18, arms: 26, hands: 33, legs: 36, feet: 42 } as const;
export type Part = keyof typeof BASE_KIT;

/** The kits as an assets.ts `kits` block. Plain data: the asset build imports it. */
export const BASE_KIT_ASSETS = Object.fromEntries(Object.entries(BASE_KIT).map(([part, id]) => [`kit_${part}`, { id }]));
