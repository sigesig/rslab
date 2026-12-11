import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "graardor",
    name: "General Graardor",
    kind: "boss",
    area: "God Wars Dungeon",
    blurb: "Bandos' general punches for 60 every 6 ticks: tank it on Protect from Melee, or kite him between altar and door.",
    styles: ["melee", "ranged", "magic"],
    tier: 6,
    icon: "GENERAL_GRAARDOR",
    status: "ready",
    cover: { file: "Fighting General Graardor.png" },
    art: { query: "seed=1", wait: 12 },
    loop: [
        { label: "Punch (2 in 3)", kind: "melee" },
        { label: "Slam hits the room (1 in 3)", kind: "ranged" },
        { label: "Sergeants chip", kind: "magic" },
        { label: "6 ticks: hit and step", kind: "phase" },
    ],
};
