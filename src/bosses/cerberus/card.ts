import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "cerberus",
    name: "Cerberus",
    kind: "boss",
    area: "Cerberus' Lair, Taverley Dungeon",
    blurb: "Count her attacks: the triple attack, three summoned souls to flick and lava pools to step off.",
    styles: ["melee", "ranged", "magic"],
    tier: 5,
    icon: "CERBERUS",
    status: "ready",
    cover: { file: "Fighting Cerberus.png" },
    art: { query: "seed=1", wait: 20 },
    loop: [
        { label: "Triple attack", kind: "special" },
        { label: "Auto attacks", kind: "magic" },
        { label: "Souls every 7th (<400)", kind: "phase" },
        { label: "Lava every 5th (<200)", kind: "special" },
    ],
};
