import {
    AttackStyle,
    AttackStyleTypes,
    Chest,
    Food,
    Helmet,
    ImageLoader,
    Item,
    Karambwan,
    Legs,
    MeleeWeapon,
    Player,
    Potion,
    PoweredStaff,
    RangedWeapon,
    Unit,
    loadLoadoutRegistry,
} from "osrs-sdk";
import type { AttackBonuses, ItemName, ProjectileOptions, UnitBonuses } from "osrs-sdk";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";

export type Tier = 1 | 2 | 3;
export const TIERS: readonly Tier[] = [1, 2, 3];
const TIER_NAMES = { 1: "basic", 2: "attuned", 3: "perfected" } as const;

const icon = (obj: Gameval) => `item-icons/${gv(obj)}.png`;
const objOf = (base: string, tier: Tier, corrupted: boolean) => `obj.gauntlet_${base}_t${tier}${corrupted ? "_hm" : ""}` as Gameval;
const nameOf = (kind: string, tier: Tier, corrupted: boolean) => `${corrupted ? "Corrupted" : "Crystal"} ${kind} (${TIER_NAMES[tier]})` as ItemName;

function bonuses(attack: Partial<UnitBonuses["attack"]>, defence: number, other: Partial<UnitBonuses["other"]>): UnitBonuses {
    return {
        attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0, ...attack },
        defence: { stab: defence, slash: defence, crush: defence, magic: defence, range: defence },
        other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 0, prayer: 0, ...other },
        targetSpecific: { undead: 0, slayer: 0 },
    };
}

/** Wiki infoboxes, basic / attuned / perfected; Corrupted gear has the same numbers. */
const HALBERD = { 1: bonuses({ stab: 68, slash: 68, crush: 4 }, 0, { meleeStrength: 42, prayer: 1 }), 2: bonuses({ stab: 114, slash: 114, crush: 12 }, 0, { meleeStrength: 88, prayer: 2 }), 3: bonuses({ stab: 166, slash: 166, crush: 28 }, 0, { meleeStrength: 138, prayer: 3 }) };
const BOW = { 1: bonuses({ range: 72 }, 0, { rangedStrength: 42, prayer: 1 }), 2: bonuses({ range: 118 }, 0, { rangedStrength: 88, prayer: 2 }), 3: bonuses({ range: 172 }, 0, { rangedStrength: 138, prayer: 3 }) };
const STAFF = { 1: bonuses({ magic: 84 }, 0, { prayer: 1 }), 2: bonuses({ magic: 128 }, 0, { prayer: 2 }), 3: bonuses({ magic: 184 }, 0, { prayer: 3 }) };
/** The staff's built-in spell hits a fixed max by tier, whatever the magic level (wiki). */
export const STAFF_MAX_HIT: Record<Tier, number> = { 1: 23, 2: 31, 3: 39 };
const all = (n: number) => ({ stab: n, slash: n, crush: 0, magic: n, range: n });
const HELM = { 1: bonuses({ ...all(2), crush: 1 }, 28, { prayer: 1 }), 2: bonuses({ ...all(6), crush: 2 }, 48, { prayer: 2 }), 3: bonuses({ ...all(10), crush: 3 }, 68, { prayer: 3 }) };
const BODY = { 1: bonuses({ ...all(8), crush: 3 }, 86, { prayer: 3 }), 2: bonuses({ ...all(12), crush: 4 }, 102, { prayer: 4 }), 3: bonuses({ ...all(16), stab: 15, crush: 5 }, 124, { prayer: 5 }) };
const LEGS = { 1: bonuses({ ...all(6), crush: 2 }, 52, { prayer: 2 }), 2: bonuses({ ...all(10), crush: 3 }, 74, { prayer: 3 }), 3: bonuses({ ...all(14), crush: 4 }, 92, { prayer: 4 }) };

/** Crystal halberd: jab and fend stab, swipe slashes; reaches 2 tiles (wiki speed 4). */
export class CrystalHalberd extends MeleeWeapon {
    constructor(
        readonly tier: Tier,
        readonly corrupted: boolean,
    ) {
        super();
        this.bonuses = HALBERD[tier];
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
    }

