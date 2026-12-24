import type { DrillCard } from "../../site/drills/drills";

export const drills: DrillCard[] = [
    {
        key: "triple",
        name: "Triple attack",
        goal: "Pray magic, then missiles, then melee, two ticks apart.",
        clean: "All three attacks prayed.",
        rounds: 8,
        round: "triple",
        start: "Step into her chamber to start.",
        sources: ["Cerberus"],
    },
    {
        key: "souls",
        name: "Summoned souls",
        goal: "Pray against each soul as it throws, west to east.",
        clean: "All three souls prayed.",
        rounds: 6,
        round: "howl",
        start: "Step into her chamber to start.",
        sources: ["Summoned soul"],
    },
];
