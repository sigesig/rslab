import { AncientsSpellbookControls, Ammo, AttackStyle, AttackStyleTypes, ImageLoader, MagicWeapon, Offhand, Player, Projectile, RangedWeapon, Random, Settings, Trainer, Unit, loadLoadoutRegistry } from "osrs-sdk";
import type { AttackBonuses, Item, ItemName, ProjectileOptions, UnitBonuses } from "osrs-sdk";
import { gv } from "../assets";
import type { Gameval } from "../generated/gamevals";

/** Gear the engine doesn't ship that the wiki's boss setups use: crossbows, bolts, a buckler and the shadow spells. */

const icon = (name: Gameval) => `item-icons/${gv(name)}.png`;
const CYCLES_PER_TICK = 30;

type Bonuses = Omit<UnitBonuses, "targetSpecific"> & { targetSpecific: { undead: number; slayer: number } };

function bonuses(attack: Partial<UnitBonuses["attack"]>, defence: Partial<UnitBonuses["defence"]>, other: Partial<UnitBonuses["other"]>): Bonuses {
    return {
        attack: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0, ...attack },
        defence: { stab: 0, slash: 0, crush: 0, magic: 0, range: 0, ...defence },
        other: { meleeStrength: 0, rangedStrength: 0, magicDamage: 0, prayer: 0, ...other },
        targetSpecific: { undead: 0, slayer: 0 },
    };
}

function register(item: Item) {
    void loadLoadoutRegistry().then((registry) => registry.set(item.cacheItemId as number, item));
}

export class RubyDragonBoltsE extends Ammo {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = bonuses({}, {}, { rangedStrength: 122 });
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

/** Ruby bolt effect (wiki, Kandarin hard diary assumed): 6.6%, a fifth of the target's hitpoints up to 100, a tenth of yours. */
const RUBY_PROC = 0.066;
const RUBY_SHARE = 0.2;
const RUBY_CAP = 100;
const RUBY_COST = 0.1;
const RUBY_AMMO: readonly string[] = ["Ruby dragon bolts (e)", "Ruby bolts (e)"];

interface CrossbowSpec {
    obj: Gameval;
    name: string;
    bonuses: Bonuses;
    range: number;
    bolt: Gameval;
}

/** A 6-tick crossbow (5 on rapid) that fires ruby bolts (e) of either kind, with their Blood Forfeit effect. */
class Crossbow extends RangedWeapon {
    private proc = false;

    /** A getter, not a field: the engine's constructor reads the item's name and icon before fields exist. */
    protected get spec(): CrossbowSpec {
        throw new Error("Crossbow without a spec");
    }

    constructor() {
        super();
        this.projectileOptions = { ...this.projectileOptions, visuals: { spotAnim: { id: gv(this.spec.bolt) } } };
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = this.spec.bonuses;
    }

    override get cacheItemId() {
        return gv(this.spec.obj);
    }

    override get itemName(): ItemName {
        return this.spec.name as ItemName;
    }

    override get inventoryImage() {
        return icon(this.spec.obj);
    }

    override get weight() {
        return 6;
    }

    override compatibleAmmo(): ItemName[] {
        return [...RUBY_AMMO, "Diamond bolts (e)"] as ItemName[];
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
        return this.attackStyle() === AttackStyle.LONGRANGE ? Math.min(10, this.spec.range + 2) : this.spec.range;
    }

    override get attackSpeed() {
        return this.attackStyle() === AttackStyle.RAPID ? 5 : 6;
    }

    override get attackAnimationId() {
        return gv("seq.xbows_human_fire_and_reload");
    }

    override rollDamage(from: Unit, to: Unit, bonuses: AttackBonuses) {
        this.proc = false;
        const ammo = from.equipment.ammo;
        if (!ammo || !this.compatibleAmmo().includes(ammo.itemName)) {
            this.damage = -1;
            return;
        }
        const hp = from.currentStats.hitpoint;
        if (RUBY_AMMO.includes(ammo.itemName) && Random.get() < RUBY_PROC && hp - Math.floor(hp * RUBY_COST) > 0) {
            this.proc = true;
            this.lastHitHit = true;
            this.damageRoll = this.damage = Math.min(RUBY_CAP, Math.floor(to.currentStats.hitpoint * RUBY_SHARE));
            from.addProjectile(new Projectile(this, Math.floor(hp * RUBY_COST), from, from, "typeless", { setDelay: 0, visuals: { hidden: true } }));
            return;
        }
        super.rollDamage(from, to, bonuses);
    }

