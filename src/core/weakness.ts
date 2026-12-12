import { WEAKNESSES } from "../generated/weaknesses.js";

export type Element = "air" | "water" | "earth" | "fire";

/** Elemental weakness (wiki): spells of [element] gain [severity]% accuracy and severity% of the spell's base max hit. */
export interface Weakness {
    element: Element;
    severity: number;
}

/** A Surge spell the sim's staves and wands can autocast. */
export interface Surge {
    name: string;
    element: Element;
    /** Base Magic xp of a cast (wiki). */
    xp: number;
}

export const SURGES: readonly Surge[] = [
    { name: "Wind Surge", element: "air", xp: 44.5 },
    { name: "Water Surge", element: "water", xp: 46.5 },
    { name: "Earth Surge", element: "earth", xp: 48.2 },
    { name: "Fire Surge", element: "fire", xp: 50.5 },
];

export const FIRE_SURGE = SURGES[3];

/**
 * Every Surge's base max hit at Magic [level] (wiki, Surge spells: since the 2023 standard spellbook
 * rework a spell hits as hard as the strongest of its tier the caster can cast): 21, 22 from 85, 23 from
 * 90, 24 from 95.
 */
export function surgeMaxHit(level: number): number {
    return level >= 95 ? 24 : level >= 90 ? 23 : level >= 85 ? 22 : 21;
}

/**
 * The Surge a player autocasts against a target with [weakness]: the one of its element, since every
 * Surge has the same base max hit; Fire Surge when it has none.
 */
export function autocastSurge(weakness: Weakness | undefined): Surge {
    return SURGES.find((surge) => surge.element === weakness?.element) ?? FIRE_SURGE;
}

/** The wiki's weakness for a monster called [name] in game, if it has one. */
export function weaknessOf(name: string): Weakness | undefined {
    const found = WEAKNESSES[name.toLowerCase()];
    return found ? { element: found[0], severity: found[1] } : undefined;
}

const bonusFor = (weakness: Weakness | undefined, element: Element) => (weakness?.element === element ? weakness.severity : 0);

/**
 * [attackRoll] (every other bonus applied) plus the weakness share of [baseRoll], the roll before any
 * multiplier (wiki DPS calculator, PlayerVsNPCCalc).
 */
export function elementalAttackRoll(attackRoll: number, baseRoll: number, weakness: Weakness | undefined, element: Element): number {
    return attackRoll + Math.floor((baseRoll * bonusFor(weakness, element)) / 100);
}

/** [maxHit] (every other bonus applied) plus the weakness share of the spell's [baseMaxHit]. */
export function elementalMaxHit(maxHit: number, baseMaxHit: number, weakness: Weakness | undefined, element: Element): number {
    return maxHit + Math.floor((baseMaxHit * bonusFor(weakness, element)) / 100);
}
