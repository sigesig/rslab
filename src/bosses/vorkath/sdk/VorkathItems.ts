import { Ammo, AttackStyle, AttackStyleTypes, Blowpipe, BowOfFaerdhinen, CACHE_ASSETS, Cape, DiamondBoltsE, Feet, HolyBlessing, ImageLoader, Karambwan, MagicWeapon, MeleeWeapon, Necklace, Offhand, Player, Potion, Projectile, RangedWeapon, Random, RubyBoltsE, Shark, Unit, loadLoadoutRegistry } from "osrs-sdk";
import type { AttackBonuses, Item, ItemName, ProjectileOptions } from "osrs-sdk";
import { gv } from "../../../assets";
import type { Gameval } from "../../../generated/gamevals";
import { chat } from "../../../app/chat";
import { CRUMBLE_UNDEAD_RUNES } from "../../../core/runes";
import { pouchOf } from "../../../site/runePouch";
import { PLAYER_POISON } from "../../../cox/sdk/FxBridge";
import { Venom } from "../fight";

const icon = (name: Gameval) => `item-icons/${gv(name)}.png`;

/** Monsters a dragonbane weapon is strong against (Vorkath). */
export const DRACONIC = new WeakSet<Unit>();
/** Monsters a salve amulet is strong against (Vorkath and his spawn). */
export const UNDEAD = new WeakSet<Unit>();

/** Venom on each player, for Vorkath's venom breath and the anti-venom to reach. */
export const PLAYER_VENOM = new WeakMap<Player, Venom>();

export type AntifireKind = "antifire" | "super";
/** The antifire potion each player is under and how many ticks it has left. */
export const PLAYER_ANTIFIRE = new WeakMap<Player, { kind: AntifireKind; ticks: number }>();

/** Kandarin hard diary: enchanted bolt effects proc 10% more often (assumed done, as most Vorkath killers have it). */
const DIARY_PROC = 1.1;
const RUBY_PROC = 0.06 * DIARY_PROC;
const DIAMOND_PROC = 0.1 * DIARY_PROC;
const RUBY_SHARE = 0.2;
const RUBY_CAP = 100;
const RUBY_COST = 0.1;
const DIAMOND_MAX = 1.15;
/** Salve amulet (ei): +20% accuracy and damage on undead, in place of a slayer helm's bonus (Mod Ash). */
const SALVE = 1.2;
/** Client cycles per game tick, for graphics that wait for a projectile to land. */
const CYCLES_PER_TICK = 30;

const NO_BONUSES = () => ({
    attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0 },
    other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 0, prayer: 0 },
    targetSpecific: { undead: 0, slayer: 0 },
});

const salved = (from: Unit, to: Unit) => from.equipment?.necklace instanceof SalveAmuletEI && UNDEAD.has(to);

/** Gives an attack the salve amulet's bonus where it applies; it replaces a slayer helm's rather than stacking. */
function withSalve(from: Unit, to: Unit, bonuses: AttackBonuses): AttackBonuses {
    if (!salved(from, to)) return bonuses;
    return { ...bonuses, gearMeleeMultiplier: SALVE, gearRangeMultiplier: SALVE, gearMageMultiplier: SALVE };
}

/** Registers [item] so loadouts can name it by its cache id. */
function register(item: Item) {
    void loadLoadoutRegistry().then((registry) => registry.set(item.cacheItemId as number, item));
}

export class RubyDragonBoltsE extends Ammo {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = { ...NO_BONUSES(), other: { meleeStrength: 0, rangedStrength: 122, magicDamage: 0, prayer: 0 } };
    }

    override get cacheItemId() {
        return gv("obj.dragon_bolts_enchanted_ruby");
    }

    override get itemName(): ItemName {
        return "Ruby dragon bolts (e)" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.dragon_bolts_enchanted_ruby");
    }

    override get weight() {
        return 0;
    }
}

export class DiamondDragonBoltsE extends Ammo {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = { ...NO_BONUSES(), other: { meleeStrength: 0, rangedStrength: 122, magicDamage: 0, prayer: 0 } };
    }

    override get cacheItemId() {
        return gv("obj.dragon_bolts_enchanted_diamond");
    }

    override get itemName(): ItemName {
        return "Diamond dragon bolts (e)" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.dragon_bolts_enchanted_diamond");
    }

    override get weight() {
        return 0;
    }
}

