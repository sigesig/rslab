import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    Bombs: { act: "Step off when the bind ends", note: "You're held for 2 ticks, then have 2 to move.", pray: null, lead: 6 },
    "Tormented Demon/magic": { act: "Protect from Magic", note: "It keeps one style between the fire bombs.", pray: "magic" },
    "Tormented Demon/range": { act: "Protect from Missiles", note: "It keeps one style between the fire bombs.", pray: "missiles" },
    "Tormented Demon/melee": { act: "Protect from Melee", note: "It keeps one style between the fire bombs.", pray: "melee" },
};
