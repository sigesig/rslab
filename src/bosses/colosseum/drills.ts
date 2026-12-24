import type { DrillCard } from "../../site/drills/drills";

export const drills: DrillCard[] = [
    {
        key: "sol",
        name: "Sol's spear and shield",
        goal: "Attack Sol and step out of each spear and shield slam.",
        clean: "The slam misses you.",
        rounds: 15,
        round: "attack",
        query: { wave: "12" },
        sources: ["Ground slam", "Sol Heredit"],
    },
];