/** Elite void with the ranger helm (wiki): +10% ranged accuracy, +12.5% ranged damage. */
const VOID_ACCURACY = 1.1;
const ELITE_VOID_DAMAGE = 1.125;
const ELITE_VOID_RANGER = ["Void ranger helm", "Elite void top", "Elite void robe", "Void knight gloves"];

function eliteVoidRanger(unit: Unit): boolean {
    const e = unit.equipment;
    const worn = [e?.helmet, e?.chest, e?.legs, e?.gloves].map((item) => String(item?.itemName ?? ""));
    return ELITE_VOID_RANGER.every((name, i) => worn[i] === name);
}

type BoltProc = "ruby" | "diamond";

const boltProc = (ammo: Item | null | undefined): BoltProc | null => {
    if (ammo instanceof RubyDragonBoltsE || ammo instanceof RubyBoltsE) return "ruby";
    if (ammo instanceof DiamondDragonBoltsE || ammo instanceof DiamondBoltsE) return "diamond";
    return null;
};

/**
 * A crossbow firing enchanted bolts (wiki): ruby bolts take 20% of the target's current hitpoints
 * (at most 100) for 10% of yours, diamond bolts hit up to 115% and always land. Plain and dragon
 * bolts share the effects and the odds.
 */
abstract class EnchantedBoltCrossbow extends RangedWeapon {
    /** The bolt effect the last roll triggered, shown when the bolt lands. */
    private proc: BoltProc | null = null;

    constructor() {
        super({ visuals: { spotAnim: { id: gv("spotanim.crossbowbolt_travel") } } });
    }

    override attackStyles() {
        return [AttackStyle.ACCURATE, AttackStyle.RAPID, AttackStyle.LONGRANGE];
    }

    override attackStyleCategory(): AttackStyleTypes {
        return AttackStyleTypes.CROSSBOW;
    }

    override defaultStyle(): AttackStyle {
        return AttackStyle.RAPID;
    }

    override get isTwoHander() {
        return false;
    }

    override get weight() {
        return 6;
    }

    override get attackRange() {
        return this.attackStyle() === AttackStyle.LONGRANGE ? 9 : 7;
    }

    override get attackSpeed() {
        return this.attackStyle() === AttackStyle.RAPID ? 5 : 6;
    }

    override get attackAnimationId() {
        return gv("seq.xbows_human_fire_and_reload");
    }

    override attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}) {
        const voided = eliteVoidRanger(from) ? { voidMultiplier: ELITE_VOID_DAMAGE } : {};
        return super.attack(from, to, withSalve(from, to, { ...bonuses, ...voided }), options);
    }

    /** The engine applies one void multiplier to both rolls; elite void's accuracy is lower than its damage. */
    override _rangedAttack(from: Unit, to: Unit, bonuses: AttackBonuses) {
        const voided = (bonuses.voidMultiplier ?? 1) > 1;
        const level = super._rangedAttack(from, to, { ...bonuses, voidMultiplier: 1 });
        return voided ? Math.floor(level * VOID_ACCURACY) : level;
    }

    override rollDamage(from: Unit, to: Unit, bonuses: AttackBonuses) {
        this.proc = null;
        const ammo = from.equipment.ammo;
        if (!ammo || !this.compatibleAmmo().includes(ammo.itemName)) {
            this.damage = -1;
            return;
        }
        const hp = from.currentStats.hitpoint;
        const effect = boltProc(ammo);
        if (effect === "ruby" && Random.get() < RUBY_PROC && hp - Math.floor(hp * RUBY_COST) > 0) {
            this.proc = "ruby";
            this.lastHitHit = true;
            this.damage = Math.min(RUBY_CAP, Math.floor(to.currentStats.hitpoint * RUBY_SHARE));
            from.addProjectile(new Projectile(this, Math.floor(hp * RUBY_COST), from, from, "typeless", { setDelay: 0, visuals: { hidden: true } }));
            return;
        }
        if (effect === "diamond" && Random.get() < DIAMOND_PROC) {
            this.proc = "diamond";
            this.lastHitHit = true;
            this.damage = Math.min(to.currentStats.hitpoint, Math.floor(Random.get() * (Math.floor(this._maxHit(from, to, bonuses) * DIAMOND_MAX) + 1)));
            return;
        }
        super.rollDamage(from, to, bonuses);
    }

    override registerProjectile(from: Unit, to: Unit, bonuses: AttackBonuses, options: ProjectileOptions = {}) {
        super.registerProjectile(from, to, bonuses, options);
        if (!this.proc) return;
        const spot = this.proc === "ruby" ? "spotanim.xbows_blood_sacrifice_spot_anim" : "spotanim.xbows_diamond_tips_spotanim";
        to.addSpotAnim({ id: gv(spot), channel: "bolt", delay: this.calculateHitDelay(distanceTo(from, to)) * CYCLES_PER_TICK });
    }
}

