import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "K'ril Tsutsaroth/typeless": { act: "Stay above 49 hitpoints", note: "YARRRRRRR! hits 35-49 through your prayer.", chip: true },
    "K'ril Tsutsaroth/magic": { act: "Keep Protect from Melee on", note: "His magic is the smaller hit: high magic defence helps.", chip: true },
    "K'ril Tsutsaroth": { act: "Protect from Melee", pray: "melee" },
    // The prayer belongs to K'ril, so what his bodyguards land isn't a mistake.
    "Tstanon Karlak": { act: "Kill him after K'ril", chip: true },
    "Balfrug Kreeyath": { act: "Kill him first after K'ril", chip: true },
    "Zakl'n Gritch": { act: "Kill him after K'ril", chip: true },
};
