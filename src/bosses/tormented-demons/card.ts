import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "tormented-demons",
    name: "Tormented Demons",
    kind: "boss",
    area: "Ancient Guthixian Temple",
    blurb: "Prayer-switching drill: one to three demons, punish the dropped shield, step off fire bombs.",
    styles: ["melee", "ranged", "magic"],
    icon: "TORMENTED_DEMON",
    status: "ready",
    cover: { file: "While Guthix Sleeps - fighting tormented demons.png" },
    query: "demons=1",
    art: { query: "demons=3&seed=1", wait: 20, yaw: Math.PI * 1.5, pitch: -0.55, distance: 13 },
    loop: [
        { label: "10 attacks, one style", kind: "melee" },
        { label: "Flames out: every hit lands", kind: "phase" },
        { label: "Bind + 2 fire bombs", kind: "special" },
        { label: "New style", kind: "magic" },
    ],
};
