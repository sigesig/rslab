import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "kril",
    name: "K'ril Tsutsaroth",
    kind: "boss",
    area: "God Wars Dungeon, Zamorak's Fortress",
    blurb: "Poisoned swipes, a shock wave, and the prayer smash that hits through Protect from Melee.",
    styles: ["melee", "magic", "ranged"],
    tier: 6,
    icon: "KRIL_TSUTSAROTH",
    status: "ready",
    cover: { file: "Fighting K'ril Tsutsaroth.png" },
    art: { query: "seed=1", wait: 20 },
    loop: [
        { label: "Swipe (poison)", kind: "melee" },
        { label: "Shock wave", kind: "magic" },
        { label: "Prayer smash: 35-49", kind: "special" },
        { label: "Bodyguards: one style each", kind: "phase" },
    ],
};