const distanceTo = (from: Unit, to: Unit) => Math.max(0, Math.abs(from.location.x - to.location.x), Math.abs(from.location.y - to.location.y) - 1);

/** Dragon hunter crossbow (wiki): +30% accuracy and +25% damage on draconic monsters, multiplied with the salve amulet. */
export class DragonHunterCrossbow extends EnchantedBoltCrossbow {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = { ...NO_BONUSES(), attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 95 } };
    }

    override get cacheItemId() {
        return gv("obj.dragonhunter_xbow");
    }

    override get itemName(): ItemName {
        return "Dragon hunter crossbow" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.dragonhunter_xbow");
    }

    override compatibleAmmo(): ItemName[] {
        return ["Ruby dragon bolts (e)" as ItemName, "Diamond dragon bolts (e)" as ItemName, "Ruby bolts (e)" as ItemName, "Diamond bolts (e)" as ItemName];
    }

    override _accuracyMultiplier(from: Unit, to: Unit) {
        return DRACONIC.has(to) ? 1.3 : 1;
    }

    override _damageMultiplier(from: Unit, to: Unit) {
        return DRACONIC.has(to) ? 1.25 : 1;
    }
}

/**
 * Rune crossbow (wiki: +90 ranged attack, no ranged strength), in place of the engine's, which
 * gives it +20 strength, misses the 100 cap on ruby bolts and the salve amulet's bonus.
 */
export class VorkathRuneCrossbow extends EnchantedBoltCrossbow {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = { ...NO_BONUSES(), attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 90 } };
    }

    override get cacheItemId() {
        return CACHE_ASSETS.items.runeCrossbow.id;
    }

    override get itemName(): ItemName {
        return "Rune Crossbow" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.xbows_crossbow_runite");
    }

    override compatibleAmmo(): ItemName[] {
        return ["Ruby bolts (e)" as ItemName, "Diamond bolts (e)" as ItemName];
    }
}

/** Bow of Faerdhinen with the salve amulet's bonus and its cache arrow. */
export class VorkathBowfa extends BowOfFaerdhinen {
    constructor() {
        super();
        this.projectileOptions = { ...this.projectileOptions, visuals: { ...this.projectileOptions.visuals, spotAnim: { id: gv("spotanim.sp_attack_arrow_travel_faerdhinen") } } };
    }

    override attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}) {
        return super.attack(from, to, withSalve(from, to, bonuses), options);
    }
}

/** Toxic blowpipe (dragon darts) with the salve amulet's bonus and its cache dart. */
export class VorkathBlowpipe extends Blowpipe {
    constructor() {
        super();
        this.projectileOptions = { ...this.projectileOptions, visuals: { ...this.projectileOptions.visuals, spotAnim: { id: gv("spotanim.ii_dragon_dart_projanim") } } };
    }

    override attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}) {
        return super.attack(from, to, withSalve(from, to, bonuses), options);
    }

    override specialAttack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}) {
        return super.specialAttack(from, to, withSalve(from, to, bonuses), options);
    }
}

