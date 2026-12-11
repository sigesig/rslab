import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "doom",
    name: "Doom of Mokhaiotl",
    kind: "boss",
    area: "Ruins of Mokhaiotl",
    blurb: "A delve boss: every kill digs it deeper and harder. Orbs, rocks, shockwaves, shield, car.",
    styles: ["magic", "ranged", "melee"],
    tier: 6,
    icon: "DOOM_OF_MOKHAIOTL",
    status: "ready",
    art: { query: "seed=1", wait: 30 },
    loop: [
        { label: "Orbs on impact", kind: "magic" },
        { label: "Rock throw", kind: "special" },
        { label: "Melee punish", kind: "melee" },
        { label: "Volatile earth + shockwave", kind: "special" },
        { label: "Shield, then car (5+)", kind: "phase" },
    ],
};
