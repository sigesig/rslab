import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "tormented-demons",
    name: "Tormented Demons",
    kind: "boss",
    area: "Ancient Guthixian Temple",
    blurb: "Prayer-switching drill: one to three demons, punish the dropped shield, step off fire bombs.",
    styles: ["melee", "ranged", "magic"],
    tier: 5,
    icon: "TORMENTED_DEMON",
    status: "ready",
    query: "demons=1&seed={seed}",
    loop: [
        { label: "10 attacks, one style", kind: "melee" },
        { label: "Flames out: every hit lands", kind: "phase" },
        { label: "Bind + 2 fire bombs", kind: "special" },
        { label: "New style", kind: "magic" },
    ],
};
