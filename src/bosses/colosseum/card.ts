import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "colosseum",
    name: "Fortis Colosseum",
    kind: "boss",
    area: "Varlamore",
    blurb: "Twelve waves, a modifier pick before each, then Sol Heredit. Solve the spawns, stack the pillar, keep Doom low.",
    styles: ["melee", "ranged", "magic"],
    tier: 6,
    icon: "SOL_HEREDIT",
    status: "ready",
    cover: { file: "Fighting Sol Heredit.png" },
    art: { query: "wave=12", wait: 20 },
    loop: [
        { label: "Pick a modifier", kind: "phase" },
        { label: "Frems first", kind: "melee" },
        { label: "Reinforcements at 40s", kind: "special" },
        { label: "Sol Heredit, wave 12", kind: "phase" },
    ],
    rooms: [
        { name: "Wave 1", query: "wave=1" },
        { name: "Wave 7 (Red Flag, Dynamic Duo unlock)", query: "wave=7" },
        { name: "Wave 11", query: "wave=11" },
        { name: "Sol Heredit", query: "wave=12" },
    ],
};
