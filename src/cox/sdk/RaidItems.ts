import { AttackStyle, AttackStyleTypes, ImageLoader, Item, MeleeWeapon, Player, Potion, Unit, loadLoadoutRegistry } from "osrs-sdk";
import type { AttackBonuses, ItemName, ProjectileOptions } from "osrs-sdk";
import { gv } from "../../assets";
import type { Gameval } from "../../generated/gamevals";
import { chat } from "../../app/chat";
import { PLAYER_POISON } from "./FxBridge";

const AXE_ICON = `item-icons/${gv("obj.dragon_axe")}.png`;

/** A dragon axe, for felling the Muttadiles' meat tree. */
export class Axe extends Item {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(AXE_ICON);
    }

    override get itemName(): ItemName {
        return "Dragon axe" as ItemName;
    }

    override get cacheItemId() {
        return gv("obj.dragon_axe");
    }

    override get inventoryImage() {
        return AXE_ICON;
    }
}

/** Raid items loadouts can name; the engine already holds its registry, so this resolves at once. */
void loadLoadoutRegistry().then((registry) => registry.set(gv("obj.dragon_axe"), new Axe()));

const PICKAXE_ICON = `item-icons/${gv("obj.dragon_pickaxe")}.png`;
/** Mining requirement of a dragon pickaxe (the Guardians' damage formula reads it). */
export const DRAGON_PICKAXE_LEVEL = 61;

/**
 * A dragon pickaxe as a weapon (wiki bonuses): stabs with Spike/Impale/Block, crushes with Smash.
 * The engine has no pickaxe combat-tab icons, so the tab borrows the axe's.
 */
export class DragonPickaxe extends MeleeWeapon {
    constructor() {
        super();
        this.inventorySprite = ImageLoader.createImage(PICKAXE_ICON);
        this.bonuses = {
            attack: { stab: 38, slash: -2, crush: 32, magic: 0, range: 0 },
            defence: { stab: 0, slash: 1, crush: 0, magic: 0, range: 0 },
            other: { meleeStrength: 42, rangedStrength: 0, magicDamage: 0, prayer: 0 },
            targetSpecific: { undead: 0, slayer: 0 },
        };
    }

    override get cacheItemId() {
        return gv("obj.dragon_pickaxe");
    }

    override get itemName(): ItemName {
        return "Dragon pickaxe" as ItemName;
    }

    override get inventoryImage() {
        return PICKAXE_ICON;
    }

    override get weight() {
        return 2.4;
    }

    override attackStyles() {
        return [AttackStyle.ACCURATE, AttackStyle.STAB, AttackStyle.AGGRESSIVECRUSH, AttackStyle.DEFENSIVE];
    }

    override attackStyleCategory(): AttackStyleTypes {
        return AttackStyleTypes.AXE;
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
        return 5;
    }

    private get smashing() {
        return this.attackStyle() === AttackStyle.AGGRESSIVECRUSH;
    }

    override attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}) {
        return super.attack(from, to, { ...bonuses, attackStyle: bonuses.attackStyle ?? (this.smashing ? "crush" : "stab") }, options);
    }

    override get attackAnimationId() {
        return gv(this.smashing ? "seq.human_blunt_spike" : "seq.human_blunt_pound");
    }
}

void loadLoadoutRegistry().then((registry) => registry.set(gv("obj.dragon_pickaxe"), new DragonPickaxe()));

const ANTIVENOM_DOSES: Gameval[] = ["obj.antivenom_1", "obj.antivenom_2", "obj.antivenom_3", "obj.antivenom_4"];
const doseIcon = (doses: number) => `item-icons/${gv(ANTIVENOM_DOSES[doses - 1])}.png`;
/** Anti-venom+ keeps poison off for 15 minutes (wiki). */
const ANTIVENOM_IMMUNITY = 1500;

/** Anti-venom+: cures poison at once and stops new poison for fifteen minutes. */
export class AntiVenomPlus extends Potion {
    constructor(doses = 4) {
        super();
        this.doses = doses;
        this.updateInventorySprite();
    }

    override get cacheItemId() {
        return gv(ANTIVENOM_DOSES[Math.max(1, this.doses) - 1]);
    }

    override get itemName(): ItemName {
        return "Anti-venom+" as ItemName;
    }

    override get inventoryImage() {
        return doseIcon(Math.max(1, this.doses ?? 4));
    }

    override drink(player: Player) {
        super.drink(player);
        PLAYER_POISON.get(player)?.cure(ANTIVENOM_IMMUNITY);
        chat.push("You drink some of your anti-venom potion.");
    }

    override updateInventorySprite() {
        this.inventorySprite = this.doses > 0 ? ImageLoader.createImage(doseIcon(this.doses)) : this.vial;
    }
}

void loadLoadoutRegistry().then((registry) => registry.set(gv("obj.antivenom_4"), new AntiVenomPlus()));
