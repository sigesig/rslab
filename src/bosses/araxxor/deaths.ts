import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "Araxxor/melee": { act: "Protect from Melee", note: "Keep it on the whole fight.", pray: "melee" },
    "Araxxor/range": { act: "Get back beside him", note: "He only shoots when you're out of his reach.", pray: null },
    "Araxxor/magic": { act: "Get back beside him", note: "He only casts when you're out of his reach.", pray: null },
    Cleave: { act: "Step 2 tiles aside at \"Skree!\"", note: "Protect from Melee softens it. Every 4 ticks below 25%.", pray: null, lead: 6 },
    "Acid pools": { act: "Step to a clean tile", note: "They hurt more the longer you stand in them.", pray: null },
    "Acid ball": { act: "Step out of its line", note: "It is 3 tiles wide and rolls to the wall.", pray: null },
    "Ruptura explosion": { act: "Kill the red spider far from you", note: "It runs at you and explodes.", pray: null, lead: 12 },
    "Mirrorback recoil": { act: "Leave the white spider for last", note: "It sends part of your own hit back at you.", pray: null },
};
