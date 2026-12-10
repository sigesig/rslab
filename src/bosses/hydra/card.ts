import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "hydra",
    name: "Alchemical Hydra",
    kind: "boss",
    area: "Karuulm Slayer Dungeon",
    blurb: "Lure it onto the right vent each phase; dodge poison, lightning and the fire walls.",
    styles: ["ranged", "magic"],
    tier: 6,
    icon: "ALCHEMICAL_HYDRA",
    status: "ready",
    cover: { file: "Fighting Alchemical Hydra - lightning phase.png" },
    art: { query: "seed=1", wait: 25, yaw: -Math.PI * 3 / 4, pitch: -0.55, distance: 13 },
    loop: [
        { label: "Lure to red vent", kind: "phase" },
        { label: "Poison", kind: "special" },
        { label: "Green vent", kind: "phase" },
        { label: "Lightning", kind: "special" },
        { label: "Blue vent", kind: "phase" },
        { label: "Fire walls", kind: "special" },
        { label: "Enraged: alternates", kind: "magic" },
    ],
};
