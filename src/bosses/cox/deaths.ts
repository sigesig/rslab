import type { HitTip } from "../../core/deathReport.js";

/** Every room of the raid and Olm. */
export const deaths: Record<string, HitTip> = {
    // Tekton
    Tekton: { act: "Step round to his left after he swings", note: "The blow lands a tick later. Protect from Melee only halves it.", pray: null },
    "Lava sparks": { act: "Step 2 tiles from where they land", note: "They burst on every tile around it.", pray: null },
    // Vasa Nistirio
    "Teleport blast": { act: "Protect from Magic, eat straight after", note: "It takes nearly all your hitpoints and he hits again soon after.", pray: null, chip: true },
    "Flame barrier": { act: "Don't touch the entrance flame", pray: null },
    // Guardians
    Guardian: { act: "Step in, hit, step back", note: "Do it on their clock and they never swing at you." },
    "Falling rock": { act: "Step off your tile", note: "It lands on the 3x3 around you, 2 ticks later.", pray: null },
    "Shoved back": { act: "Kill both before you walk through", note: "They push you out of the passage while one still stands.", pray: null },
    // Muttadiles
    "Submerged magic": { act: "Protect from Magic", note: "The large one still shoots from the water.", pray: "magic" },
    // Thieving, crabs, shamans
    "Poison chest": { act: "Step away as the chest opens", note: "Some chests puff poison at everyone beside them.", chip: true },
    "Energy orb": { act: "Get out of the orb's way", note: "It takes a share of your hitpoints and starts over.", pray: null },
    "Acid blob": { act: "Step off your tile", note: "The green blob lands where you stood.", pray: null },
    "Shaman's leap": { act: "Move while it is in the air", note: "It lands centred on the tile you left.", pray: null },
    "Exploding spawn": { act: "Run from the small ones", note: "They explode beside you after a few seconds.", pray: null },
    // Vespula and Vanguards
    "Enraged sting": { act: "Step 2 tiles away from her", note: "On the ground she stings whoever is beside her.", pray: null },
    "Abyssal portal": { act: "Keep some prayer points", note: "It drains prayer, and hitpoints once that is gone.", pray: null },
    "Exploding soldier": { act: "Step away from the soldier", note: "It blows up 33 ticks after it lands.", pray: null },
    "Vanguard shuffle": { act: "Stand clear while they swap places", note: "Being beside one as they move hurts.", pray: null },
    Trampled: { act: "Never stand under the boss", pray: null },
    // Great Olm
    "Olm's magic": { act: "Protect from Magic", note: "He stays on one style until the ball changes colour.", pray: "magic" },
    "Olm's ranged": { act: "Protect from Missiles", note: "He stays on one style until the shot changes.", pray: "missiles" },
    "Red sphere": { act: "Protect from Melee as it lands", note: "It turned your prayer off. A wrong one takes half your hitpoints." },
    "Green sphere": { act: "Protect from Missiles as it lands", note: "It turned your prayer off. A wrong one takes half your hitpoints." },
    "Blue sphere": { act: "Protect from Magic as it lands", note: "It turned your prayer off. A wrong one takes half your hitpoints." },
    "Marked crystal": { act: "Keep moving until they stop", note: "Each crystal falls on the tile you stood on 2 ticks before.", pray: null },
    "Crystal bomb": { act: "Get 4 tiles away", note: "It hits harder the closer you are.", pray: null, lead: 10 },
    "Falling crystal": { act: "Step out of the shadow", note: "The tiles around it hurt a little too.", pray: null },
    "Crystal burst": { act: "Step off your tile", note: "A crystal grows under you, then bursts.", pray: null },
    "Flame wall": { act: "Put the fire out before it closes", note: "Water spells or a dousing tile. Don't stand on the wall itself.", pray: null, lead: 12 },
    Lightning: { act: "Step to a clear column", note: "It runs across the room and turns your prayers off.", pray: null },
    Teleport: { act: "Get to your partner's portal", note: "The further apart you are, the more it hurts.", pray: null, lead: 10 },
    "Life siphon": { act: "Stand on a safe pool", note: "Off the pools you lose a fifth of your hitpoints to him.", pray: null, lead: 12 },
    "Acid pool": { act: "Step out of the green", pray: null },
    "Burn with me": { act: "Eat through it", note: "Solo, nothing stops the burn.", chip: true },
};
