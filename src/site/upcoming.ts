import type { BossCard } from "./card";

const soon = (key: string, name: string, area: string, icon: BossCard["icon"], more: Partial<BossCard> = {}): BossCard => ({
    key,
    name,
    kind: "boss",
    area,
    blurb: "Work in progress: the sim isn't built yet.",
    styles: [],
    loop: [],
    icon,
    tier: 6,
    status: "building",
    ...more,
});

/** Bosses being built that have no card yet; a real src/bosses card with the same key or icon replaces one. */
export const UPCOMING: BossCard[] = [
    soon("vorkath", "Vorkath", "Ungael", "VORKATH", {
        styles: ["ranged", "magic"],
        loop: [
            { label: "6 attacks", kind: "ranged" },
            { label: "Acid walk", kind: "special" },
            { label: "6 attacks", kind: "magic" },
            { label: "Zombified spawn", kind: "special" },
        ],
    }),
    soon("zulrah", "Zulrah", "Zul-Andra", "ZULRAH", {
        styles: ["ranged", "magic", "melee"],
        loop: [
            { label: "Green", kind: "ranged" },
            { label: "Red", kind: "melee" },
            { label: "Blue", kind: "magic" },
            { label: "Jad phase", kind: "special" },
        ],
    }),
    soon("vardorvis", "Vardorvis", "The Stranglewood", "VARDORVIS"),
    soon("muspah", "Phantom Muspah", "Ghorrock Dungeon", "PHANTOM_MUSPAH"),
    soon("hunllef", "Corrupted Hunllef", "The Gauntlet", "THE_CORRUPTED_GAUNTLET"),
    soon("hydra", "Alchemical Hydra", "Karuulm Slayer Dungeon", "ALCHEMICAL_HYDRA"),
    soon("tob", "Theatre of Blood", "Ver Sinhaza", "THEATRE_OF_BLOOD", {
        kind: "raid",
        styles: ["melee", "ranged", "magic"],
        loop: [
            { label: "Maiden" },
            { label: "Bloat" },
            { label: "Nylocas" },
            { label: "Sotetseg" },
            { label: "Xarpus" },
            { label: "Verzik P1-P3", kind: "phase" },
        ],
        cover: { file: "Fighting Verzik Vitur (phase 3).png", focus: "60% 40%" },
    }),
];
