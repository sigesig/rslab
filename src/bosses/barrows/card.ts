import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "barrows",
    name: "Barrows",
    kind: "boss",
    area: "Morytania",
    blurb: "Dig into six crypts, beat each brother's set effect, then find the tunnel and the chest.",
    styles: ["melee", "ranged", "magic"],
    tier: 3,
    icon: "BARROWS_CHESTS",
    status: "ready",
    query: "seed={seed}",
    art: { query: "seed=3&at=dharok", wait: 8 },
    loop: [
        { label: "Dig into a mound", kind: "phase" },
        { label: "Search: a brother wakes", kind: "melee" },
        { label: "Ahrim and Karil from range", kind: "magic" },
        { label: "Hidden crypt: the tunnels", kind: "phase" },
        { label: "Doors, puzzle, chest", kind: "special" },
    ],
    rooms: [
        { name: "Hills", query: "seed={seed}" },
        { name: "Dharok", query: "at=dharok" },
        { name: "Ahrim", query: "at=ahrim" },
        { name: "Karil", query: "at=karil" },
        { name: "Tunnels", query: "at=tunnels" },
    ],
};
