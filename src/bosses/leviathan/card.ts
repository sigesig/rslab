import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "leviathan",
    name: "The Leviathan",
    kind: "boss",
    area: "The Scar",
    blurb: "Flick prayers through ever-faster orb volleys, stun it with a shadow spell and hit its back.",
    styles: ["melee", "ranged", "magic"],
    tier: 6,
    icon: "THE_LEVIATHAN",
    status: "ready",
    loop: [
        { label: "Orb volley", kind: "magic" },
        { label: "Falling rocks", kind: "special" },
        { label: "Shadow stun", kind: "phase" },
        { label: "Lightning / Smoke", kind: "special" },
        { label: "Enrage at 20%", kind: "phase" },
    ],
};
