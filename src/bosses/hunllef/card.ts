import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "hunllef",
    name: "Corrupted Hunllef",
    kind: "boss",
    area: "The Gauntlet",
    blurb: "Prep in the maze or take a preset kit, then pray against its 4-and-4 attacks, switch weapons on its prayer, dodge the floor and tornadoes.",
    styles: ["ranged", "magic"],
    tier: 6,
    icon: "THE_CORRUPTED_GAUNTLET",
    status: "ready",
    cover: { file: "Fighting Corrupted Hunllef.png", focus: "50% 40%" },
    query: "mode=corrupted",
    loop: [
        { label: "4 ranged", kind: "ranged" },
        { label: "4 magic (one may cut prayer)", kind: "magic" },
        { label: "Tornadoes", kind: "special" },
        { label: "Prays vs your style after 6 hits", kind: "phase" },
        { label: "Floor burns faster per third", kind: "phase" },
    ],
};
