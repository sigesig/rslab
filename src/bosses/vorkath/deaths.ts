import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "Vorkath/range": { act: "Protect from Missiles", note: "Without a dragonfire shield, Protect from Magic is worth more.", pray: "missiles" },
    "Vorkath/magic": { act: "Keep Protect from Missiles on", note: "His magic hits less than his ranged.", chip: true },
    "Vorkath/melee": { act: "Stand 2 tiles back", note: "He only bites from beside you.", pray: null },
    Dragonfire: { act: "Drink an antifire", note: "No dragonfire shield? Protect from Magic cuts it too.", pray: null },
    "Venom dragonfire": { act: "Drink an antifire", note: "And an anti-venom before you start.", pray: null },
    "Corrupted dragonfire": { act: "Prayer back on, antifire up", note: "The pink one turns your prayers off.", pray: null },
    Firebomb: { act: "Step 2 tiles away", note: "It lands where you stood, 5 ticks later.", pray: null, lead: 6 },
    Acid: { act: "Walk on clean tiles", pray: null },
    "Rapid fire": { act: "Never stand still in the acid phase", note: "Each fireball lands on the tile you left.", pray: null, lead: 10 },
    "Spawn explosion": { act: "Crumble Undead the spawn", note: "One cast kills it before it reaches you.", pray: null, lead: 10 },
};
