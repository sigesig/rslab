import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "TzTok-Jad/magic": { act: "Protect from Magic", note: "He rears up, then it counts 3 ticks later.", pray: "magic" },
    "TzTok-Jad/range": { act: "Protect from Missiles", note: "He slams his front legs down.", pray: "missiles" },
    "TzTok-Jad/melee": { act: "Keep out of his reach", note: "Up close he bites too, whatever you pray.", pray: null },
    "Ket-Zek/magic": { act: "Protect from Magic", note: "It outranks everything else in the wave.", pray: "magic" },
    "Tz-Kek recoil": { act: "Shoot the blobs", note: "Melee hits on them hurt you back.", chip: true },
};
