import type { Loadout } from "osrs-sdk";
import { GEAR_ITEMS, GearItem } from "../generated/gear-items";
import { GEAR_TIERS, GearSetup, GearSlot } from "./gear";
import { POUCH_CAPACITY, PouchSetup } from "../core/runes";
import { setPouchRunes } from "./runePouch";

const files = import.meta.webpackContext("../bosses", { recursive: true, regExp: /^\.\/[^/]+\/gear\.ts$/ });

/** The gear setups src/bosses/<key>/gear.ts offers, cheapest tier first; none when the boss has no gear.ts. */
export function gearOf(key: string): GearSetup[] {
    const path = `./${key}/gear.ts`;
    if (!files.keys().includes(path)) return [];
    const order = (setup: GearSetup) => GEAR_TIERS.findIndex((t) => t.tier === setup.tier);
    return [...files<{ GEAR: GearSetup[] }>(path).GEAR].sort((a, b) => order(a) - order(b));
}

/** The cache item a setup names (npm run gen resolved every one). */
export function gearItem(name: string): GearItem {
    const item = GEAR_ITEMS[name.toLowerCase()];
    if (!item) throw new Error(`Unknown gear item "${name}": run npm run gen`);
    return item;
}

export const iconOf = (id: number) => `item-icons/${id}.png`;

const LOADOUT_SLOTS: Record<GearSlot, keyof Loadout["equipment"]> = {
    head: "helmet",
    cape: "cape",
    neck: "necklace",
    ammo: "ammo",
    weapon: "weapon",
    body: "chest",
    shield: "offhand",
    legs: "legs",
    hands: "gloves",
    feet: "feet",
    ring: "ring",
};

/** What the engine's loadout list shows for [setup]: "Budget: Minimum", or just "Max" when the tier is the name. */
export function setupTitle(setup: GearSetup): string {
    const tier = GEAR_TIERS.find((t) => t.tier === setup.tier)?.label ?? setup.tier;
    return tier === setup.name ? tier : `${tier}: ${setup.name}`;
}

/**
 * [setup] as an engine loadout named [name] (item classes come from src/site/gearItems.ts); its rune pouch
 * gets the setup's runes.
 */
export function loadoutOf(setup: GearSetup, name = setupTitle(setup)): Loadout {
    const equipment = Object.fromEntries(Object.values(LOADOUT_SLOTS).map((slot) => [slot, null])) as Loadout["equipment"];
    for (const [slot, name] of Object.entries(setup.worn) as [GearSlot, string][]) equipment[LOADOUT_SLOTS[slot]] = gearItem(name).id;
    const inventory = Array.from({ length: 28 }, (_, i) => (setup.inventory[i] ? gearItem(setup.inventory[i] as string).id : null));
    setPouchRunes(name, setup.pouch ?? []);
    return { name, equipment, inventory };
}

/** [setups]' rune pouches and what each holds. */
export function pouchSetups(setups: readonly GearSetup[]): PouchSetup[] {
    return setups.flatMap((setup) => {
        const pouch = setup.inventory.find((item): item is string => !!item && POUCH_CAPACITY[item.toLowerCase()] !== undefined);
        return pouch ? [{ pouch, runes: setup.pouch ?? [] }] : [];
    });
}

/** The setup the page address picks (&gear=<key>), if the boss has it. */
export function chosenSetup(boss: string, params: URLSearchParams): GearSetup | undefined {
    const key = params.get("gear");
    return key ? gearOf(boss).find((setup) => setup.key === key) : undefined;
}
