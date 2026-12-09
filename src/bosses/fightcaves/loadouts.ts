import { CACHE_ASSETS } from "osrs-sdk";
import type { Loadout } from "osrs-sdk";

const items = CACHE_ASSETS.items;

const restores = (n: number) => Array.from({ length: n }, () => items.superRestore.id);
const brews = (n: number) => Array.from({ length: n }, () => items.saradominBrew.id);
const bastions = (n: number) => Array.from({ length: n }, () => items.bastionPotion.id);

/** Wiki inventory (TzHaar Fight Cave/Strategies): ranging potions, brews, the rest restores. */
const inventory = [...bastions(3), ...brews(6), ...restores(19)];

/** The sim's own kit (the wiki's best ranged row); the wiki's setups by budget follow it in the gear picker. */
export const caveLoadouts: Loadout[] = [
    {
        name: "Fight Cave / Practice kit (twisted bow)",
        equipment: {
            weapon: items.twistedBow.id,
            offhand: null,
            helmet: items.masoriMaskF.id,
            necklace: items.necklaceOfAnguish.id,
            cape: items.dizanasQuiver.id,
            ammo: items.dragonArrows.id,
            chest: items.masoriBodyF.id,
            legs: items.masoriChapsF.id,
            feet: items.pegasianBoots.id,
            gloves: items.zaryteVambraces.id,
            ring: items.venatorRing.id,
        },
        inventory,
    },
];
