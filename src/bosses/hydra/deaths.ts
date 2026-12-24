import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "Magic attacks": { act: "Protect from Magic", note: "3 of one style, then 3 of the other. Enraged: every attack.", pray: "magic" },
    "Ranged attacks": { act: "Protect from Missiles", note: "3 of one style, then 3 of the other. Enraged: every attack.", pray: "missiles" },
    "Poison splash": { act: "Step out of the 3x3", pray: null },
    "Poison pools": { act: "Get off the pool", pray: null },
    Lightning: { act: "Walk round one current", note: "Go before they close in and box you.", pray: null, lead: 10 },
    Fire: { act: "Stand still, then walk", note: "Wait for the walls, then lead the trail away.", pray: null, lead: 10 },
    Burn: { act: "Keep out of the fire", note: "It keeps burning after you leave.", pray: null },
};
