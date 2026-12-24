import type { HitTip } from "../../core/deathReport.js";

/** Wave monsters without an entry fall back to praying their style. */
export const deaths: Record<string, HitTip> = {
    "Triple parry": { act: "Protect from Melee on each hit only", note: "Tap it 3, 6 and 9 or 10 ticks in. Up between hits, he turns it off.", pray: "melee", lead: 12 },
    Grapple: { act: "Click the armour he shouts", note: "You have 4 ticks to click that slot in your equipment.", pray: null },
    "Ground slam": { act: "Step off the marked tiles", note: "Spear and shield mark different tiles: watch which he lifts.", pray: null },
    "Laser crystal": { act: "Leave its row or column", note: "It hits 60 or more when you line up as it fires.", pray: null, lead: 12 },
    "Light pool": { act: "Step off the glowing floor", note: "It hurts every tick you stand in it.", pray: null },
    "Solar flare": { act: "Move before it moves", note: "It burns whoever is on its tile as it leaves.", pray: null },
    "Molten sand": { act: "Step off the hot sand", note: "Up to 15 every 2 ticks.", pray: null },
    "Sky javelin": { act: "Step off your tile", note: "The colossus threw one up: it lands where you stood.", pray: null },
    "Volatility blast": { act: "Step away as a monster dies", note: "It blows up around its body.", pray: null },
    "Bee Swarm": { act: "Walk away from the bees", note: "They follow you: keep moving or kill them.", pray: null },
};
