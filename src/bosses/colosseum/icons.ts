import type { ModifierKey } from "./modifiers";

/** Modifier icon from the cache (IconColosseumModifiers01..03: bronze I, silver II, gold III). */
export const modifierIcon = (key: ModifierKey, level: number) =>
    `model-sprites/colosseum-${key}-${Math.min(3, Math.max(1, level))}.png`;