    override get cacheItemId() {
        return this.tier ? gv(objOf("melee", this.tier, this.corrupted)) : 0;
    }

    override get itemName(): ItemName {
        return this.tier ? nameOf("halberd", this.tier, this.corrupted) : ("" as ItemName);
    }

    override get inventoryImage() {
        return this.tier ? icon(objOf("melee", this.tier, this.corrupted)) : "";
    }

    override get weight() {
        return 3;
    }

    override attackStyles() {
        return [AttackStyle.STAB, AttackStyle.AGGRESSIVESLASH, AttackStyle.DEFENSIVE];
    }

    override attackStyleCategory(): AttackStyleTypes {
        return AttackStyleTypes.POLEARM;
    }

    override defaultStyle(): AttackStyle {
        return AttackStyle.AGGRESSIVESLASH;
    }

    override get isTwoHander() {
        return true;
    }

    override hasSpecialAttack() {
        return false;
    }

    override get attackRange() {
        return 2;
    }

    override get attackSpeed() {
        return 4;
    }

    private get swiping() {
        return this.attackStyle() === AttackStyle.AGGRESSIVESLASH;
    }

    override attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}) {
        return super.attack(from, to, { ...bonuses, attackStyle: bonuses.attackStyle ?? (this.swiping ? "slash" : "stab") }, options);
    }

    override get attackAnimationId() {
        return gv(this.swiping ? "seq.human_scythe_sweep" : "seq.human_spear_spike");
    }

    override get idleAnimationId() {
        return gv("seq.human_staffready");
    }

    override get walkAnimationId() {
        return gv("seq.human_halberdwalk_f");
    }

    override get runAnimationId() {
        return gv("seq.human_halberdrunning");
    }
}

/** Crystal bow: needs no arrows, shoots crystal arrows 10 tiles (wiki speed 5, rapid 4). */
export class CrystalBow extends RangedWeapon {
    constructor(
        readonly tier: Tier,
        readonly corrupted: boolean,
    ) {
        super({ visuals: { spotAnim: { id: gv("spotanim.sp_attack_glow_arrow_travel") }, startCycleOffset: 41 } });
        this.bonuses = BOW[tier];
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
    }

    override get cacheItemId() {
        return this.tier ? gv(objOf("ranged", this.tier, this.corrupted)) : 0;
    }

    override get itemName(): ItemName {
        return this.tier ? nameOf("bow", this.tier, this.corrupted) : ("" as ItemName);
    }

    override get inventoryImage() {
        return this.tier ? icon(objOf("ranged", this.tier, this.corrupted)) : "";
    }

    override get weight() {
        return 1.5;
    }

    override attackStyles() {
        return [AttackStyle.ACCURATE, AttackStyle.RAPID, AttackStyle.LONGRANGE];
    }

    override attackStyleCategory(): AttackStyleTypes {
        return AttackStyleTypes.BOW;
    }

    override defaultStyle(): AttackStyle {
        return AttackStyle.RAPID;
    }

    override get isTwoHander() {
        return true;
    }

    override get attackRange() {
        return 10;
    }

    override get attackSpeed() {
        return this.attackStyle() === AttackStyle.RAPID ? 4 : 5;
    }

    override get attackAnimationId() {
        return gv("seq.human_bow");
    }

    override get attackSpotAnim() {
        return { id: gv("spotanim.sp_attack_glow_arrow_launch"), height: 92 / 128 };
    }
}

/** Crystal staff: a built-in spell with a fixed max hit by tier, cast from 10 tiles (wiki speed 4). */
export class CrystalStaff extends PoweredStaff {
    constructor(
        readonly tier: Tier,
        readonly corrupted: boolean,
    ) {
        super({ visuals: { spotAnim: { id: gv(corrupted ? "spotanim.crystal_staff_projectile_hm" : "spotanim.crystal_staff_projectile") }, startCycleOffset: 51 } });
        this.bonuses = STAFF[tier];
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
    }

    override get cacheItemId() {
        return this.tier ? gv(objOf("magic", this.tier, this.corrupted)) : 0;
    }

    override get itemName(): ItemName {
        return this.tier ? nameOf("staff", this.tier, this.corrupted) : ("" as ItemName);
    }

