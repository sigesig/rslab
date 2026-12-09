import { Ammo, AttackStyle, AttackStyleTypes, ImageLoader, Karambwan, MagicWeapon, MeleeWeapon, Necklace, Offhand, Player, Potion, Projectile, RangedWeapon, Random, Shark, Unit, loadLoadoutRegistry } from "osrs-sdk";
import type { AttackBonuses, Item, ItemName, ProjectileOptions } from "osrs-sdk";
import { gv } from "../../../assets";
import type { Gameval } from "../../../generated/gamevals";
import { chat } from "../../../app/chat";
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
const RUBY_PROC = 0.066 * DIARY_PROC;
const DIAMOND_PROC = 0.11 * DIARY_PROC;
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

/**
 * Dragon hunter crossbow (wiki): +30% accuracy and +25% damage on draconic monsters, multiplied
 * with the salve amulet. Ruby and diamond dragon bolts (e) proc their effects as on any crossbow.
 */
export class DragonHunterCrossbow extends RangedWeapon {
    /** The bolt effect the last roll triggered, shown when the bolt lands. */
    private proc: "ruby" | "diamond" | null = null;

    constructor() {
        super({ visuals: { spotAnim: { id: gv("spotanim.crossbowbolt_travel") } } });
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

    override get weight() {
        return 6;
    }

    override compatibleAmmo(): ItemName[] {
        return ["Ruby dragon bolts (e)" as ItemName, "Diamond dragon bolts (e)" as ItemName];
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

    override get attackRange() {
        return this.attackStyle() === AttackStyle.LONGRANGE ? 9 : 7;
    }

    override get attackSpeed() {
        return this.attackStyle() === AttackStyle.RAPID ? 5 : 6;
    }

    override get attackAnimationId() {
        return gv("seq.xbows_human_fire_and_reload");
    }

    override _accuracyMultiplier(from: Unit, to: Unit) {
        return DRACONIC.has(to) ? 1.3 : 1;
    }

    override _damageMultiplier(from: Unit, to: Unit) {
        return DRACONIC.has(to) ? 1.25 : 1;
    }

    override attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}) {
        return super.attack(from, to, withSalve(from, to, bonuses), options);
    }

    override rollDamage(from: Unit, to: Unit, bonuses: AttackBonuses) {
        this.proc = null;
        const ammo = from.equipment.ammo;
        if (!ammo || !this.compatibleAmmo().includes(ammo.itemName)) {
            this.damage = -1;
            return;
        }
        const hp = from.currentStats.hitpoint;
        if (ammo instanceof RubyDragonBoltsE && Random.get() < RUBY_PROC && hp - Math.floor(hp * RUBY_COST) > 0) {
            this.proc = "ruby";
            this.lastHitHit = true;
            this.damage = Math.min(RUBY_CAP, Math.floor(to.currentStats.hitpoint * RUBY_SHARE));
            from.addProjectile(new Projectile(this, Math.floor(hp * RUBY_COST), from, from, "typeless", { setDelay: 0, visuals: { hidden: true } }));
            return;
        }
        if (ammo instanceof DiamondDragonBoltsE && Random.get() < DIAMOND_PROC) {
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
        const distance = Math.max(0, Math.abs(from.location.x - to.location.x), Math.abs(from.location.y - to.location.y) - 1);
        const spot = this.proc === "ruby" ? "spotanim.xbows_blood_sacrifice_spot_anim" : "spotanim.xbows_diamond_tips_spotanim";
        to.addSpotAnim({ id: gv(spot), channel: "bolt", delay: this.calculateHitDelay(distance) * CYCLES_PER_TICK });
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
    constructor() {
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
        return gv("seq.human_castcrumbleundead_staff");
    }

    override get attackSpotAnim() {
        return { id: gv("spotanim.crumbleundead_casting") };
    }

    cast(from: Unit, to: Unit) {
        this.attack(from, to, withSalve(from, to, { magicBaseSpellDamage: 15, attackStyle: "magic" }));
    }

    override _maxHit(from: Unit, to: Unit, bonuses: AttackBonuses) {
        const max = super._maxHit(from, to, bonuses);
        return salved(from, to) ? Math.floor(max * SALVE) : max;
    }

    override registerProjectile(from: Unit, to: Unit, bonuses: AttackBonuses, options: ProjectileOptions = {}) {
        super.registerProjectile(from, to, bonuses, options);
        const distance = Math.max(0, Math.abs(from.location.x - to.location.x), Math.abs(from.location.y - to.location.y) - 1);
        to.addSpotAnim({ id: gv("spotanim.crumbleundead_impact"), channel: "spell", delay: this.calculateHitDelay(distance) * CYCLES_PER_TICK });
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
        if (this.attackStyle() === AttackStyle.AUTOCAST && from.isPlayer) {
            this.autocastSpell.cast(from, to);
            return true;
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
/** Anti-venom+ cures venom and keeps it off for three minutes (wiki), poison for fifteen. */
const ANTIVENOM_IMMUNITY = 300;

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

    override drink(player: Player) {
        super.drink(player);
        PLAYER_VENOM.get(player)?.cure(ANTIVENOM_IMMUNITY);
        chat.push("You drink some of your anti-venom potion.");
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

for (const item of [
    new DragonHunterCrossbow(),
    new DragonHunterLance(),
    new RubyDragonBoltsE(),
    new DiamondDragonBoltsE(),
    new SlayersStaff(),
    new DragonfireWard(),
    new SalveAmuletEI(),
    new ExtendedSuperAntifire(),
    new AntiVenomPlus(),
    new CacheShark(),
    new CacheKarambwan(),
])
    register(item);
