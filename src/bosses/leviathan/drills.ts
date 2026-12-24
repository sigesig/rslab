import type { DrillCard } from "../../site/drills/drills";

export const drills: DrillCard[] = [
    {
        key: "volleys",
        name: "Orb volleys",
        goal: "Pray against each orb. Every volley is faster than the last.",
        clean: "No orb gets through.",
        rounds: 7,
        round: "volley",
        points: "orbs blocked",
        sources: ["Orbs"],
    },
];
