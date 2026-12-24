import type { HitTip } from "../../core/deathReport.js";

/** Every room of the raid. */
export const deaths: Record<string, HitTip> = {
    // Akkha
    "Memory blast": { act: "Stand in the quadrant that lit up", note: "The other three blast. Follow the lights in the order they showed.", pray: null, lead: 14 },
    "Trailing orb": { act: "Never step back on your trail", note: "Each tile you leave gets an orb.", pray: null },
    "Unstable orb": { act: "Move out of the orb's line", note: "Protect from Magic softens it.", pray: null },
    Darkness: { act: "Dodge the shadow quadrant's blast", pray: null },
    Burning: { act: "Dodge the fire quadrant's blast", pray: null },
    // Ba-Ba
    "Falling rock": { act: "Step off your tile", note: "One falls with every swing.", pray: null },
    "Thrown rock": { act: "Stand beside the fallen rubble", note: "A closed sarcophagus or a baboon next to you takes it too.", pray: null },
    Shockwave: { act: "Get away from the ring's centre", note: "Outside the rings you're safe.", pray: null },
    Baboon: { act: "Kill the baboons", note: "Any hit kills one.", pray: null },
    "Sarcophagus blast": { act: "Leave the skulls' path", note: "Each one fires straight ahead.", pray: null },
    "Banana peel": { act: "Don't walk on the peels", note: "You slip and can't move.", pray: null },
    "Rolling boulder": { act: "Get into the cracked boulder's lane", note: "Break it before it reaches you.", pray: null, lead: 12 },
    Pit: { act: "Break the cracked boulder in time", note: "A boulder threw you into the pit.", pray: null, lead: 16 },
    // Path of Apmeken
    "Volatile baboon": { act: "Kill it from afar", note: "It explodes beside you.", pray: null },
    "Venom pool": { act: "Step off the pool", pray: null },
    "Missed repairs": { act: "Fix what Apmeken's Sight shows", note: "Roof supports need a hammer, vents a potion.", pray: null, lead: 20 },
    "Wrong repair": { act: "Wait for the warning first", note: "Fixing the wrong one hurts.", pray: null },
    // Zebak
    Bleed: { act: "Stand still until it stops", note: "Every step while bleeding hurts.", pray: null },
    Roar: { act: "Stand just east of a boulder", note: "Within 3 tiles of it.", pray: null, lead: 12 },
    "Falling boulder": { act: "Step off your tile", note: "They land before the roar.", pray: null },
    "Falling jug": { act: "Step off your tile", note: "They land before the roar.", pray: null },
    Wave: { act: "Go through the gap", note: "Each row of waves has one.", pray: null, lead: 10 },
    "Blood barrage": { act: "Protect from Magic", note: "It hits through armour and heals him." },
    "Blood cloud": { act: "Walk away from it", note: "It fades on its own. Hitting it helps.", pray: null },
    // Path of Het, Path of Crondis
    "Acid pool": { act: "Step out of the acid", note: "It hurts more every tick.", pray: null },
    "Beam of light": { act: "Don't stand in the beam", pray: null },
    "Dark orb": { act: "Step out of its row", pray: null },
    "Acid trap": { act: "Wait for the acid to pass", pray: null },
    "Spear trap": { act: "Walk past as the spears pull back", pray: null },
    // Kephri
    "Dung pile": { act: "Walk round the dung", pray: null },
    "Falling egg": { act: "Step off your tile", pray: null },
    "Exploding egg": { act: "Keep 2 tiles from the eggs", note: "Or break them: any hit does.", pray: null },
    "Spitting scarab": { act: "Kill it, or keep 9 tiles away", note: "It is one of her guardians.", pray: null },
    "Arcane scarab": { act: "Protect from Magic", note: "It charges up first, and a little gets through." },
    // Path of Scabaras
    "Falling rocks": { act: "Hit the obelisks in the right order", note: "A wrong one brings rocks: step off your tile.", pray: null },
    "Light puzzle": { act: "Eat, then flip the next one", note: "Every plate you flip costs 20.", chip: true },
    // Wardens
    "Obelisk orb": { act: "Only block orbs to keep a side low", note: "Each one you block costs 3.", chip: true },
    Pyramid: { act: "Step out from under it", pray: null },
    "Charged shot": { act: "Don't let a warden fill up", note: "Block orbs so neither side is full.", pray: null, lead: 16 },
    "Obelisk blast": { act: "Leave the troughs as it breaks", note: "It blasts the side that lost.", pray: null },
    "Divine projectile": { act: "Pray what the message says", note: "Scimitar melee, arrow ranged, spell magic. It turned your prayer off." },
    Lightning: { act: "Step off the marked tile", note: "Skulls in phase two: stand 1 or 2 tiles straight beside one.", pray: null },
    Slam: { act: "Swap sides after every slam", note: "One side, the other, then both: stand in the middle for that one.", pray: null, lead: 10 },
    "Siphon blast": { act: "Hit every siphon with melee", note: "Turn them all before they blow.", pray: null, lead: 14 },
    "Akkha's phantom": { act: "Pray the colour of its shot", note: "Green ranged, blue magic." },
    "Kephri's bomb": { act: "Step off the shadow", pray: null },
    "Ba-Ba's falling rock": { act: "Step off your tile", pray: null },
};