    override registerProjectile(from: Unit, to: Unit, bonuses: AttackBonuses, options: ProjectileOptions = {}) {
        super.registerProjectile(from, to, bonuses, options);
        if (!this.proc) return;
        const distance = Math.max(0, Math.abs(from.location.x - to.location.x), Math.abs(from.location.y - to.location.y) - 1);
        to.addSpotAnim({ id: gv("spotanim.xbows_blood_sacrifice_spot_anim"), channel: "bolt", delay: this.calculateHitDelay(distance) * CYCLES_PER_TICK });
    }
}

/** Wiki: +110 ranged attack, +1 prayer, 8 tiles. */
export class ZaryteCrossbow extends Crossbow {
    protected override get spec(): CrossbowSpec {
        return ZCB;
    }
}
const ZCB: CrossbowSpec = {
    obj: "obj.zaryte_xbow",
    name: "Zaryte crossbow",
    bonuses: bonuses({ range: 110 }, { stab: 14, slash: 14, crush: 12, magic: 15, range: 16 }, { prayer: 1 }),
    range: 8,
    bolt: "spotanim.acb_crossbowbolt_travel",
};

/** Wiki: +100 ranged attack, +1 prayer, 8 tiles. */
export class ArmadylCrossbow extends Crossbow {
    protected override get spec(): CrossbowSpec {
        return ACB;
    }
}
const ACB: CrossbowSpec = { obj: "obj.acb", name: "Armadyl crossbow", bonuses: bonuses({ range: 100 }, {}, { prayer: 1 }), range: 8, bolt: "spotanim.acb_crossbowbolt_travel" };

/** Wiki: +94 ranged attack, 7 tiles. */
export class DragonCrossbow extends Crossbow {
    protected override get spec(): CrossbowSpec {
        return DCB;
    }
}
const DCB: CrossbowSpec = { obj: "obj.xbows_crossbow_dragon", name: "Dragon crossbow", bonuses: bonuses({ range: 94 }, {}, {}), range: 7, bolt: "spotanim.dragon_crossbowbolt_travel" };

/** Wiki: +18 ranged attack, +10 ranged strength, the best ranged shield. */
export class TwistedBuckler extends Offhand {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(this.inventoryImage);
        this.bonuses = bonuses({ stab: -7, slash: -8, crush: -7, magic: -10, range: 18 }, { stab: 22, slash: 24, crush: 22, magic: 26, range: 58 }, { rangedStrength: 10 });
    }

    override get cacheItemId() {
        return gv("obj.twisted_buckler");
    }

    override get itemName(): ItemName {
        return "Twisted buckler" as ItemName;
    }

    override get inventoryImage() {
        return icon("obj.twisted_buckler");
    }

    override get weight() {
        return 3;
    }
}

for (const item of [new RubyDragonBoltsE(), new ZaryteCrossbow(), new ArmadylCrossbow(), new DragonCrossbow(), new TwistedBuckler()]) register(item);

/** One of the four shadow spells; a cast that reaches its target (hit or splash) reports to [onShadowSpell]. */
export class ShadowSpell extends MagicWeapon {
    constructor(
        readonly spellName: string,
        private readonly maxHit: number,
        private readonly impact: Gameval,
        private readonly barrage: boolean,
        travel: Gameval | null,
    ) {
        super(travel ? { visuals: { spotAnim: { id: gv(travel) } } } : { visuals: { hidden: true } });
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
        return gv(this.barrage ? "seq.zaros_vertical_casting" : "seq.zaros_casting");
    }

    cast(from: Unit, to: Unit) {
        this.attack(from, to, { magicBaseSpellDamage: this.maxHit, attackStyle: "magic" });
    }

    override registerProjectile(from: Unit, to: Unit, bonuses: AttackBonuses, options: ProjectileOptions = {}) {
        super.registerProjectile(from, to, bonuses, options);
        const distance = Math.max(0, Math.abs(from.location.x - to.location.x), Math.abs(from.location.y - to.location.y) - 1);
        to.addSpotAnim({ id: gv(this.impact), channel: "spell", delay: this.calculateHitDelay(distance) * CYCLES_PER_TICK });
    }
}

/** Ancient spellbook hotspots of the engine's panel image (x, y of the 21x21 square, unscaled). */
const SHADOW_SPELLS: { make: () => ShadowSpell; x: number; y: number }[] = [
    { make: () => new ShadowSpell("Shadow Rush", 14, "spotanim.shadow_rush_impact", false, "spotanim.shadow_rush_travel"), x: 117, y: 14 },
    { make: () => new ShadowSpell("Shadow Burst", 18, "spotanim.shadow_burst_impact", false, null), x: 21, y: 85 },
    { make: () => new ShadowSpell("Shadow Blitz", 22, "spotanim.shadow_blitz_impact", false, "spotanim.shadow_blitz_travel"), x: 117, y: 121 },
    { make: () => new ShadowSpell("Shadow Barrage", 28, "spotanim.shadow_barrage_impact", true, null), x: 69, y: 194 },
];

let installed = false;

/** Lets the engine's ancient spellbook cast the shadow spells (it only knows Ice and Blood Barrage). */
export function installShadowSpells() {
    if (installed) return;
    installed = true;
    const proto = AncientsSpellbookControls.prototype;
    const click = proto.panelClickDown;
    const draw = proto.draw;
    proto.panelClickDown = function (this: AncientsSpellbookControls, x: number, y: number) {
        click.call(this, x, y);
        const sx = x / Settings.controlPanelScale;
        const sy = y / Settings.controlPanelScale;
        const spell = SHADOW_SPELLS.find((s) => sx >= s.x && sx <= s.x + 21 && sy >= s.y && sy <= s.y + 21);
        if (spell) Trainer.player.manualSpellCastSelection = spell.make();
    };
    proto.draw = function (this: AncientsSpellbookControls, context: CanvasRenderingContext2D, ctrl: never, x: number, y: number) {
        draw.call(this, context, ctrl, x, y);
        const selected = Trainer.player?.manualSpellCastSelection;
        if (!(selected instanceof ShadowSpell)) return;
        const spot = SHADOW_SPELLS.find((s) => s.make().spellName === selected.spellName);
        if (!spot) return;
        const scale = Settings.controlPanelScale;
        context.fillStyle = "#D1BB7773";
        context.fillRect(x + (spot.x - 1) * scale, y + (spot.y - 4) * scale, 21 * scale, 21 * scale);
    };
}

/** Whether [player] has a shadow spell selected or the last cast was one (for hit hooks). */
export const isShadowSpell = (weapon: unknown): weapon is ShadowSpell => weapon instanceof ShadowSpell;

export { Player };