    override get inventoryImage() {
        return this.tier ? icon(objOf("magic", this.tier, this.corrupted)) : "";
    }

    override get weight() {
        return 2;
    }

    override get isTwoHander() {
        return true;
    }

    protected override get baseAttackRange() {
        return 10;
    }

    /** Wiki: 10 tiles on either style; longrange adds nothing past the 10-tile cap. */
    override get attackRange() {
        return this.baseAttackRange;
    }

    override get attackSpeed() {
        return 4;
    }

    protected override poweredSpellMaxHit() {
        return STAFF_MAX_HIT[this.tier];
    }

    override get attackAnimationId() {
        return gv("seq.human_castwave_staff");
    }

    override get idleAnimationId() {
        return gv("seq.human_staffready");
    }

    override get walkAnimationId() {
        return gv("seq.human_halberdwalk_f");
    }

    override get runAnimationId() {
        return gv("seq.human_halberdrunning");
    }

    override get attackSpotAnim() {
        return { id: gv(this.corrupted ? "spotanim.crystal_staff_casting_hm" : "spotanim.crystal_staff_casting"), height: 92 / 128 };
    }
}

type ArmourKind = "helmet" | "chestplate" | "platelegs";
const ARMOUR_NAMES: Record<ArmourKind, string> = { helmet: "helm", chestplate: "body", platelegs: "legs" };
const ARMOUR_BONUSES: Record<ArmourKind, Record<Tier, UnitBonuses>> = { helmet: HELM, chestplate: BODY, platelegs: LEGS };

/** What every crystal armour piece shares: bonuses, cache id, name and icon by kind, tier and mode. */
const armourPiece = (kind: ArmourKind, piece: { tier: Tier; corrupted: boolean }) => ({
    bonuses: ARMOUR_BONUSES[kind][piece.tier],
    cacheItemId: piece.tier ? gv(objOf(kind, piece.tier, piece.corrupted)) : 0,
    itemName: (piece.tier ? nameOf(ARMOUR_NAMES[kind], piece.tier, piece.corrupted) : "") as ItemName,
    inventoryImage: piece.tier ? icon(objOf(kind, piece.tier, piece.corrupted)) : "",
});

export class CrystalHelm extends Helmet {
    constructor(
        readonly tier: Tier,
        readonly corrupted: boolean,
    ) {
        super();
        this.bonuses = armourPiece("helmet", this).bonuses;
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
    }

    override get cacheItemId() {
        return armourPiece("helmet", this).cacheItemId;
    }

    override get itemName() {
        return armourPiece("helmet", this).itemName;
    }

    override get inventoryImage() {
        return armourPiece("helmet", this).inventoryImage;
    }

    override get weight() {
        return 2;
    }
}

export class CrystalBody extends Chest {
    constructor(
        readonly tier: Tier,
        readonly corrupted: boolean,
    ) {
        super();
        this.bonuses = armourPiece("chestplate", this).bonuses;
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
    }

    override get cacheItemId() {
        return armourPiece("chestplate", this).cacheItemId;
    }

    override get itemName() {
        return armourPiece("chestplate", this).itemName;
    }

    override get inventoryImage() {
        return armourPiece("chestplate", this).inventoryImage;
    }

    override get weight() {
        return 4;
    }
}

export class CrystalLegs extends Legs {
    constructor(
        readonly tier: Tier,
        readonly corrupted: boolean,
    ) {
        super();
        this.bonuses = armourPiece("platelegs", this).bonuses;
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
    }

    override get cacheItemId() {
        return armourPiece("platelegs", this).cacheItemId;
    }

    override get itemName() {
        return armourPiece("platelegs", this).itemName;
    }

    override get inventoryImage() {
        return armourPiece("platelegs", this).inventoryImage;
    }

    override get weight() {
        return 2;
    }
}

/** The armour tier (1-3) of a worn item, 0 for anything that isn't crystal armour. */
export function armourTier(item: unknown): number {
    return item instanceof CrystalHelm || item instanceof CrystalBody || item instanceof CrystalLegs ? item.tier : 0;
}

/** Paddlefish: 20 hitpoints, eaten like any fish. */
export class Paddlefish extends Food {
    healAmount = 20;

