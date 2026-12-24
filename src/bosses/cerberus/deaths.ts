import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "Cerberus/magic": { act: "Protect from Magic", note: "Every 10th attack is magic, ranged, bite, 2 ticks apart.", pray: "magic" },
    "Cerberus/range": { act: "Protect from Missiles", note: "In the triple attack it comes second, 2 ticks after the magic.", pray: "missiles" },
    "Summoned soul": { act: "Pray each soul's colour, west to east", note: "Red melee, green ranged, blue magic.", lead: 10 },
    Lava: { act: "Step off your tile", note: "One pool lands on you, two elsewhere.", pray: null },
    Flames: { act: "Don't walk back over the flames", note: "It hurts and she sits down with full hitpoints.", pray: null },
};
