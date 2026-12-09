import type { BossCard } from "../../site/card";

export const card: BossCard = {
    key: "inferno",
    name: "The Inferno",
    kind: "boss",
    area: "Mor Ul Rek",
    blurb: "Sixty-six waves of Jal on three pillars, JalTok-Jad, three Jads, then TzKal-Zuk behind his moving glyph.",
    styles: ["melee", "ranged", "magic"],
    tier: 6,
    icon: "TZKAL_ZUK",
    status: "ready",
    query: "seed={seed}",
    art: { query: "wave=69", wait: 20 },
    loop: [
        { label: "Nibblers on the pillars", kind: "melee" },
        { label: "Blob reads your prayer", kind: "special" },
        { label: "Mager revives the dead", kind: "magic" },
        { label: "Zuk: stay behind the glyph", kind: "phase" },
    ],
    rooms: [
        { name: "Wave 1", query: "wave=1" },
        { name: "Wave 50 (mager + ranger)", query: "wave=50" },
        { name: "Wave 66", query: "wave=66" },
        { name: "JalTok-Jad", query: "wave=67" },
        { name: "Triple Jad", query: "wave=68" },
        { name: "TzKal-Zuk", query: "wave=69" },
    ],
};