    override get cacheItemId() {
        return gv("obj.gauntlet_food");
    }

    override get itemName(): ItemName {
        return "Paddlefish" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.gauntlet_food");
    }
}

/** Crystal paddlefish: 16 hitpoints, eaten straight after a paddlefish like a karambwan. */
export class CrystalPaddlefish extends Karambwan {
    healAmount = 16;

    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
    }

    override get cacheItemId() {
        return gv("obj.gauntlet_combo_food");
    }

    override get itemName(): ItemName {
        return "Crystal paddlefish" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.gauntlet_combo_food");
    }
}

/** The Corrupted Gauntlet's crystal paddlefish. */
export class CorruptedPaddlefish extends CrystalPaddlefish {
    override get cacheItemId() {
        return gv("obj.gauntlet_combo_food_hm");
    }

    override get itemName(): ItemName {
        return "Corrupted paddlefish" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.gauntlet_combo_food_hm");
    }
}

const EGNIOL_DOSES: Gameval[] = ["obj.gauntlet_potion_1", "obj.gauntlet_potion_2", "obj.gauntlet_potion_3", "obj.gauntlet_potion_4"];
/** A stamina potion's effect, in ticks. */
const STAMINA_TICKS = 200;
const RUN_RESTORE = 4000;

/** Egniol potion: floor(prayer / 4) + 7 prayer, 40% run energy, and a stamina potion's effect (wiki). */
export class EgniolPotion extends Potion {
    constructor(doses = 4) {
        super();
        this.doses = doses;
        this.updateInventorySprite();
    }

    static prayerRestore(level: number): number {
        return Math.floor(level / 4) + 7;
    }

    override get cacheItemId() {
        return gv(EGNIOL_DOSES[Math.max(1, this.doses ?? 4) - 1]);
    }

    override get itemName(): ItemName {
        return "Egniol potion" as ItemName;
    }

    override get inventoryImage() {
        return icon(EGNIOL_DOSES[Math.max(1, this.doses ?? 4) - 1]);
    }

    override updateInventorySprite() {
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
    }

    override drink(player: Player) {
        super.drink(player);
        const level = player.stats.prayer ?? 99;
        player.currentStats.prayer = Math.min(level, (player.currentStats.prayer ?? 0) + EgniolPotion.prayerRestore(level));
        player.currentStats.run = Math.min(10000, player.currentStats.run + RUN_RESTORE);
        player.effects.stamina = STAMINA_TICKS;
    }
}

type Variant = new (tier: Tier, corrupted: boolean) => Item;

/** The engine builds loadout items with `new Type()`, so each tier and mode needs a class of its own. */
const variant = (Base: Variant, tier: Tier, corrupted: boolean): Item =>
    new (class extends Base {
        constructor() {
            super(tier, corrupted);
        }
    })();

/** Every Gauntlet item loadouts can name, normal and Corrupted. */
void loadLoadoutRegistry().then((registry) => {
    for (const corrupted of [false, true])
        for (const tier of TIERS) {
            registry.set(gv(objOf("melee", tier, corrupted)), variant(CrystalHalberd, tier, corrupted));
            registry.set(gv(objOf("ranged", tier, corrupted)), variant(CrystalBow, tier, corrupted));
            registry.set(gv(objOf("magic", tier, corrupted)), variant(CrystalStaff, tier, corrupted));
            registry.set(gv(objOf("helmet", tier, corrupted)), variant(CrystalHelm, tier, corrupted));
            registry.set(gv(objOf("chestplate", tier, corrupted)), variant(CrystalBody, tier, corrupted));
            registry.set(gv(objOf("platelegs", tier, corrupted)), variant(CrystalLegs, tier, corrupted));
        }
    registry.set(gv("obj.gauntlet_food"), new Paddlefish());
    registry.set(gv("obj.gauntlet_combo_food"), new CrystalPaddlefish());
    registry.set(gv("obj.gauntlet_combo_food_hm"), new CorruptedPaddlefish());
    for (let doses = 1; doses <= 4; doses++) {
        const Dosed = class extends EgniolPotion {
            constructor() {
                super(doses);
            }
        };
        registry.set(gv(EGNIOL_DOSES[doses - 1]), new Dosed());
    }
});
