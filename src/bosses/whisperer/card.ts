import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "whisperer",
    name: "The Whisperer",
    kind: "boss",
    area: "Lassar Undercity",
    blurb: "Flick her volleys, dodge the tentacles and read her specials in the Shadow Realm.",
    styles: ["melee", "ranged", "magic"],
    tier: 6,
    icon: "THE_WHISPERER",
    status: "ready",
    art: { query: "awake=1&seed=1", wait: 12, yaw: Math.PI, pitch: -0.45, distance: 16 },
    loop: [
        { label: "Volley + tentacles", kind: "magic" },
        { label: "Corrupted Seeds", kind: "special" },
        { label: "Screech", kind: "special" },
        { label: "Soul Siphon", kind: "special" },
        { label: "Bind and chase", kind: "melee" },
        { label: "Enrage in the Shadow Realm", kind: "phase" },
    ],
};
