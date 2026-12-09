import type { BossCard } from "./card";
import { UPCOMING } from "./upcoming";
import { randomSeed } from "../core/rng";

const cards = import.meta.webpackContext("../bosses", { recursive: true, regExp: /^\.\/[^/]+\/card\.ts$/ });
const built = cards.keys().map((path) => cards<{ card: BossCard }>(path).card);
const planned = UPCOMING.filter((soon) => !built.some((card) => card.key === soon.key || card.icon === soon.icon));

/** Every sim on the site (src/bosses/<key>/card.ts, then the ones in the works): raids first, ready before building, then by order and name. */
export const CATALOG: BossCard[] = [...built, ...planned].sort(
    (a, b) =>
        (a.kind === b.kind ? 0 : a.kind === "raid" ? -1 : 1) ||
        (a.status === b.status ? 0 : a.status === "ready" ? -1 : 1) ||
        (a.order ?? 100) - (b.order ?? 100) ||
        a.name.localeCompare(b.name),
);

export const cardOf = (key: string | null): BossCard | undefined => CATALOG.find((card) => card.key === key);

/** The page that plays [card]; `{seed}` in the query becomes a fresh random seed. */
export function playUrl(card: BossCard, query = card.query, gear?: string): string {
    const filled = query?.replace("{seed}", String(randomSeed()));
    return `play.html?sim=${card.key}${filled ? `&${filled}` : ""}${gear ? `&gear=${gear}` : ""}`;
}
