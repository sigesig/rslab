import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    Vardorvis: { act: "Protect from Melee", note: "Some still gets through.", pray: "melee" },
    "Head gaze": { act: "Pray its colour as it lands", note: "Blue magic, green ranged. Awakened, they come in pairs below half." },
    "Swinging axes": { act: "Step out of the axes' path", note: "They cross in straight lines. Protect from Melee halves them.", pray: null },
    Spikes: { act: "Step off the marked tile", note: "He darts in, then spikes rise.", pray: null },
    Bleed: { act: "Stop running", note: "Walking bleeds less than running.", pray: null },
    Strangle: { act: "Click every spore", note: "All of them, before the time is up.", pray: null },
};
