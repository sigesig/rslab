import type { PouchRune } from "../core/runes";

/**
 * Gear setups a boss offers, by budget. Each `src/bosses/<key>/gear.ts` exports `GEAR: GearSetup[]`.
 * Plain data only (the homescreen reads it): items are their in-game names, as the OSRS wiki writes
 * them in its {{Equipment}} and {{Inventory}} setups ("Saradomin brew(4)", "Ruby dragon bolts (e)");
 * `npm run gen` resolves every name against the cache and fails on one it can't find.
 */
export interface GearSetup {
    /** The address value: play.html?sim=<boss>&gear=<key>. */
    key: string;
    name: string;
    tier: GearTier;
    /** The OSRS wiki page and section the setup comes from, e.g. "Vorkath/Strategies#Inventory setups". */
    source?: string;
    worn: Partial<Record<GearSlot, string>>;
    /** Inventory slots in order, at most 28; null leaves a slot empty. */
    inventory: (string | null)[];
    /**
     * What the setup's rune pouch holds, as the wiki's {{Rune pouch}} lists it: a rune's name, or its name
     * and count where the wiki gives one (else 1,000). Three kinds fit a rune pouch, four a divine one.
     */
    pouch?: PouchRune[];
}

export type { PouchRune };

export type GearTier = "budget" | "mid" | "max";

export const GEAR_TIERS: { tier: GearTier; label: string }[] = [
    { tier: "budget", label: "Budget" },
    { tier: "mid", label: "Mid" },
    { tier: "max", label: "Max" },
];

export type GearSlot = "head" | "cape" | "neck" | "ammo" | "weapon" | "body" | "shield" | "legs" | "hands" | "feet" | "ring";
