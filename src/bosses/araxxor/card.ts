import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "araxxor",
    name: "Araxxor",
    kind: "boss",
    area: "Morytania Spider Cave",
    blurb: "Eggs that hatch on a clock, acid that builds up underfoot, and the enraged cleave.",
    styles: ["melee", "ranged", "magic"],
    tier: 6,
    icon: "ARAXXOR",
    status: "ready",
    cover: { file: "Fighting Araxxor.png" },
    art: { query: "seed=1&special=ball", wait: 20, yaw: Math.PI / 2, pitch: -0.55, distance: 14 },
    loop: [
        { label: "6 attacks", kind: "melee" },
        { label: "Acid special", kind: "special" },
        { label: "Egg hatches", kind: "phase" },
        { label: "Enrage at 25%: cleave", kind: "special" },
    ],
};
