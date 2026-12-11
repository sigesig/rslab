/**
 * Special attack numbers from the OSRS wiki ("Special attacks" and each weapon's page, December 2026),
 * kept free of the engine so they can be tested. src/site/specials.ts turns them into attacks.
 */

/** Energy each weapon's special costs, by lower-case item name. */
export const SPEC_ENERGY: Record<string, number> = {
    "abyssal bludgeon": 50,
    "abyssal dagger": 25,
    "abyssal dagger (p)": 25,
    "abyssal dagger (p+)": 25,
    "abyssal dagger (p++)": 25,
    "abyssal tentacle": 50,
    "abyssal whip": 50,
    arclight: 50,
    "bandos godsword": 50,
    "bone dagger": 75,
    "bone dagger (p)": 75,
    "bone dagger (p+)": 75,
    "bone dagger (p++)": 75,
    "burning claws": 35,
    "dragon 2h sword": 60,
    "dragon claws": 50,
    "dragon crossbow": 60,
    "dragon dagger": 25,
    "dragon dagger(p)": 25,
    "dragon dagger(p+)": 25,
    "dragon dagger(p++)": 25,
    "dragon mace": 25,
    "dragon warhammer": 50,
    "eclipse atlatl": 50,
    "elder maul": 50,
    emberlight: 50,
    "eye of ayak": 50,
    "heavy ballista": 65,
    "keris partisan of the sun": 75,
    "light ballista": 65,
    "magic shortbow": 55,
    "magic shortbow (i)": 50,
    "noxious halberd": 50,
    "osmumten's fang": 25,
    "purging staff": 25,
    "rune thrownaxe": 10,
    "scorching bow": 25,
    "toxic blowpipe": 50,
    "ursine chainmace": 50,
    voidwaker: 50,
    "volatile nightmare staff": 55,
    "webweaver bow": 50,
    "zamorakian hasta": 25,
    "zamorakian spear": 25,
    "zaryte crossbow": 75,
};

/** Energy back every regeneration step, and the steps' length in ticks (wiki: 10% per 30 seconds). */
export const SPEC_REGEN_AMOUNT = 10;
export const SPEC_REGEN_TICKS = 50;
/** A worn lightbearer halves the wait (10% every 15 seconds). */
export const LIGHTBEARER_REGEN_TICKS = 25;

/** Ticks until the next regeneration step, from [left] ticks this tick, with or without a lightbearer. */
export function regenStep(left: number, lightbearer: boolean): { left: number; regen: boolean } {
    const period = lightbearer ? LIGHTBEARER_REGEN_TICKS : SPEC_REGEN_TICKS;
    const next = Math.min(left, period) - 1;
    return next <= 0 ? { left: period, regen: true } : { left: next, regen: false };
}

/** Smash (dragon warhammer, 30%) and Pulverize (elder maul, 35%): a share of the current level, rounded down. */
export const smashed = (current: number, share: number) => current - Math.floor(current * share);

/** Godsword specials raise the max hit by a hidden 1.1 (rounded down), then by their own multiplier. */
export const godswordMax = (max: number, extra: number) => Math.floor(Math.floor(max * 1.1) * extra);

/** Bandos godsword drain order. */
export const WARSTRIKE_ORDER = ["defence", "strength", "prayer", "attack", "magic", "range"] as const;
export type DrainStat = (typeof WARSTRIKE_ORDER)[number];

/**
 * Drains [amount] levels from [levels] in [order], moving on when a stat reaches its floor (0, or
 * [floors] for a stat that can only fall so far). Stats [levels] lacks are skipped.
 */
export function drainInOrder(
    levels: Partial<Record<DrainStat, number>>,
    amount: number,
    order: readonly DrainStat[] = WARSTRIKE_ORDER,
    floors: Partial<Record<DrainStat, number>> = {},
): Partial<Record<DrainStat, number>> {
    const out = { ...levels };
    let left = Math.max(0, Math.floor(amount));
    for (const stat of order) {
        const level = out[stat];
        if (left <= 0) break;
        if (level === undefined) continue;
        const floor = Math.min(level, floors[stat] ?? 0);
        const taken = Math.min(left, level - floor);
        out[stat] = level - taken;
        left -= taken;
    }
    return out;
}

/** Arclight and emberlight's Weaken: 5% of the level plus one, times [strength] (2 or 3 on demons). */
export const weakened = (level: number, strength: number) => Math.floor(level * 0.05 * strength) + 1;

/** Abyssal bludgeon's Penance: 0.5% more damage for every prayer point the wielder is missing. */
export const penanceMultiplier = (prayerLevel: number, prayerPoints: number) => 1 + 0.005 * Math.max(0, prayerLevel - prayerPoints);