/** Dragon hunter lance (wiki): +20% accuracy and damage on draconic monsters, multiplied with the salve amulet. */
export class DragonHunterLance extends MeleeWeapon {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = { ...NO_BONUSES(), attack: { stab: 85, slash: 65, crush: 65, magic: 0, range: 0 }, other: { meleeStrength: 70, rangedStrength: 0, magicDamage: 0, prayer: 0 } };
    }

    override get cacheItemId() {
        return gv("obj.dragonhunter_lance");
    }

    override get itemName(): ItemName {
        return "Dragon hunter lance" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.dragonhunter_lance");
    }

    override get weight() {
        return 8;
    }

    override attackStyles() {
        return [AttackStyle.STAB, AttackStyle.AGGRESSIVESLASH, AttackStyle.DEFENSIVE];
    }

    override attackStyleCategory(): AttackStyleTypes {
        return AttackStyleTypes.SLASHSWORD;
    }

    override defaultStyle(): AttackStyle {
        return AttackStyle.STAB;
    }

    override get isTwoHander() {
        return false;
    }

    override hasSpecialAttack() {
        return false;
    }

    override get attackRange() {
        return 1;
    }

    override get attackSpeed() {
        return 4;
    }

    override get attackAnimationId() {
        return gv("seq.human_dhunter_lance_attack");
    }

    override attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}) {
        const style = this.attackStyle() === AttackStyle.AGGRESSIVESLASH ? "slash" : "stab";
        return super.attack(from, to, withSalve(from, to, { ...bonuses, attackStyle: bonuses.attackStyle ?? style }), options);
    }

    override _attackRoll(from: Unit, to: Unit, bonuses: AttackBonuses) {
        const roll = super._attackRoll(from, to, bonuses);
        return DRACONIC.has(to) ? Math.floor(roll * 1.2) : roll;
    }

    override _maxHit(from: Unit, to: Unit, bonuses: AttackBonuses) {
        const max = super._maxHit(from, to, bonuses);
        return DRACONIC.has(to) ? Math.floor(max * 1.2) : max;
    }
}

/** Crumble Undead (wiki): max hit 15, five ticks a cast; it kills Vorkath's spawn outright (see VorkathRegion). */
export class CrumbleUndead extends MagicWeapon {
    /** [staff]: cast through a staff (autocast) rather than from the spellbook, which changes the animation. */
    constructor(private readonly staff = true) {
        super({ visuals: { spotAnim: { id: gv("spotanim.crumbleundead_travel") } } });
    }

    override get attackRange() {
        return 10;
    }

    override get attackSpeed() {
        return 5;
    }

    override attackStyle() {
        return AttackStyle.AUTOCAST;
    }

    override get attackAnimationId() {
        return this.staff ? gv("seq.human_castcrumbleundead_staff") : gv("seq.human_castcrumbleundead");
    }

    override get attackSpotAnim() {
        return { id: gv("spotanim.crumbleundead_casting") };
    }

    /** Casts on [to] if [from]'s rune pouch holds the runes, which it then pays; false when it doesn't. */
    cast(from: Unit, to: Unit) {
        const pouch = from instanceof Player ? pouchOf(from) : undefined;
        if (from instanceof Player && !pouch?.has(CRUMBLE_UNDEAD_RUNES)) {
            chat.push("You do not have enough runes to cast this spell.");
            return false;
        }
        const cast = this.attack(from, to, withSalve(from, to, { magicBaseSpellDamage: 15, attackStyle: "magic" }));
        if (cast) pouch?.pay(CRUMBLE_UNDEAD_RUNES);
        return cast;
    }

    override _maxHit(from: Unit, to: Unit, bonuses: AttackBonuses) {
        const max = super._maxHit(from, to, bonuses);
        return salved(from, to) ? Math.floor(max * SALVE) : max;
    }

    override registerProjectile(from: Unit, to: Unit, bonuses: AttackBonuses, options: ProjectileOptions = {}) {
        super.registerProjectile(from, to, bonuses, options);
        to.addSpotAnim({ id: gv("spotanim.crumbleundead_impact"), channel: "spell", delay: this.calculateHitDelay(distanceTo(from, to)) * CYCLES_PER_TICK });
    }
}

