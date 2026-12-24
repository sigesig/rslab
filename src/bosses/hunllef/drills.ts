import type { DrillCard } from "../../site/drills/drills";

export const drills: DrillCard[] = [
    {
        key: "prayers",
        name: "Prayer switches",
        goal: "Four ranged, then four magic: switch prayer with it.",
        clean: "The right prayer is on when it attacks.",
        rounds: 24,
        round: "attack",
        query: { prep: null },
        sources: ["Ranged attacks", "Magic attacks"],
    },
    {
        key: "tornadoes",
        name: "Tornadoes",
        goal: "Outrun the tornadoes until they fade. Keep praying.",
        clean: "No tornado touches you.",
        rounds: 6,
        round: "wave",
        query: { prep: null },
        sources: ["Tornadoes"],
    },
];
