import type { HitTip } from "../../core/deathReport.js";

export const deaths: Record<string, HitTip> = {
    "Yama/magic": { act: "Protect from Magic", note: "Fire hands: magic.", pray: "magic" },
    "Yama/range": { act: "Protect from Missiles", note: "Shadow hands: ranged.", pray: "missiles" },
    "Yama/melee": { act: "Step away from him", note: "Protect from Melee lets some through.", pray: "melee" },
    "Infernal Rockfall": { act: "Stand on a red glyph", note: "Its centre tile, before the rocks land.", pray: null },
    "Shadow Stomp": { act: "Stand on a blue glyph", note: "It roots you and drains prayer.", pray: null },
    "Shadow spikes": { act: "Stand on a blue glyph", pray: null },
    "Meteor Strike": { act: "Run 4 tiles away, or a red glyph", note: "Within 1 tile of the centre it kills.", pray: null, lead: 10 },
    "Void flare": { act: "Kill both flares with magic", note: "Before the yellow bar fills.", pray: null, lead: 16 },
    "Glyph of Fire": { act: "Cross the glyph far from Yama", note: "It costs less the further he is.", chip: true },
    "Shadow wave": { act: "Skip over the wall", note: "Or stand on a blue glyph.", pray: null },
    "Fire streak": { act: "Leave its row", note: "It burns and binds you.", pray: null },
    "Shadow Crash": { act: "Step 1 tile sideways", note: "Three lines: straight, diagonal, straight.", pray: null },
    "Cavern shake": { act: "Eat before you cross", note: "The shake hits everyone.", chip: true },
    "Judge's fireball": { act: "Step off your tile", note: "It lands where you stood.", pray: null },
    "Fire surge": { act: "Wait on this stone", note: "Don't hop to the one the fire flies at.", pray: null },
};
