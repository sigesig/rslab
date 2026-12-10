import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "hueycoatl",
    name: "The Hueycoatl",
    kind: "boss",
    area: "The Darkfrost",
    blurb: "Five body parts, then the summit: flick against the feathers, step off the symbols and through the tail's shockwave.",
    styles: ["melee"],
    tier: 6,
    icon: "THE_HUEYCOATL",
    status: "ready",
    cover: { file: "Fighting the Hueycoatl.png" },
    art: { query: "seed=1&phase=head", wait: 25, yaw: 0, pitch: -0.6, distance: 14 },
    loop: [
        { label: "Break 5 body parts", kind: "phase" },
        { label: "Symbols / rain fire", kind: "special" },
        { label: "50%: tail + shockwave", kind: "phase" },
        { label: "Final stand", kind: "special" },
    ],
};
