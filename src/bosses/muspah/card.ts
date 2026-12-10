import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "muspah",
    name: "Phantom Muspah",
    kind: "boss",
    area: "Ghorrock Dungeon",
    blurb: "Swap styles as it swaps forms, hide behind spikes from the shockwave, Smite the shield.",
    styles: ["ranged", "magic", "melee"],
    tier: 6,
    icon: "PHANTOM_MUSPAH",
    status: "ready",
    cover: { file: "Fighting Phantom Muspah.png", focus: "50% 35%" },
    loop: [
        { label: "Ranged form", kind: "ranged" },
        { label: "Spikes on swap", kind: "special" },
        { label: "Melee form", kind: "melee" },
        { label: "Clouds / homing spikes", kind: "special" },
        { label: "Shockwave + shield", kind: "phase" },
    ],
};