/** Slayer's staff, set to autocast Crumble Undead so a left click on the spawn casts it. */
export class SlayersStaff extends MeleeWeapon {
    readonly autocastSpell = new CrumbleUndead();

    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = {
            ...NO_BONUSES(),
            attack: { stab: 7, slash: -1, crush: 5, magic: 12, range: 0 },
            defence: { stab: 2, slash: 3, crush: 1, magic: 10, range: 0 },
            other: { meleeStrength: 35, rangedStrength: 0, magicDamage: 0, prayer: 0 },
        };
    }

    override get cacheItemId() {
        return gv("obj.slayer_staff");
    }

    override get itemName(): ItemName {
        return "Slayer's staff" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.slayer_staff");
    }

    override get weight() {
        return 1.8;
    }

    override attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}) {
        if (this.attackStyle() === AttackStyle.AUTOCAST && from instanceof Player) {
            if (this.autocastSpell.cast(from, to)) return true;
            from.interruptCombat();
            return false;
        }
        return super.attack(from, to, withSalve(from, to, { ...bonuses, attackStyle: bonuses.attackStyle ?? "crush" }));
    }

    override attackStyles() {
        return [AttackStyle.ACCURATE, AttackStyle.AGGRESSIVECRUSH, AttackStyle.DEFENSIVE, AttackStyle.AUTOCAST];
    }

    override attackStyleCategory(): AttackStyleTypes {
        return AttackStyleTypes.STAFF;
    }

    override defaultStyle(): AttackStyle {
        return AttackStyle.AUTOCAST;
    }

    override get isTwoHander() {
        return false;
    }

    override hasSpecialAttack() {
        return false;
    }

    override get attackRange() {
        return this.attackStyle() === AttackStyle.AUTOCAST ? 10 : 1;
    }

    override get attackSpeed() {
        return this.attackStyle() === AttackStyle.AUTOCAST ? 5 : 4;
    }

    override get attackAnimationId() {
        return this.attackStyle() === AttackStyle.AUTOCAST ? gv("seq.human_castcrumbleundead_staff") : super.attackAnimationId;
    }
}

/** Dragonfire ward (wiki bonuses): blocks dragonfire like an anti-dragon shield. */
export class DragonfireWard extends Offhand {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = {
            ...NO_BONUSES(),
            attack: { stab: -10, slash: -10, crush: -10, magic: -10, range: 15 },
            defence: { stab: 25, slash: 30, crush: 28, magic: 28, range: 68 },
            other: { meleeStrength: -2, rangedStrength: 8, magicDamage: 0, prayer: 0 },
        };
    }

    override get cacheItemId() {
        return gv("obj.dragonfire_ward");
    }

    override get itemName(): ItemName {
        return "Dragonfire ward" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.dragonfire_ward");
    }

    override get weight() {
        return 7.2;
    }
}

/** Salve amulet (ei): its bonus on undead is applied by the weapons above. */
export class SalveAmuletEI extends Necklace {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = { ...NO_BONUSES(), defence: { stab: 3, slash: 3, crush: 3, magic: 0, range: 0 } };
    }

    override get cacheItemId() {
        return gv("obj.nzone_salve_amulet_e");
    }

    override get itemName(): ItemName {
        return "Salve amulet(ei)" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.nzone_salve_amulet_e");
    }

    override get weight() {
        return 0.01;
    }
}

/** Anti-dragon shield (wiki bonuses): blocks dragonfire like the ward, without its ranged bonuses. */
export class AntiDragonShield extends Offhand {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = { ...NO_BONUSES(), defence: { stab: 7, slash: 9, crush: 8, magic: 2, range: 8 } };
    }

    override get cacheItemId() {
        return gv("obj.antidragonbreathshield");
    }

    override get itemName(): ItemName {
        return "Anti-dragon shield" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.antidragonbreathshield");
    }

    override get weight() {
        return 5.443;
    }
}

/** Fire cape (wiki bonuses). */
export class FireCape extends Cape {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = {
            ...NO_BONUSES(),
            attack: { stab: 1, slash: 1, crush: 1, magic: 1, range: 1 },
            defence: { stab: 11, slash: 11, crush: 11, magic: 11, range: 11 },
            other: { meleeStrength: 4, rangedStrength: 0, magicDamage: 0, prayer: 2 },
        };
    }

    override get cacheItemId() {
        return gv("obj.tzhaar_cape_fire");
    }

    override get itemName(): ItemName {
        return "Fire cape" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.tzhaar_cape_fire");
    }

    override get weight() {
        return 1.814;
    }
}

/** Dragon boots (wiki bonuses). */
export class DragonBoots extends Feet {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = {
            ...NO_BONUSES(),
            attack: { stab: 0, slash: 0, crush: 0, magic: -3, range: -1 },
            defence: { stab: 16, slash: 17, crush: 18, magic: 0, range: 0 },
            other: { meleeStrength: 4, rangedStrength: 0, magicDamage: 0, prayer: 0 },
        };
    }

    override get cacheItemId() {
        return gv("obj.dragon_boots");
    }

    override get itemName(): ItemName {
        return "Dragon boots" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.dragon_boots");
    }

    override get weight() {
        return 1;
    }
}

