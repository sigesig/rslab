import { AttackStyleTypes, RangedWeapon, Weapon } from "osrs-sdk";
import type { Unit } from "osrs-sdk";
import type { Gameval } from "../generated/gamevals";
import { AMMO_SPOTS, WEAPON_SPOTS } from "../core/playerSpots";

/** The spotanim [weapon] shoots at [from]'s target, or null when it has no fitting one (the engine's ball stays). */
export function playerSpot(weapon: Weapon, from: Unit): Gameval | null {
    const name = weapon.itemName.toLowerCase();
    if (WEAPON_SPOTS[name]) return WEAPON_SPOTS[name];
    if (!(weapon instanceof RangedWeapon)) return null;
    const category = weapon.attackStyleCategory();
    if (category !== AttackStyleTypes.BOW && category !== AttackStyleTypes.CROSSBOW && category !== AttackStyleTypes.THROWN) return null;
    const ammo = String(from.equipment?.ammo?.itemName ?? "").toLowerCase();
    return AMMO_SPOTS.find(([pattern]) => pattern.test(ammo))?.[1] ?? null;
}
