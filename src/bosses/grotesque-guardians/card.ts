import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "grotesque-guardians",
    name: "Grotesque Guardians",
    kind: "boss",
    area: "Slayer Tower roof",
    blurb: "Two gargoyles in four phases: falling rocks, lightning, energy spheres and Dusk's prison.",
    styles: ["melee", "ranged"],
    tier: 4,
    icon: "GROTESQUE_GUARDIANS",
    status: "ready",
    cover: { file: "Fighting Grotesque Guardians.png" },
    art: { query: "seed=1&phase=lightning", wait: 16, yaw: Math.PI, pitch: -0.75, distance: 16 },
    loop: [
        { label: "Dawn, then 50%", kind: "ranged" },
        { label: "Dusk + falling rocks", kind: "melee" },
        { label: "Lightning, spheres", kind: "special" },
        { label: "Enraged Dusk: prison", kind: "phase" },
    ],
};
