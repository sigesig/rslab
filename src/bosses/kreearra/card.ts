import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "kreearra",
    name: "Kree'arra",
    kind: "boss",
    area: "God Wars Dungeon, Armadyl's Eyrie",
    blurb: "Tornadoes every 3 ticks that knock you back, three aviansie guards, claws if you look away.",
    styles: ["ranged", "magic", "melee"],
    tier: 6,
    icon: "KREEARRA",
    status: "ready",
    cover: { file: "Fighting Kree'arra.png" },
    art: { query: "seed=1", wait: 20 },
    loop: [
        { label: "Ranged tornado: knockback", kind: "ranged" },
        { label: "Blue tornado", kind: "magic" },
        { label: "Not targeted: claws", kind: "melee" },
        { label: "Bodyguards: one style each", kind: "phase" },
    ],
};
