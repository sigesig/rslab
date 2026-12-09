import type { BossCard } from "./card";

const cards = import.meta.webpackContext("../bosses", { recursive: true, regExp: /^\.\/[^/]+\/card\.ts$/ });

/** Every sim on the site, read from src/bosses/<key>/card.ts: raids first, then bosses, each by order then name. */
export const CATALOG: BossCard[] = cards
    .keys()
    .map((path) => cards<{ card: BossCard }>(path).card)
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "raid" ? -1 : 1) || (a.order ?? 100) - (b.order ?? 100) || a.name.localeCompare(b.name));

export const cardOf = (key: string | null): BossCard | undefined => CATALOG.find((card) => card.key === key);

export const playUrl = (card: BossCard, query = card.query) => `play.html?sim=${card.key}${query ? `&${query}` : ""}`;
