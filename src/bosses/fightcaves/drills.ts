import type { DrillCard } from "../../site/drills/drills";

export const drills: DrillCard[] = [
    {
        key: "jad",
        name: "Jad prayers",
        goal: "Read Jad's wind-up and pray before the hit.",
        clean: "The right prayer is on when his attack lands.",
        rounds: 15,
        round: "attack",
        // In this rotation he walks out in sight of where you start; in most he stays behind the rocks until you move.
        query: { wave: "63", rotation: "7" },
        sources: [{ source: "TzTok-Jad", styles: ["range", "magic"] }],
    },
];
