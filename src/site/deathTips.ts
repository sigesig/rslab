import type { HitTip, TipOf } from "../core/deathReport";

const files = import.meta.webpackContext("../bosses", { recursive: true, regExp: /^\.\/[^/]+\/deaths\.ts$/ });

/**
 * What src/bosses/<key>/deaths.ts says about each source of damage (`deaths`, keyed by the name the stats show,
 * or "name/style" where one monster has several attacks).
 */
export function tipsOf(key: string): TipOf {
    const path = `./${key}/deaths.ts`;
    const tips = files.keys().includes(path) ? files<{ deaths: Record<string, HitTip> }>(path).deaths : {};
    return (source, style) => tips[`${source}/${style}`] ?? tips[source] ?? null;
}
