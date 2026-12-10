import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "fightcaves",
    name: "TzHaar Fight Cave",
    kind: "boss",
    area: "Mor Ul Rek",
    blurb: "Sixty-two waves in one of 15 rotations, then TzTok-Jad: pray off his wind-up, tag his healers.",
    styles: ["melee", "ranged", "magic"],
    tier: 6,
    icon: "TZTOK_JAD",
    status: "ready",
    cover: { file: "Fighting TzTok-Jad.png", focus: "50% 30%" },
    art: { query: "wave=63&rotation=5", wait: 20 },
    loop: [
        { label: "Waves 1-30", kind: "melee" },
        { label: "Ket-Zek from 31", kind: "magic" },
        { label: "Jad: watch the wind-up", kind: "special" },
        { label: "Healers below 150", kind: "phase" },
    ],
    rooms: [
        { name: "Wave 1", query: "wave=1" },
        { name: "Wave 31 (first Ket-Zek)", query: "wave=31" },
        { name: "Wave 62", query: "wave=62" },
        { name: "Jad only", query: "wave=63" },
    ],
};
