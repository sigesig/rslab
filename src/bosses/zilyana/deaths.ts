import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "Commander Zilyana/melee": { act: "Keep a tile between you", note: "She swings every 2 ticks, only from beside you.", pray: null },
    "Commander Zilyana/magic": { act: "Protect from Magic", note: "The blue lightning, only from beside you.", pray: "magic" },
    Starlight: { act: "Keep running", note: "She only hits from beside you.", pray: null },
    Growler: { act: "Protect from Magic", pray: "magic" },
    Bree: { act: "Eat through the arrows", note: "The prayer is for magic: these are the hits you take.", chip: true },
};
