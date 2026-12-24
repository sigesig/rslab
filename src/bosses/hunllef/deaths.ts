import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "Ranged attacks": { act: "Protect from Missiles", note: "4 ranged, 4 magic, and so on. Count its attacks.", pray: "missiles" },
    "Magic attacks": { act: "Protect from Magic", note: "4 ranged, 4 magic. The purple orb turns your prayer off.", pray: "magic" },
    Stomp: { act: "Never stand under it", pray: null },
    Tornadoes: { act: "Run and don't double back", note: "They chase you but only walk.", pray: null, lead: 10 },
    "Floor tiles": { act: "Step off before they turn orange", pray: null },
};
