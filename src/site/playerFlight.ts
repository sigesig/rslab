import { AttackStyleTypes, BarrageSpell, RangedWeapon, Settings, Weapon, mergeProjectileOptions } from "osrs-sdk";
import type { AttackBonuses, ProjectileOptions, Unit } from "osrs-sdk";
import { ClientFlight } from "../boss-kit/clientFlight";
import { PROJANIMS, Projanim, projanimEnd } from "../core/projanims";
import { gv } from "../assets";
import { playerSpot } from "./playerSpots";
import { specProjectile } from "./specials";

/**
 * Player projectiles fly like the client's: launched from the server's projanim height (an arrow from the chest,
 * a spell from the raised hand), the projanim's launch delay after the attack, its slope and start distance,
 * onto the projanim's end height above the target's floor (not half way up a big boss). The engine's own
 * weapons shot from the floor or 3/4 of a tile up in a fixed arc and aimed at the middle of the target's height.
 * Barrages fly nothing (the client shows only their impact), so the engine's ball for them is hidden.
 */

const CYCLES_PER_TICK = 30;
/** The shortest flight the client still shows when the launch delay eats the whole flight. */
const MIN_FLIGHT = 10;

/** The server projanim a player weapon's attack uses. */
export function projanimOf(weapon: Weapon, spot?: number): Projanim {
    if (spot === gv("spotanim.crumbleundead_travel")) return PROJANIMS.crumble_undead;
    if (spot === gv("spotanim.ibanblast_travel")) return PROJANIMS.iban_blast;
    const name = weapon.itemName.toLowerCase();
    if (name === "tumeken's shadow") return PROJANIMS.tumekens_shadow;
    if (name === "warped sceptre") return PROJANIMS.warped_sceptre;
    if (name === "eye of ayak") return PROJANIMS.eye_of_ayak;
    switch (weapon.attackStyleCategory()) {
        case AttackStyleTypes.CROSSBOW:
            return PROJANIMS.bolt;
        case AttackStyleTypes.BOW:
            return PROJANIMS.arrow;
        case AttackStyleTypes.CHINCHOMPA:
            return PROJANIMS.chinchompa;
        case AttackStyleTypes.THROWN:
            return PROJANIMS.thrown;
        case AttackStyleTypes.POWEREDSTAFF:
            return PROJANIMS.powered_staff;
    }
    return weapon instanceof RangedWeapon ? PROJANIMS.arrow : PROJANIMS.magic_spell;
}

/** Tiles between the shooter's tile and the nearest tile of the target, as the server counts them for a flight. */
function gap(from: Unit, to: Unit) {
    const [tx, ty] = to.getClosestTileTo(from.location.x, from.location.y);
    const [fx, fy] = from.getClosestTileTo(tx, ty);
    return Math.max(Math.abs(tx - fx), Math.abs(ty - fy));
}

/**
 * The visuals that fly [weapon]'s projectile from [from] onto [to] the client's way, never landing after the engine's hit.
 * Cycles stretch with the game speed (slow motion), as the engine's own do.
 */
export function clientVisuals(weapon: Weapon, from: Unit, to: Unit, landTicks: number, spot?: number): ProjectileOptions["visuals"] {
    const type = projanimOf(weapon, spot);
    const perTick = Math.max(1, Math.round(Settings.tickMs / 20));
    const scale = perTick / CYCLES_PER_TICK;
    const land = Math.max(1, landTicks) * perTick;
    const start = Math.min(Math.round(type.delay * scale), land - MIN_FLIGHT);
    const end = Math.min(land, Math.max(start + MIN_FLIGHT, Math.round(projanimEnd(type, gap(from, to)) * scale)));
    return {
        verticalOffset: type.start / 128 - from.height * 0.75,
        motionInterpolator: new ClientFlight(type.angle, type.progress, type.end / 128 - to.height * 0.5),
        startCycleOffset: start,
        endCycleOffset: end,
    };
}

/** Hit delay the engine gives a player's projectile (it adds a tick for the player's own attack). */
function landTicks(weapon: Weapon, from: Unit, to: Unit, options: ProjectileOptions) {
    if (options.setDelay) return options.setDelay;
    const ticks = weapon.calculateHitDelay(gap(from, to)) + 1 - (options.reduceDelay ?? 0);
    return Math.max(1, ticks);
}

type Register = (this: Weapon, from: Unit, to: Unit, bonuses: AttackBonuses, options?: ProjectileOptions) => void;

function wrap(proto: { registerProjectile: Register }) {
    const original = proto.registerProjectile;
    proto.registerProjectile = function (this: Weapon, from: Unit, to: Unit, bonuses: AttackBonuses, options: ProjectileOptions = {}) {
        const own = (this as unknown as { projectileOptions?: ProjectileOptions }).projectileOptions ?? {};
        const visuals = mergeProjectileOptions(own, options).visuals ?? {};
        if (!from.isPlayer || visuals.hidden || to === from || visuals.offsetsInterpolator) return original.call(this, from, to, bonuses, options);
        if (this instanceof BarrageSpell) return original.call(this, from, to, bonuses, mergeProjectileOptions(options, { visuals: { hidden: true } }));
        const special = bonuses?.isSpecialAttack ? specProjectile(this) : undefined;
        const named = special ?? (visuals.spotAnim ? null : playerSpot(this, from));
        const spot = special ? gv(special) : (visuals.spotAnim?.id ?? (named ? gv(named) : undefined));
        const flight = clientVisuals(this, from, to, landTicks(this, from, to, options), spot);
        if (named) Object.assign(flight!, { spotAnim: { id: gv(named) }, color: undefined, model: undefined });
        return original.call(this, from, to, bonuses, mergeProjectileOptions(options, { visuals: flight }));
    };
}

let installed = false;

export function installPlayerFlight() {
    if (installed) return;
    installed = true;
    wrap(Weapon.prototype as unknown as { registerProjectile: Register });
    wrap(RangedWeapon.prototype as unknown as { registerProjectile: Register });
}

installPlayerFlight();
