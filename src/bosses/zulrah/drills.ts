import type { DrillCard } from "../../site/drills/drills";

export const drills: DrillCard[] = [
    {
        key: "jad",
        name: "Jad phase",
        goal: "It swaps ranged and magic every attack: swap prayer with it.",
        clean: "The right prayer is on when it spits.",
        rounds: 20,
        round: "attack",
        sources: [{ source: "Zulrah", styles: ["range", "ranged", "magic"] }],
    },
];
