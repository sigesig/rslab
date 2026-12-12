/**
 * XP drops as the game draws them: one drop per tick that earned xp, rising from under the xp counter and
 * fading out near the top. The look follows RuneLite's "Customizable XP drops" defaults, which Scim.GG
 * (github.com/scimgg/scimgg, MIT) also matched: ~2 s life, full alpha for the first 80% of it, drops that
 * spawn close together pushed down so they never overlap. Pure: the site draws [XpDropQueue.visible].
 */

export type XpSkill = "attack" | "strength" | "defence" | "range" | "magic" | "hitpoint";

export const XP_SKILLS: readonly XpSkill[] = ["attack", "strength", "defence", "range", "magic", "hitpoint"];

export const TICK_MS = 600;
/** How long a drop stays on screen, in game time (so pause and slow motion hold drops where they are). */
export const LIFETIME_MS = 2000;
export const FADE_START = 0.8;
/** Upward speed in pixels per second at UI scale 1. */
export const RISE_PX_PER_S = 44;
/** Gap kept between the tops of two drops that spawned close together. */
export const STACK_PX = 26;
/** Separate drops of one tick spawn this far apart, as the plugin's ungrouped mode does. */
export const UNGROUPED_DELAY_MS = 400;

export interface XpGain {
    skill: XpSkill;
    xp: number;
}

export interface XpDropLine {
    readonly id: number;
    readonly skills: readonly XpSkill[];
    /** Whole xp, as the game shows it. */
    readonly xp: number;
    /** Damage of the attacks behind it (the "predicted hit"), 0 for none. */
    readonly hit: number;
    readonly bornMs: number;
    /** Pushed down from the spawn point so it clears the drop above it. */
    readonly offsetPx: number;
}

export interface VisibleDrop {
    readonly line: XpDropLine;
    /** Pixels above the spawn point, at UI scale 1. */
    readonly rise: number;
    readonly alpha: number;
}

/**
 * Xp of one magic attack (wiki, Combat experience): the spell's base xp even on a splash, then 2 Magic xp a damage,
 * or 1.33 Magic and 1 Defence on defensive (longrange) casting, and 1.33 Hitpoints. [multiplier] is the monster's
 * bonus xp, on the damage part only.
 */
export function magicXp(damage: number, baseXp: number, defensive: boolean, multiplier = 1): XpGain[] {
    const dealt = Math.max(0, damage) * multiplier;
    const gains: XpGain[] = [];
    const magic = baseXp + dealt * (defensive ? 1.33 : 2);
    if (magic > 0) gains.push({ skill: "magic", xp: magic });
    if (defensive && dealt > 0) gains.push({ skill: "defence", xp: dealt });
    if (dealt > 0) gains.push({ skill: "hitpoint", xp: dealt * 1.33 });
    return gains;
}

export function dropAlpha(ageMs: number): number {
    const life = ageMs / LIFETIME_MS;
    if (life <= FADE_START) return 1;
    return Math.max(0, 1 - (life - FADE_START) / (1 - FADE_START));
}

/**
 * Whole xp each skill shows for one tick's [gains]. The game keeps xp to a tenth and shows the change in the
 * whole number, so 1.33 hitpoints xp a damage shows as 1, 1, 2, 1, 1, 2 ... [totals] carries the fractions
 * from tick to tick.
 */
export function wholeXp(totals: Map<XpSkill, number>, gains: readonly XpGain[]): XpGain[] {
    const bySkill = new Map<XpSkill, number>();
    for (const { skill, xp } of gains) bySkill.set(skill, (bySkill.get(skill) ?? 0) + xp);
    const shown: XpGain[] = [];
    for (const skill of XP_SKILLS) {
        const gained = bySkill.get(skill);
        if (gained === undefined || gained <= 0) continue;
        const before = totals.get(skill) ?? 0;
        const after = Math.round((before + gained) * 10) / 10;
        totals.set(skill, after);
        const whole = Math.floor(after) - Math.floor(before);
        if (whole > 0) shown.push({ skill, xp: whole });
    }
    return shown;
}

/** The drops on screen. Feed it each tick's xp, then ask what is visible at a game time. */
export class XpDropQueue {
    private lines: XpDropLine[] = [];
    private nextId = 1;
    private readonly totals = new Map<XpSkill, number>();

    reset() {
        this.lines = [];
        this.totals.clear();
    }

    /**
     * One tick's xp at game time [nowMs]: a single line with every skill's icon when [grouped] (the game's
     * default), else one line per skill, each spawning a moment after the last. [hit] goes on the first line.
     */
    add(nowMs: number, gains: readonly XpGain[], hit: number, grouped: boolean): XpDropLine[] {
        const shown = wholeXp(this.totals, gains);
        if (!shown.length) return [];
        const groups = grouped ? [shown] : shown.map((gain) => [gain]);
        const added = groups.map((group, i) => this.push(nowMs + i * UNGROUPED_DELAY_MS, group, i === 0 ? hit : 0));
        this.lines = this.lines.filter((line) => nowMs - line.bornMs < LIFETIME_MS);
        return added;
    }

    visible(nowMs: number): VisibleDrop[] {
        const drops: VisibleDrop[] = [];
        for (const line of this.lines) {
            const age = nowMs - line.bornMs;
            if (age < 0 || age >= LIFETIME_MS) continue;
            drops.push({ line, rise: (age / 1000) * RISE_PX_PER_S - line.offsetPx, alpha: dropAlpha(age) });
        }
        return drops;
    }

    private push(bornMs: number, gains: readonly XpGain[], hit: number): XpDropLine {
        const last = this.lines[this.lines.length - 1];
        let offsetPx = 0;
        if (last) {
            const age = bornMs - last.bornMs;
            if (age < LIFETIME_MS) offsetPx = Math.max(0, last.offsetPx - (age / 1000) * RISE_PX_PER_S + STACK_PX);
        }
        const line: XpDropLine = {
            id: this.nextId++,
            skills: gains.map((gain) => gain.skill),
            xp: gains.reduce((sum, gain) => sum + gain.xp, 0),
            hit,
            bornMs,
            offsetPx,
        };
        this.lines.push(line);
        return line;
    }
}
