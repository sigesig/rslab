import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "Verac the Defiled": { act: "Protect from Melee, stay healthy", note: "He can hit through prayer and armour.", pray: "melee" },
    "Dharok the Wretched": { act: "Protect from Melee", note: "He hits harder the lower his hitpoints are.", pray: "melee" },
    "Karil the Tainted": { act: "Protect from Missiles", pray: "missiles" },
    "Ahrim the Blighted": { act: "Protect from Magic", pray: "magic" },
    Rockfall: { act: "Keep some food for the tunnels", note: "Rocks fall now and then on the way out.", chip: true },
};
