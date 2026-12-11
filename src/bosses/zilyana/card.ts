import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "zilyana",
    name: "Commander Zilyana",
    kind: "boss",
    area: "God Wars Dungeon",
    blurb: "Saradomin's general swings every 2 ticks from beside you: hit, step away, never stand still.",
    styles: ["melee", "magic", "ranged"],
    tier: 6,
    icon: "COMMANDER_ZILYANA",
    status: "ready",
    cover: { file: "Fighting Commander Zilyana.png" },
    art: { query: "seed=1", wait: 12 },
    loop: [
        { label: "Hit her", kind: "ranged" },
        { label: "Step away", kind: "phase" },
        { label: "Melee or magic if beside", kind: "magic" },
        { label: "Bodyguards chip", kind: "melee" },
    ],
};
