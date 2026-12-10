import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "duke",
    name: "Duke Sucellus",
    kind: "boss",
    area: "Ghorrock Prison",
    blurb: "Brew his poison past the ice and extremities, then dodge his gaze behind the pillars.",
    styles: ["melee", "magic"],
    tier: 6,
    icon: "DUKE_SUCELLUS",
    status: "ready",
    cover: { file: "Fighting Duke Sucellus.png" },
    loop: [
        { label: "Brew arder-musca poison", kind: "phase" },
        { label: "Feed and wake him", kind: "phase" },
        { label: "Melee or magic", kind: "melee" },
        { label: "Freezing Gaze", kind: "special" },
        { label: "Gas flares", kind: "special" },
        { label: "Enrage at 25%", kind: "phase" },
    ],
    art: { query: "awake=1", wait: 16, yaw: -0.35, pitch: -0.65, distance: 14 },
};
