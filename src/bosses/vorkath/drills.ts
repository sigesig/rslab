import type { DrillCard } from "../../site/drills/drills";

export const drills: DrillCard[] = [
    {
        key: "acid",
        name: "Acid walk",
        goal: "Keep walking on clean tiles and hit him in between.",
        clean: "No damage from acid or fireballs.",
        rounds: 5,
        round: "acid phase",
        points: "hits on Vorkath",
        sources: ["Acid", "Rapid fire"],
    },
    {
        key: "spawn",
        name: "Zombified spawn",
        goal: "Kill the spawn with Crumble Undead before it reaches you.",
        clean: "The spawn dies before it explodes.",
        rounds: 6,
        round: "spawn",
        sources: ["Spawn explosion"],
    },
];
