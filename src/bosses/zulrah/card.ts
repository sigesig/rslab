import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "zulrah",
    name: "Zulrah",
    kind: "boss",
    area: "Zul-Andra",
    blurb: "Four rotations of green, red and blue forms, venom clouds, snakelings and a Jad phase.",
    styles: ["ranged", "magic", "melee"],
    tier: 6,
    icon: "ZULRAH",
    status: "ready",
    cover: { file: "Fighting Zulrah.png", focus: "50% 30%" },
    order: 2,
    loop: [
        { label: "Green: ranged", kind: "ranged" },
        { label: "Red: tail whips", kind: "melee" },
        { label: "Blue: magic", kind: "magic" },
        { label: "Clouds + snakelings", kind: "special" },
        { label: "Jad phase", kind: "phase" },
    ],
    art: { query: "rotation=1", wait: 18, yaw: 0, pitch: -0.75, distance: 11 },
};
