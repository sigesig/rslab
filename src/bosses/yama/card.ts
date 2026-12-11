import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "yama",
    name: "Yama",
    kind: "boss",
    area: "Yama's Domain, Chasm of Fire",
    blurb: "Fire and shadow glyphs, void flares, two judges over the lava, and a frantic third phase.",
    styles: ["melee", "ranged", "magic"],
    tier: 6,
    icon: "YAMA",
    status: "ready",
    cover: { file: "Fighting Yama.png" },
    art: { query: "seed=1", wait: 25, yaw: 0, pitch: -0.5, distance: 16 },
    loop: [
        { label: "3 ranged or magic attacks", kind: "magic" },
        { label: "Fire or shadow special: stand on its glyph", kind: "special" },
        { label: "Void flares: kill them", kind: "special" },
        { label: "Judge of Yama at 2/3 and 1/3", kind: "phase" },
        { label: "Phase 3: waves, crashes, flares", kind: "phase" },
    ],
};
