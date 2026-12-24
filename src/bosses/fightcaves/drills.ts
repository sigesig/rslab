import type { DrillCard } from "../../site/drills/drills";

export const drills: DrillCard[] = [
    {
        key: "jad",
        name: "Jad prayers",
        goal: "Read Jad's wind-up and pray before the hit.",
        clean: "The right prayer is on when his attack lands.",
        rounds: 15,
        round: "attack",
        query: { wave: "63" },
        sources: ["TzTok-Jad"],
    },
];