/** A roll between [min] and [max] inclusive, from [roll] in [0, 1). */
const between = (min: number, max: number, roll: number) => min + Math.floor(roll * (Math.max(min, max) - min + 1));

/** Voidwaker's Disrupt: 50% to 150% of the melee max hit (wiki). */
export const disruptDamage = (max: number, roll: number) => between(Math.floor(max * 0.5), Math.floor(max * 1.5), roll);

/** Osmumten's fang's Eviscerate: the fang's usual 15% floor, but up to the true max hit. */
export const eviscerateDamage = (max: number, roll: number) => between(Math.floor(max * 0.15), max, roll);

/** Volatile nightmare staff's Immolate base spell max hit by visible Magic level (Mod Ash: 58 scaled by level / 99). */
export const immolateBase = (magic: number) => Math.min(Math.floor((58 * magic) / 99 + 1), 58);

/** Webweaver bow's Swarm: each of four hits deals up to 40% of the max hit, rounded up. */
export const swarmMax = (max: number) => Math.ceil(max * 0.4);

/** Magic shortbow Snapshot accuracy (Mod Ash: 10/7). */
export const SNAPSHOT_ACCURACY = 10 / 7;

/**
 * Burning claws' Burning barrage (wiki): which of three accuracy rolls landed first decides the total
 * and how it splits over three hitsplats. [firstHit] is 0-2, or -1 when all three missed; [roll] gives
 * numbers in [0, 1). Returns the three hits and the burn chance per hit.
 */
export function burningBarrage(max: number, firstHit: number, roll: () => number): { hits: number[]; burnChance: number } {
    if (firstHit === 0) {
        const total = between(Math.floor(max * 0.75), Math.floor(max * 1.75), roll());
        return { hits: [Math.floor(total * 0.25), Math.floor(total * 0.25), Math.floor(total * 0.5)], burnChance: 0.15 };
    }
    if (firstHit === 1) {
        const total = between(Math.floor(max * 0.5), Math.floor(max * 1.5), roll());
        const half = Math.floor(total * 0.5);
        const moved = half >= 1 ? 1 : 0;
        return { hits: [half - moved, half - moved, 2 * moved], burnChance: 0.3 };
    }
    if (firstHit === 2) {
        const total = between(Math.floor(max * 0.25), Math.floor(max * 1.25), roll());
        const moved = total >= 2 ? 1 : 0;
        return { hits: [moved, moved, total - 2 * moved], burnChance: 0.45 };
    }
    const r = roll();
    return { hits: [r < 0.2 ? 0 : r < 0.6 ? 1 : 2, 0, 0], burnChance: 0 };
}

/** A burn (wiki): 10 damage over 40 ticks, one point every four ticks; at most five at once. */
export const BURN_HITS = 10;
export const BURN_EVERY = 4;
export const MAX_BURNS = 5;

/** Ursine chainmace's Bear Down bleed: 20 damage over 6 seconds, as five hits of 4 every two ticks. */
export const BLEED_HITS = 5;
export const BLEED_DAMAGE = 4;
export const BLEED_EVERY = 2;

/** Enchanted ruby bolts' Blood Forfeit: 20% of the target's hitpoints, at most 100; the Zaryte crossbow makes it 22% and 110. */
export function bloodForfeit(hitpoints: number, zaryte: boolean): number {
    return Math.min(zaryte ? 110 : 100, Math.floor(hitpoints * (zaryte ? 0.22 : 0.2)));
}

/** Enchanted diamond bolts' Armour Piercing max hit multiplier: 115%, or 126% from a Zaryte crossbow. */
export const armourPiercing = (zaryte: boolean) => (zaryte ? 1.26 : 1.15);

/**
 * How far some bosses' Defence can be drained below their base (wiki), by name: Tombs of Amascut bosses
 * stop at a floor, so specials there lose value after the first few.
 */
export const DEFENCE_DRAIN_CAPS: Record<string, number> = {
    "Ba-Ba": 20,
    Kephri: 20,
    Zebak: 20,
    Obelisk: 40,
    "Elidinis' Warden": 30,
    "Tumeken's Warden": 30,
    "Doom of Mokhaiotl": 30,
    "Doom of Mokhaiotl (Shielded)": 30,
    "Doom of Mokhaiotl (Burrowed)": 30,
};

/**
 * Tekton (wiki): the first dragon warhammer or elder maul special always lands; a later one that misses
 * still drains 5%, and a Bandos godsword special drains at least 10 levels.
 */
export const TEKTON_MISS_SHARE = 0.05;
export const TEKTON_WARSTRIKE_MIN = 10;
