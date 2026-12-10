import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "vorkath",
    name: "Vorkath",
    kind: "boss",
    area: "Ungael",
    blurb: "Six attacks, then acid walk or a zombified spawn. Practise the woox walk and firebombs.",
    styles: ["melee", "ranged", "magic"],
    tier: 6,
    icon: "VORKATH",
    status: "ready",
    cover: { file: "Fighting Vorkath.png", focus: "50% 35%" },
    art: { query: "seed=7&poke=1", wait: 10 },
    loop: [
        { label: "6 attacks", kind: "ranged" },
        { label: "Acid walk", kind: "special" },
        { label: "6 attacks", kind: "magic" },
        { label: "Zombified spawn", kind: "special" },
    ],
};