const RANGING_DOSES: Gameval[] = ["obj._1doserangerspotion", "obj._2doserangerspotion", "obj._3doserangerspotion", "obj._4doserangerspotion"];

/** Ranging potion (wiki): Ranged +4 +10%, from the base level. */
export class RangingPotion extends Potion {
    constructor(doses = 4) {
        super();
        this.doses = doses;
        this.updateInventorySprite();
    }

    override get cacheItemId() {
        return gv(RANGING_DOSES[Math.max(1, this.doses ?? 4) - 1]);
    }

    override get itemName(): ItemName {
        return "Ranging potion" as ItemName;
    }

    override get inventoryImage() {
        return icon(RANGING_DOSES[Math.max(1, this.doses ?? 4) - 1]);
    }

    override drink(player: Player) {
        super.drink(player);
        const boost = Math.floor(player.stats.range * 0.1) + 4;
        player.currentStats.range = Math.min(player.currentStats.range + boost, player.stats.range + boost);
    }

    override updateInventorySprite() {
        this.inventorySprite = this.doses > 0 ? ImageLoader.createImage(this.inventoryImage) : this.vial;
    }
}

const SUPER_ANTIFIRE_DOSES: Gameval[] = ["obj._1dose4antidragon", "obj._2dose4antidragon", "obj._3dose4antidragon", "obj._4dose4antidragon"];
/** Extended super antifire lasts six minutes (wiki). */
const EXTENDED_SUPER_ANTIFIRE = 600;

/** Extended super antifire: no dragonfire damage at all with a shield, much less without one. */
export class ExtendedSuperAntifire extends Potion {
    constructor(doses = 4) {
        super();
        this.doses = doses;
        this.updateInventorySprite();
    }

    override get cacheItemId() {
        return gv(SUPER_ANTIFIRE_DOSES[Math.max(1, this.doses ?? 4) - 1]);
    }

    override get itemName(): ItemName {
        return "Extended super antifire" as ItemName;
    }

    override get inventoryImage() {
        return icon(SUPER_ANTIFIRE_DOSES[Math.max(1, this.doses ?? 4) - 1]);
    }

    override drink(player: Player) {
        super.drink(player);
        PLAYER_ANTIFIRE.set(player, { kind: "super", ticks: EXTENDED_SUPER_ANTIFIRE });
        chat.push("You drink some of your extended super antifire potion.");
    }

    override updateInventorySprite() {
        this.inventorySprite = this.doses > 0 ? ImageLoader.createImage(this.inventoryImage) : this.vial;
    }
}

const ANTIVENOM_DOSES: Gameval[] = ["obj.antivenom_1", "obj.antivenom_2", "obj.antivenom_3", "obj.antivenom_4"];
/** Anti-venom+ cures venom and poison and keeps them off for about 3.6 and 15 minutes (wiki). */
const ANTIVENOM_IMMUNITY = 360;
const ANTIVENOM_POISON_IMMUNITY = 1500;

export class AntiVenomPlus extends Potion {
    constructor(doses = 4) {
        super();
        this.doses = doses;
        this.updateInventorySprite();
    }

    override get cacheItemId() {
        return gv(ANTIVENOM_DOSES[Math.max(1, this.doses ?? 4) - 1]);
    }

    override get itemName(): ItemName {
        return "Anti-venom+" as ItemName;
    }

    override get inventoryImage() {
        return icon(ANTIVENOM_DOSES[Math.max(1, this.doses ?? 4) - 1]);
    }

    protected get immunity() {
        return ANTIVENOM_IMMUNITY;
    }

    protected get poisonImmunity() {
        return ANTIVENOM_POISON_IMMUNITY;
    }

    override drink(player: Player) {
        super.drink(player);
        PLAYER_VENOM.get(player)?.cure(this.immunity);
        PLAYER_POISON.get(player)?.cure(this.poisonImmunity);
        chat.push("You drink some of your anti-venom potion.");
    }

    override updateInventorySprite() {
        this.inventorySprite = this.doses > 0 ? ImageLoader.createImage(this.inventoryImage) : this.vial;
    }
}

const EXTENDED_ANTIVENOM_DOSES: Gameval[] = ["obj.extended_antivenom_1", "obj.extended_antivenom_2", "obj.extended_antivenom_3", "obj.extended_antivenom_4"];
/** Extended anti-venom+ keeps venom off for about 6.3 minutes a dose and poison for 17.7 (wiki). */
const EXTENDED_ANTIVENOM_IMMUNITY = 630;
const EXTENDED_ANTIVENOM_POISON_IMMUNITY = 1770;

