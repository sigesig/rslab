import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    Volleys: { act: "Pray its colour as it lands", note: "Green ranged, blue magic." },
    Tentacles: { act: "Step 2 tiles, then 1 to the side", note: "An L like a chess knight's clears both the X and the + of tentacles.", pray: null },
    Melee: { act: "Step away from her", note: "Protect from Melee doesn't stop all of it.", pray: null },
    Seeds: { act: "Step on the light seeds only", note: "Crush them all in time and keep off the dark ones.", pray: null, lead: 16 },
    Screech: { act: "Hide behind a pillar", note: "In the Shadow Realm. The pillars show which one lasts.", pray: null, lead: 14 },
    "Soul Siphon": { act: "Kill the souls in the Shadow Realm", note: "One full set of four stops it.", pray: null, lead: 16 },
    Insanity: { act: "Leave the Shadow Realm sooner", note: "At 0 sanity you die.", pray: null, lead: 20 },
};
