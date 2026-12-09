/** Game speeds a practice run can slow to, as fractions of the normal 600 ms tick. */
export const SPEEDS = [1, 0.75, 0.5, 0.25] as const;
export type Speed = (typeof SPEEDS)[number];

export const SPEED_PARAM = "speed";
export const INVINCIBLE_PARAM = "invincible";
export const SEED_PARAM = "seed";

/** Address keys a shared link must not carry: they only make sense in the browser that wrote them. */
const LOCAL_ONLY = ["from"];

export function speedOf(params: URLSearchParams): Speed {
    const wanted = Number(params.get(SPEED_PARAM));
    return SPEEDS.find((speed) => speed === wanted) ?? 1;
}

export const invincibleOf = (params: URLSearchParams) => params.get(INVINCIBLE_PARAM) === "1";

export function seedOf(params: URLSearchParams): number | null {
    const raw = params.get(SEED_PARAM);
    if (raw === null || raw.trim() === "") return null;
    const seed = Number(raw);
    return Number.isInteger(seed) && seed >= 0 ? seed >>> 0 : null;
}

export const speedLabel = (speed: number) => `${speed}x`;

/** [href] with [key] set to [value], or without it when [value] is null. */
export function withParam(href: string, key: string, value: string | null): string {
    const url = new URL(href);
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
    return url.href;
}

/**
 * The link that replays this exact scenario elsewhere: the page's own address (sim, mode, start, gear and
 * every boss option) with the fight's current [seed], and without anything tied to this browser.
 */
export function shareLink(href: string, seed: number | null): string {
    const url = new URL(href);
    for (const key of LOCAL_ONLY) url.searchParams.delete(key);
    if (seed !== null) url.searchParams.set(SEED_PARAM, String(seed >>> 0));
    url.hash = "";
    return url.href;
}
