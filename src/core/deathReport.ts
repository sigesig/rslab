import type { Protection } from "./actors.js";
import type { AttemptLog, HitTaken } from "./attempts.js";

/** What to say about one source of damage (src/bosses/<key>/deaths.ts), keyed by its name in the stats, or "name/style" (melee, range or magic). */
export interface HitTip {
    /** The one thing to do about it, a few words: "Step off the shadow". */
    readonly act: string;
    /** One short line of why or how. */
    readonly note?: string;
    /** The protection prayer that stops it; null when none does. Without it the hit's own style decides. */
    readonly pray?: Protection | null;
    /** Nothing the player did wrong: damage that comes with the fight. */
    readonly chip?: boolean;
    /** Ticks before the hit that practising it should start from. */
    readonly lead?: number;
}

export type TipOf = (source: string, style: string) => HitTip | null;

/** "prayer": the prayer that stops it wasn't up. "dodge": moving or acting avoids it. null: neither. */
export type Mistake = "prayer" | "dodge" | null;

export interface ReportHit extends HitTaken {
    readonly mistake: Mistake;
    /** The prayer that stops or softens it, or null. */
    readonly protection: Protection | null;
    /** It hit through the right prayer. */
    readonly through: boolean;
    readonly act: string;
    readonly note?: string;
    readonly lead: number;
}

export interface DeathReport {
    readonly killer: ReportHit;
    /** The last hits, oldest first, the killing one last. */
    readonly hits: readonly ReportHit[];
    /** The hit worth practising: the last one of the avoidable source that did the most damage, the killing one on a tie. */
    readonly lesson: ReportHit | null;
}

/** Hits further back than this didn't lead to the death: there was time to eat. */
export const REPORT_WINDOW = 20;
export const HITS_SHOWN = 5;
const LEAD = 8;

/** The engine's attack styles, as deaths.ts files name them. */
const STYLES: Record<string, string> = { slash: "melee", stab: "melee", crush: "melee", ranged: "range" };
const NEED_STYLE: Record<Protection, string> = { melee: "melee", missiles: "range", magic: "magic" };
const STYLE_PROTECTION: Record<string, Protection> = { melee: "melee", range: "missiles", magic: "magic" };

export const PRAYER_NAMES: Record<Protection, string> = {
    melee: "Protect from Melee",
    missiles: "Protect from Missiles",
    magic: "Protect from Magic",
};

/** Poison and the like: the same in every fight. */
const COMMON: Record<string, HitTip> = {
    Venom: { act: "Drink an anti-venom", note: "Venom hits harder each time until you cure it.", pray: null, chip: true },
    Poison: { act: "Drink an antipoison", pray: null, chip: true },
    Recoil: { act: "Eat before you attack", note: "Your own hits hurt you.", pray: null, chip: true },
};

/** [hit] with what could have been done about it. */
export function explain(hit: HitTaken, tipOf: TipOf): ReportHit {
    const style = hit.need ? NEED_STYLE[hit.need] : (STYLES[hit.style] ?? hit.style);
    const tip = tipOf(hit.source, style) ?? COMMON[hit.source] ?? null;
    const protection = tip?.pray !== undefined ? tip.pray : tip?.chip ? null : (hit.need ?? STYLE_PROTECTION[style] ?? null);
    const through = protection !== null && hit.up === protection;
    const missed = protection !== null && hit.up !== undefined && !through;
    const mistake: Mistake = tip?.chip ? null : missed ? "prayer" : tip && protection === null ? "dodge" : null;
    if (through) return { ...hit, mistake, protection, through, act: "Eat a little earlier", note: "Your prayer was right, but this can hit through it.", lead: tip?.lead ?? LEAD };
    const act = tip?.act ?? (missed ? PRAYER_NAMES[protection] : "Eat before it lands");
    return { ...hit, mistake, protection, through, act, note: tip?.note, lead: tip?.lead ?? LEAD };
}

/** It took hitpoints: not a splash, nor the second half of a double hit on someone already dead. */
export const hurt = (hit: HitTaken) => hit.damage > 0 && hit.hp !== 0;

/** What ended [log], or null when it wasn't a death to a hit. */
export function deathReport(log: AttemptLog, tipOf: TipOf): DeathReport | null {
    if (log.outcome !== "death") return null;
    const landed = log.taken.filter((hit) => hurt(hit) && hit.tick > log.endTick - REPORT_WINDOW);
    if (landed.length === 0) return null;
    const hits = landed.map((hit) => explain(hit, tipOf));
    const killer = hits[hits.length - 1];
    return { killer, hits: hits.slice(-HITS_SHOWN), lesson: costliest(hits) };
}

/** The last hit of the avoidable source that did the most damage. */
function costliest(hits: readonly ReportHit[]): ReportHit | null {
    const totals = new Map<string, { damage: number; last: ReportHit }>();
    for (const hit of hits) {
        if (hit.mistake) totals.set(hit.source, { damage: (totals.get(hit.source)?.damage ?? 0) + hit.damage, last: hit });
    }
    return [...totals.values()].sort((a, b) => b.damage - a.damage || b.last.tick - a.last.tick)[0]?.last ?? null;
}

/** Avoidable hits of a whole attempt by source, most first (what the progress page counts). */
export function mistakes(log: AttemptLog, tipOf: TipOf): { source: string; mistake: Exclude<Mistake, null>; hits: number; damage: number }[] {
    const totals = new Map<string, { source: string; mistake: Exclude<Mistake, null>; hits: number; damage: number }>();
    for (const taken of log.taken) {
        if (taken.damage <= 0) continue;
        const { source, mistake, damage } = explain(taken, tipOf);
        if (!mistake) continue;
        const total = totals.get(source) ?? { source, mistake, hits: 0, damage: 0 };
        totals.set(source, { ...total, hits: total.hits + 1, damage: total.damage + damage });
    }
    return [...totals.values()].sort((a, b) => b.hits - a.hits || b.damage - a.damage);
}
