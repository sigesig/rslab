import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    Rain: { act: "Pray the feather's colour as it lands", note: "You have 5 ticks while it drifts down." },
    "Tail shockwave": { act: "Step through the wave", note: "Or stand on a far corner of the front row.", pray: null, lead: 6 },
    "Body symbols": { act: "Take one step", note: "They light every other tile: the one beside you is safe.", pray: null, lead: 6 },
};
