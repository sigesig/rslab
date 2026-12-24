import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "Dusk/melee": { act: "Protect from Melee", pray: "melee" },
    "Dusk/range": { act: "Protect from Missiles", note: "Risen, he throws Dawn's orbs as well as swinging.", pray: "missiles" },
    "Dawn/melee": { act: "Step away from her", note: "She only kicks from beside you. Then Protect from Missiles.", pray: null },
    "Dawn/range": { act: "Protect from Missiles", pray: "missiles" },
    "Stone ball": { act: "Step out of the 3x3", note: "It freezes you where it lands.", pray: null },
    "Blinding burst": { act: "Step one tile away", note: "His wing glows first.", pray: null },
    Trampled: { act: "Never stand under them", pray: null },
    "Falling rocks": { act: "Leave the shadows", note: "A direct hit also stuns you.", pray: null },
    Lightning: { act: "Keep walking ahead of it", note: "The bolts follow your tile.", pray: null },
    Prison: { act: "Run out of the gap", note: "You have 5 ticks.", pray: null, lead: 7 },
};
