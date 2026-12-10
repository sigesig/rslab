import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "vardorvis",
    name: "Vardorvis",
    kind: "boss",
    area: "The Stranglewood",
    blurb: "Melee duel that heals off you: dodge axes and spikes, flick the head, burst the spores.",
    styles: ["melee", "ranged"],
    tier: 6,
    icon: "VARDORVIS",
    status: "ready",
    cover: { file: "Fighting Vardorvis.png" },
    loop: [
        { label: "Slash ×3", kind: "melee" },
        { label: "Swinging axes", kind: "special" },
        { label: "Head gaze", kind: "ranged" },
        { label: "Strangle", kind: "special" },
        { label: "Enrage at 33%", kind: "phase" },
    ],
};
