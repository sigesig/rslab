import { DrillBests, DrillScore, beats } from "../../core/drills";

/** One of a boss's drills (src/bosses/<key>/drills.ts exports `drills: DrillCard[]`, plain data like card.ts). */
export interface DrillCard {
    /** Its &drill= value, and the key its run has in the sim's `drills`. */
    key: string;
    name: string;
    /** What to do, one line. */
    goal: string;
    /** What makes a round clean, one line. */
    clean: string;
    rounds: number;
    /** What one round is called: "attack", "volley". */
    round: string;
    /** What the extra count is called, for drills that keep one: "hits on Vorkath". */
    points?: string;
    /** Shown until the first round when the fight waits for the player. */
    start?: string;
    /** Address parameters the drill needs whatever the page says; null takes one away. */
    query?: Record<string, string | null>;
    /** The damage sources (as the post-fight stats name them) this drill practises, optionally only some attack styles. */
    sources: (string | { source: string; styles: string[] })[];
}

export const DRILL_PARAM = "drill";
const BESTS_KEY = "rs-lab-drills";

const files = import.meta.webpackContext("../../bosses", { recursive: true, regExp: /^\.\/[^/]+\/drills\.ts$/ });

export function drillsOf(boss: string): DrillCard[] {
    const path = `./${boss}/drills.ts`;
    return files.keys().includes(path) ? files<{ drills: DrillCard[] }>(path).drills : [];
}

/** The drill the address asks for, if [boss] has it. */
export const chosenDrill = (boss: string, params: URLSearchParams) => drillsOf(boss).find((drill) => drill.key === params.get(DRILL_PARAM)) ?? null;

/** [params] with what [drill] needs filled in, for building its fight. */
export function drillParams(drill: DrillCard, params: URLSearchParams): URLSearchParams {
    const out = new URLSearchParams(params);
    for (const [key, value] of Object.entries(drill.query ?? {})) {
        if (value === null) out.delete(key);
        else out.set(key, value);
    }
    return out;
}

/** Address keys that say where a full fight starts or replay one: a drill has its own start. */
const FIGHT_ONLY = ["phase", "wave", "from", "prep", "poke", "seed"];

/**
 * The page that runs [boss]'s [drill], or its full fight without one. From the boss's own page the gear, mode and
 * speed stay as they are.
 */
export function drillUrl(boss: string, drill: string | null): string {
    const here = new URLSearchParams(window.location.search);
    const params = here.get("sim") === boss ? here : new URLSearchParams({ sim: boss });
    for (const key of FIGHT_ONLY) params.delete(key);
    if (drill) params.set(DRILL_PARAM, drill);
    else params.delete(DRILL_PARAM);
    return `play.html?${params}`;
}

export interface DrillLink {
    key: string;
    name: string;
    go(): void;
}

/**
 * The drill that practises what hit the player: [source] and [style] as the attempt's hits have them
 * (src/core/attempts.ts HitTaken). Null when there is none.
 */
export function drillFor(boss: string, source: string, style?: string): DrillLink | null {
    const drill = drillsOf(boss).find((card) =>
        card.sources.some((s) => (typeof s === "string" ? s === source : s.source === source && (style === undefined || s.styles.includes(style)))),
    );
    if (!drill) return null;
    return { key: drill.key, name: drill.name, go: () => window.location.assign(drillUrl(boss, drill.key)) };
}

function readBests(): DrillBests {
    try {
        return (JSON.parse(localStorage.getItem(BESTS_KEY) ?? "null") as DrillBests | null) ?? {};
    } catch {
        return {};
    }
}

export const bestOf = (boss: string, drill: string): DrillScore | undefined => readBests()[`${boss}/${drill}`];

/** Keeps [score] if it beats the saved best; returns whether it did. */
export function saveScore(boss: string, drill: string, score: DrillScore): boolean {
    const bests = readBests();
    const id = `${boss}/${drill}`;
    if (!beats(score, bests[id])) return false;
    try {
        localStorage.setItem(BESTS_KEY, JSON.stringify({ ...bests, [id]: score }));
    } catch {
        // storage full or blocked: the best just isn't kept
    }
    return true;
}