export class ExtendedAntiVenomPlus extends AntiVenomPlus {
    override get cacheItemId() {
        return gv(EXTENDED_ANTIVENOM_DOSES[Math.max(1, this.doses ?? 4) - 1]);
    }

    override get itemName(): ItemName {
        return "Extended anti-venom+" as ItemName;
    }

    override get inventoryImage() {
        return icon(EXTENDED_ANTIVENOM_DOSES[Math.max(1, this.doses ?? 4) - 1]);
    }

    protected override get immunity() {
        return EXTENDED_ANTIVENOM_IMMUNITY;
    }

    protected override get poisonImmunity() {
        return EXTENDED_ANTIVENOM_POISON_IMMUNITY;
    }
}

const GUTHIX_REST_DOSES: Gameval[] = ["obj.cup_guthix_rest_1", "obj.cup_guthix_rest_2", "obj.cup_guthix_rest_3", "obj.cup_guthix_rest_4"];
const GUTHIX_REST_HEAL = 5;

/** Guthix rest (wiki): heals 5, up to 5 past full; turns venom into poison of the same damage, or weakens poison by 1. */
export class GuthixRest extends Potion {
    constructor(doses = 4) {
        super();
        this.doses = doses;
        this.updateInventorySprite();
    }

    override get cacheItemId() {
        return gv(GUTHIX_REST_DOSES[Math.max(1, this.doses ?? 4) - 1]);
    }

    override get itemName(): ItemName {
        return "Guthix rest" as ItemName;
    }

    override get inventoryImage() {
        return icon(GUTHIX_REST_DOSES[Math.max(1, this.doses ?? 4) - 1]);
    }

    override drink(player: Player) {
        super.drink(player);
        const hp = player.currentStats.hitpoint;
        player.currentStats.hitpoint = Math.max(hp, Math.min(hp + GUTHIX_REST_HEAL, player.stats.hitpoint + GUTHIX_REST_HEAL));
        const venom = PLAYER_VENOM.get(player);
        const poison = PLAYER_POISON.get(player);
        if (venom?.active) {
            const damage = venom.damage;
            venom.cure();
            poison?.apply(damage);
        } else if (poison && poison.strength > 0) {
            poison.strength--;
        }
    }

    override updateInventorySprite() {
        this.inventorySprite = this.doses > 0 ? ImageLoader.createImage(this.inventoryImage) : this.vial;
    }
}

/** The engine's shark and karambwan, given their cache ids so loadouts can name them. */
export class CacheShark extends Shark {
    override get cacheItemId() {
        return gv("obj.shark");
    }
}

export class CacheKarambwan extends Karambwan {
    override get cacheItemId() {
        return gv("obj.tbwt_cooked_karambwan");
    }
}

/** The engine's holy blessing has no name. */
export class NamedHolyBlessing extends HolyBlessing {
    override get itemName(): ItemName {
        return "Holy blessing" as ItemName;
    }
}

/** One class per dose, so a loadout naming the 2-dose potion gets 2 doses (the registry builds items with no arguments). */
function everyDose(Base: new (doses?: number) => Potion): Item[] {
    return [1, 2, 3, 4].map((dose) => {
        const Fixed = class extends Base {
            constructor(doses = dose) {
                super(doses);
            }
        };
        return new Fixed();
    });
}

for (const item of [
    ...everyDose(ExtendedSuperAntifire),
    ...everyDose(AntiVenomPlus),
    ...everyDose(ExtendedAntiVenomPlus),
    ...everyDose(GuthixRest),
    ...everyDose(RangingPotion),
    new DragonHunterCrossbow(),
    new VorkathRuneCrossbow(),
    new VorkathBowfa(),
    new VorkathBlowpipe(),
    new AntiDragonShield(),
    new FireCape(),
    new DragonBoots(),
    new DragonHunterLance(),
    new RubyDragonBoltsE(),
    new DiamondDragonBoltsE(),
    new SlayersStaff(),
    new DragonfireWard(),
    new SalveAmuletEI(),
    new CacheShark(),
    new CacheKarambwan(),
    new NamedHolyBlessing(),
])
    register(item);
