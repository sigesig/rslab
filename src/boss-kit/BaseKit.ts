import { Player } from "osrs-sdk";
import type { UnitEquipment } from "osrs-sdk";
import { BASE_KIT, Part } from "./kits";

/**
 * Body parts each worn slot hides. Helmets that cover the head, bodies with sleeves and legs that
 * reach the feet, as the Gauntlet's crystal armour does (its wearpos 2 and 3 in the cache).
 */
const HIDES: Partial<Record<keyof UnitEquipment, readonly Part[]>> = {
    helmet: ["hair", "jaw"],
    chest: ["torso", "arms"],
    legs: ["legs", "feet"],
    gloves: ["hands"],
    feet: ["feet"],
};

/** The body parts no worn item covers, as player item keys. */
export function bareParts(equipment: UnitEquipment): string[] {
    const hidden = new Set<Part>();
    for (const [slot, parts] of Object.entries(HIDES) as [keyof UnitEquipment, readonly Part[]][]) if (equipment[slot]) parts.forEach((part) => hidden.add(part));
    return (Object.keys(BASE_KIT) as Part[]).filter((part) => !hidden.has(part)).map((part) => `kit:${BASE_KIT[part]}`);
}

/** A player drawn with a body under whatever they wear (the engine draws worn items only). */
export class KitPlayer extends Player {
    protected override bodyParts(): string[] {
        return bareParts(this.equipment);
    }
}
