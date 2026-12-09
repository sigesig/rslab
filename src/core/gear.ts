import { fangHitChance as wikiFangHitChance, hitChance } from "./dps.js";

/**
 * [inventory] with each of [tools] added unless [held] says the player already has it: into the first free
 * slot, else over the last slots not already given a tool. Nothing else moves.
 */
export function addTools(inventory: readonly (number | null)[], tools: readonly number[], held: (tool: number) => boolean): (number | null)[] {
    const out = [...inventory];
    let last = out.length;
    for (const tool of tools) {
        if (held(tool)) continue;
        const free = out.indexOf(null);
        if (free >= 0) out[free] = tool;
        else if (last > 0) out[--last] = tool;
    }
    return out;
}

/** What an anglerfish heals at Hitpoints [level], also past full (wiki). */
export function anglerfishHeal(level: number): number {
    const bonus = level >= 93 ? 13 : level >= 75 ? 8 : level >= 50 ? 6 : level >= 25 ? 4 : 2;
    return Math.floor(level / 10) + bonus;
}

/**
 * Osmumten's fang's stab hit chance (wiki): in the Tombs of Amascut a missed roll is rolled again; anywhere
 * else the attack is rolled twice against one defence roll and the higher attack roll kept.
 */
export function fangHitChance(attackRoll: number, defenceRoll: number, toa: boolean): number {
    if (!toa) return wikiFangHitChance(attackRoll, defenceRoll);
    const chance = hitChance(attackRoll, defenceRoll);
    return 1 - (1 - chance) * (1 - chance);
}

/** A landed fang stab: between 15% of [max] and [max] less 15%, from [roll] in [0, 1) (wiki). */
export function fangDamage(max: number, roll: number): number {
    const low = Math.floor(max * 0.15);
    return low + Math.floor(roll * (max - 2 * low + 1));
}
