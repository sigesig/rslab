import type { HitTip } from "../../core/deathReport.js";

/** Wave monsters without an entry fall back to praying their style. */
export const deaths: Record<string, HitTip> = {
    "TzKal-Zuk": { act: "Stay behind the shield", note: "Nothing else stops his attack.", pray: null, lead: 12 },
    "JalTok-Jad/magic": { act: "Protect from Magic", note: "He rears up, then it counts 3 ticks later.", pray: "magic" },
    "JalTok-Jad/range": { act: "Protect from Missiles", note: "He slams his front legs down.", pray: "missiles" },
    "JalTok-Jad/melee": { act: "Keep out of his reach", note: "Up close he bites too.", pray: null },
    "Healer sparks": { act: "Step off your tile", note: "Each spark lands where you stood.", pray: null },
    "Collapsing pillar": { act: "Get off a pillar that's low", note: "Everyone beside it is hurt as it falls.", pray: null },
    "Jal-Ak/magic": { act: "Protect from Magic", note: "It answers the prayer you had up when it looked.", pray: "magic" },
    "Jal-Ak/range": { act: "Protect from Missiles", note: "It answers the prayer you had up when it looked.", pray: "missiles" },
};
