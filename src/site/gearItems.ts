import {
    Ammo,
    AmmoType,
    AttackStyle,
    AttackStylesController,
    AttackStyleTypes,
    BastionPotion,
    Cape,
    Chest,
    Equipment,
    EquipmentTypes,
    Feet,
    Food,
    Gloves,
    Helmet,
    ImageLoader,
    Item,
    ItemName,
    Karambwan,
    Legs,
    MagicWeapon,
    MeleeWeapon,
    Necklace,
    Offhand,
    PlayerAnimationIndices,
    Potion,
    PoweredStaff,
    Projectile,
    Random,
    RangedWeapon,
    Ring,
    SuperCombatPotion,
    Settings,
    SuperRestore,
    Weapon,
    XpDrop,
    loadLoadoutRegistry,
} from "osrs-sdk";
import type { AttackBonuses, Player, ProjectileOptions, Unit, UnitBonuses } from "osrs-sdk";
import { gv } from "../assets";
import { PLAYER_POISON } from "../cox/sdk/FxBridge";
import { chat } from "../app/chat";
import { AMMOLESS_BOWS, DEMONBANE, DRAGONBANE, POWERED, styleOf } from "../core/dps";
import { anglerfishHeal, fangDamage, fangHitChance } from "../core/gear";
import { POUCH_CAPACITY } from "../core/runes";
import { XpGain, magicXp } from "../core/xpDrops";
import { armourPiercing, bloodForfeit } from "../core/specials";
import { Element, FIRE_SURGE, Surge, Weakness, autocastSurge, elementalAttackRoll, elementalMaxHit, surgeMaxHit, weaknessOf } from "../core/weakness";
import { activeStrike } from "./specials";
import { SURGE_SPOTS } from "../core/playerSpots";
import { defaultButton, MeleeCategory, MeleeType, meleeCategory, MELEE_STYLES, StyleButton, StyleKind, styleLevels } from "../core/weaponStyles";
import { GEAR_ITEMS, GearItem } from "../generated/gear-items";
import { iconOf } from "./gearCatalog";
import { GEAR_SEQS, GearLook, LOOKS } from "./gearLooks";
import { Pouch, pouchRunesFor, pouchView } from "./runePouch";

/**
 * Engine items for every gear-setup item the engine has no class of its own for, built from the cache
 * stats `npm run gen` resolved (src/generated/gear-items.ts). Armour carries its bonuses; weapons swing,
 * shoot or cast by kind (melee by their best bonus, crossbows with bolt effects, powered staves with their
 * own max hit formula, other staves and wands autocast Fire Surge, or the Surge of the target's elemental weakness); potions and food act like the engine's
 * nearest item. Special attacks come from src/site/specials.ts; most passives are not modelled. A class a boss registers for the
 * same id (the engine's own, RaidItems, a boss's items) wins over these.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ctor<T> = new (...args: any[]) => T;

const nameOf = (item: GearItem) => item.name.toLowerCase();

/** Engine bonuses from an item's cache stats (attack/defence are stab, slash, crush, magic, ranged). */
function bonusesOf(item: GearItem): UnitBonuses {
    const [stab, slash, crush, magic, range] = item.attack;
    const [dStab, dSlash, dCrush, dMagic, dRange] = item.defence;
    return {
        attack: { stab, slash, crush, magic, range },
        defence: { stab: dStab, slash: dSlash, crush: dCrush, magic: dMagic, range: dRange },
        other: { meleeStrength: item.meleeStrength, rangedStrength: item.rangedStrength, magicDamage: item.magicDamage, prayer: item.prayer },
        targetSpecific: { undead: 0, slayer: 0 },
    };
}

/** The cache item's id, name and icon ([icon] picks one by state, e.g. a potion's doses) on [Base]. */
function cached<T extends Ctor<Item>>(Base: T, item: GearItem, icon: (self: Item) => string = () => iconOf(item.id)) {
    return class extends Base {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        constructor(...args: any[]) {
            super(...args);
            this.inventorySprite ??= ImageLoader.createImage(icon(this));
        }

        override get cacheItemId() {
            return item.id;
        }

        override get itemName() {
            return (item.doses ? item.name.replace(/\(\d\)$/, "") : item.name) as ItemName;
        }

        override get inventoryImage() {
            return icon(this);
        }

        override get weight() {
            return 0;
        }
    };
}

/** Targets that count as draconic for dragonbane weapons: a mob says so with `isDragon`. */
export const isDragon = (unit: Unit) => (unit as Unit & { isDragon?: boolean }).isDragon === true;

/** Targets that count as demons for demonbane weapons: a mob says so with `isDemon`. */
export const isDemon = (unit: Unit) => (unit as Unit & { isDemon?: boolean }).isDemon === true;

/** How much of a demonbane boost a demon takes: 1 unless it says otherwise (Duke Sucellus: 0.7, wiki). */
export const demonbaneShare = (unit: Unit) => (unit as Unit & { demonbaneShare?: number }).demonbaneShare ?? 1;

interface Bane {
    accuracy: number;
    damage: number;
    applies: (to: Unit) => boolean;
    share: (to: Unit) => number;
}

const baneOf = (item: GearItem): Bane | undefined => {
    const dragon = DRAGONBANE[nameOf(item)];
    if (dragon) return { ...dragon, applies: isDragon, share: () => 1 };
    const demon = DEMONBANE[nameOf(item)];
    return demon && { ...demon, applies: isDemon, share: demonbaneShare };
};

/** A bane weapon's multiplier against [to]: its whole boost, or the share a partly vulnerable demon takes. */
const baneMultiplier = (bane: Bane | undefined, to: Unit, kind: "accuracy" | "damage") =>
    bane?.applies(to) ? 1 + (bane[kind] - 1) * bane.share(to) : 1;

/** Mining level a pickaxe needs; the Guardians' damage reads it. */
export const PICKAXE_LEVELS: Record<string, number> = {
    "bronze pickaxe": 1,
    "iron pickaxe": 1,
    "steel pickaxe": 6,
    "black pickaxe": 11,
    "mithril pickaxe": 21,
    "adamant pickaxe": 31,
    "rune pickaxe": 41,
    "dragon pickaxe": 61,
    "infernal pickaxe": 61,
    "3rd age pickaxe": 61,
    "crystal pickaxe": 71,
};

const weaknessCache = new Map<string, Weakness | undefined>();
/** The wiki's elemental weakness of [unit], by its in-game name; none for players. */
function weaknessOfUnit(unit: Unit): Weakness | undefined {
    const name = typeof unit.mobName === "function" ? unit.mobName() : "";
    if (!name) return undefined;
    if (!weaknessCache.has(name)) weaknessCache.set(name, weaknessOf(name));
    return weaknessCache.get(name);
}

const inToa = () => document.body?.dataset.sim === "toa";

const lookOf = (item: GearItem, fallback: GearLook): GearLook => LOOKS.find(([pattern]) => pattern.test(nameOf(item)))?.[1] ?? fallback;
const animationOf = (look: GearLook) => (look === "claws" ? PlayerAnimationIndices.DragonClawsAttack : gv(GEAR_SEQS[look]));

const ammoNames = (pattern: RegExp, engine: ItemName[]) => [
    ...engine,
    ...Object.values(GEAR_ITEMS)
        .filter((item) => item.slot === 13 && pattern.test(nameOf(item)))
        .map((item) => item.name as ItemName),
];
const BOLTS = ammoNames(/bolts/, [ItemName.RUBY_BOLTS_E, ItemName.DIAMOND_BOLTS_E]);
const ARROWS = ammoNames(/arrow/, [ItemName.DRAGON_ARROWS]);

/** The engine's category for each melee category; it keys the style the player last picked. */
const ENGINE_CATEGORY: Record<MeleeCategory, AttackStyleTypes> = {
    "2h sword": AttackStyleTypes.TWOHANDSWORD,
    axe: AttackStyleTypes.AXE,
    blunt: AttackStyleTypes.BLUNT,
    bludgeon: AttackStyleTypes.BLUDGEON,
    claw: AttackStyleTypes.CLAW,
    partisan: AttackStyleTypes.SPEAR,
    pickaxe: AttackStyleTypes.PICKAXE,
    polearm: AttackStyleTypes.POLEARM,
    scythe: AttackStyleTypes.SCYTHE,
    "slash sword": AttackStyleTypes.SLASHSWORD,
    spear: AttackStyleTypes.SPEAR,
    spiked: AttackStyleTypes.SPIKEDWEAPON,
    "stab sword": AttackStyleTypes.STABSWORD,
    whip: AttackStyleTypes.WHIP,
    staff: AttackStyleTypes.STAFF,
    "bladed staff": AttackStyleTypes.BLADEDSTAFF,
    unarmed: AttackStyleTypes.UNARMED,
};

/** An engine style that drops [kind]'s xp for any melee weapon. */
const XP_STYLE: Record<StyleKind, AttackStyle> = {
    accurate: AttackStyle.ACCURATE,
    aggressive: AttackStyle.AGGRESSIVESLASH,
    controlled: AttackStyle.CONTROLLED,
    defensive: AttackStyle.DEFENSIVE,
};

const SPARE_STYLES = [
    AttackStyle.ACCURATE,
    AttackStyle.AGGRESSIVESLASH,
    AttackStyle.AGGRESSIVECRUSH,
    AttackStyle.STAB,
    AttackStyle.CONTROLLED,
    AttackStyle.DEFENSIVE,
    AttackStyle.REAP,
];

/** One distinct engine style per button (the engine tells buttons apart by style), the closest one where it is free. */
function engineStyles(buttons: StyleButton[]): AttackStyle[] {
    const closest = ({ kind, type }: StyleButton) =>
        kind === "accurate" ? AttackStyle.ACCURATE
        : kind === "defensive" ? AttackStyle.DEFENSIVE
        : kind === "controlled" ? AttackStyle.CONTROLLED
        : type === "slash" ? AttackStyle.AGGRESSIVESLASH
        : type === "crush" ? AttackStyle.AGGRESSIVECRUSH
        : AttackStyle.STAB;
    const taken: AttackStyle[] = [];
    for (const button of buttons) {
        const style = closest(button);
        taken.push(taken.includes(style) ? SPARE_STYLES.find((spare) => !taken.includes(spare))! : style);
    }
    return taken;
}

function meleeClass(item: GearItem) {
    const [stab, slash, crush] = item.attack;
    const type: MeleeType = stab >= slash && stab >= crush ? "stab" : slash >= crush ? "slash" : "crush";
    const look = lookOf(item, type);
    const category = meleeCategory(nameOf(item), type);
    const buttons = MELEE_STYLES[category];
    const styles = engineStyles(buttons);
    const startStyle = styles[defaultButton(buttons, type)];
    const bane = baneOf(item);
    const fang = nameOf(item) === "osmumten's fang";
    const pickaxeLevel = PICKAXE_LEVELS[nameOf(item)];
    return class GearMeleeWeapon extends cached(MeleeWeapon, item) {
        constructor() {
            super();
            this.bonuses = bonusesOf(item);
        }

        get pickaxeLevel(): number | undefined {
            return pickaxeLevel;
        }

        override attackStyles() {
            return styles;
        }

        override attackStyleCategory() {
            return ENGINE_CATEGORY[category];
        }

        override defaultStyle() {
            return startStyle;
        }

        override attackStyleName(style: AttackStyle) {
            return this.button(style).name;
        }

        /** The button [style] stands for; a style left over from another weapon reads as this one's start. */
        button(style: AttackStyle = this.attackStyle()): StyleButton {
            return buttons[styles.indexOf(style)] ?? buttons[styles.indexOf(startStyle)];
        }

        /** No icons of its own: borrow the sword's (or the axe's smash) for what the button hits with. */
        override attackStyleImage(style: AttackStyle) {
            const { type, kind } = this.button(style);
            const like =
                kind === "defensive" ? AttackStyle.DEFENSIVE
                : type === "stab" ? AttackStyle.STAB
                : type === "crush" ? AttackStyle.AGGRESSIVECRUSH
                : kind === "accurate" ? AttackStyle.ACCURATE
                : AttackStyle.AGGRESSIVESLASH;
            return AttackStylesController.styleImage(AttackStyleTypes.SLASHSWORD, like);
        }

        override styleStrengthBonus() {
            return styleLevels(this.button().kind).strength;
        }

        /** Xp by the button's style, not the engine style standing in for it (a stab Lunge is aggressive, a bludgeon's Pummel too). */
        override grantXp(from: Unit, to: Unit) {
            if (!from.isPlayer || this.damage <= 0) return;
            AttackStylesController.controller
                .getWeaponXpDrops(XP_STYLE[this.button().kind], this.damage, to.xpBonusMultiplier, this.attackStyleCategory())
                .forEach((drop) => from.grantXp(drop));
        }

        override get isTwoHander() {
            return item.twoHanded;
        }

        override get attackRange() {
            return item.range ?? 1;
        }

        override get attackSpeed() {
            return item.speed ?? 4;
        }

        override get attackAnimationId() {
            return animationOf(look);
        }

        override attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}) {
            const button = this.button();
            const styleBonus = styleLevels(button.kind).attack;
            return super.attack(from, to, { ...bonuses, attackStyle: bonuses.attackStyle ?? button.type, styleBonus: bonuses.styleBonus ?? styleBonus }, options);
        }

        override _attackRoll(from: Unit, to: Unit, bonuses: AttackBonuses) {
            const roll = super._attackRoll(from, to, bonuses);
            return bane?.applies(to) ? Math.floor(roll * baneMultiplier(bane, to, "accuracy")) : roll;
        }

        override _maxHit(from: Unit, to: Unit, bonuses: AttackBonuses) {
            const max = super._maxHit(from, to, bonuses);
            return bane?.applies(to) ? Math.floor(max * baneMultiplier(bane, to, "damage")) : max;
        }

        /** The fang's stabs roll their attack twice (wiki), kept higher outside ToA, re-rolled on a miss inside it. */
        override _hitChance(from: Unit, to: Unit, bonuses: AttackBonuses) {
            if (!fang || bonuses.attackStyle !== "stab") return super._hitChance(from, to, bonuses);
            return fangHitChance(this._attackRoll(from, to, bonuses), this._defenceRoll(from, to, bonuses), inToa());
        }

        /** The fang's stabs land between 15% of its max hit and its max hit less 15% (wiki). */
        override _calculateHitDamage(from: Unit, to: Unit, bonuses: AttackBonuses) {
            if (!fang || bonuses.attackStyle !== "stab") return super._calculateHitDamage(from, to, bonuses);
            this.lastHitHit = true;
            return fangDamage(this._maxHit(from, to, bonuses), Random.get());
        }
    };
}

function rangedClass(item: GearItem) {
    const crossbow = /crossbow/.test(nameOf(item));
    const bow = !crossbow && /bow/.test(nameOf(item)) && !AMMOLESS_BOWS.includes(nameOf(item));
    const bane = baneOf(item);
    const zaryte = nameOf(item) === "zaryte crossbow";
    return class GearRangedWeapon extends cached(RangedWeapon, item) {
        constructor() {
            super();
            this.bonuses = bonusesOf(item);
        }

        override compatibleAmmo() {
            return crossbow ? BOLTS : bow ? ARROWS : [];
        }

        override attackStyles() {
            return [AttackStyle.ACCURATE, AttackStyle.RAPID, AttackStyle.LONGRANGE];
        }

        override attackStyleCategory() {
            return crossbow ? AttackStyleTypes.CROSSBOW : bow ? AttackStyleTypes.BOW : AttackStyleTypes.THROWN;
        }

        override defaultStyle() {
            return AttackStyle.RAPID;
        }

        override get isTwoHander() {
            return item.twoHanded;
        }

        override get attackRange() {
            return (item.range ?? 7) + (this.attackStyle() === AttackStyle.LONGRANGE ? 2 : 0);
        }

        override get attackSpeed() {
            return (item.speed ?? 5) - (this.attackStyle() === AttackStyle.RAPID ? 1 : 0);
        }

        override get attackAnimationId() {
            return animationOf(crossbow ? "crossbow" : "bow");
        }

        override attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}) {
            return super.attack(from, to, { ...bonuses, isAccurate: bonuses.isAccurate ?? this.attackStyle() === AttackStyle.ACCURATE }, options);
        }

        /** The engine caps a hit at 100; a Zaryte crossbow's ruby bolts reach 110. */
        override getMaxDamageCap(bonuses: AttackBonuses) {
            return zaryte ? 110 : super.getMaxDamageCap(bonuses);
        }

        override _accuracyMultiplier(from: Unit, to: Unit) {
            return baneMultiplier(bane, to, "accuracy");
        }

        override _damageMultiplier(from: Unit, to: Unit) {
            return baneMultiplier(bane, to, "damage");
        }

        /**
         * Enchanted ruby and diamond bolts (wiki): Blood Forfeit and Armour Piercing, stronger from a Zaryte
         * crossbow. A Zaryte special (Evoke) makes the effect certain once its accuracy roll lands; a dragon
         * crossbow special (Annihilate) never lets it fire.
         */
        override rollDamage(from: Unit, to: Unit, bonuses: AttackBonuses) {
            const ammo = from.equipment.ammo;
            if ((crossbow || bow) && (!ammo || !this.compatibleAmmo().includes(ammo.itemName))) {
                this.damage = -1;
                return;
            }
            const bolt = crossbow ? String(ammo?.itemName ?? "").toLowerCase() : "";
            const ruby = bolt.startsWith("ruby") && bolt.endsWith("(e)");
            const diamond = bolt.startsWith("diamond") && bolt.endsWith("(e)");
            const bolts = activeStrike(this)?.bolts;
            const procs = (chance: number) => (bolts === "always" ? Random.get() <= this._hitChance(from, to, bonuses) : bolts !== "never" && Random.get() < chance);
            const ownHit = Math.floor(from.currentStats.hitpoint * 0.1);
            const rubyReady = ruby && from.currentStats.hitpoint - ownHit > 0;
            if (rubyReady && procs(0.066)) {
                this.lastHitHit = true;
                this.damage = bloodForfeit(to.currentStats.hitpoint, zaryte);
                from.addProjectile(new Projectile(this, ownHit, from, from, "rubyboltspec", { reduceDelay: 15 }));
            } else if (diamond && procs(0.11)) {
                this.lastHitHit = true;
                const boosted = { ...bonuses, overallMultiplier: (bonuses.overallMultiplier ?? 1) * armourPiercing(zaryte) };
                this.damageRoll = this._calculateHitDamage(from, to, boosted);
                this.damage = Math.min(this.damageRoll, to.currentStats.hitpoint);
            } else if (bolts === "always" && (rubyReady || diamond)) {
                this.lastHitHit = false;
                this.damageRoll = 0;
                this.damage = 0;
            } else {
                super.rollDamage(from, to, bonuses);
            }
        }
    };
}

function poweredClass(item: GearItem, maxHit: (magic: number) => number) {
    return class GearPoweredStaff extends cached(PoweredStaff as unknown as Ctor<PoweredStaff>, item) {
        constructor() {
            super({ visuals: { color: "#3fa7ff" } });
            this.bonuses = bonusesOf(item);
        }

        protected override get baseAttackRange() {
            return item.range ?? 7;
        }

        override get attackSpeed() {
            return item.speed ?? 4;
        }

        override get isTwoHander() {
            return item.twoHanded;
        }

        override get attackAnimationId() {
            return animationOf("staff");
        }

        protected override poweredSpellMaxHit(magicLevel: number) {
            return maxHit(magicLevel);
        }
    };
}

function grant(from: Unit, gains: readonly XpGain[], damage: number) {
    for (const { skill, xp } of gains) from.grantXp(new XpDrop(skill, xp, damage));
}

/**
 * Every powered staff (the sim's, the engine's Shadow and Eye of Ayak, the Gauntlet and Zulrah ones): no base xp,
 * and defensive (longrange) casting splits 1.33 Magic and 1 Defence a damage (wiki); the engine gave 2 and 2.
 */
PoweredStaff.prototype.grantXp = function (this: PoweredStaff, from: Unit, to: Unit) {
    if (!from.isPlayer || this.damage <= 0) return;
    grant(from, magicXp(this.damage, 0, this.attackStyle() === AttackStyle.LONGRANGE, to.xpBonusMultiplier), this.damage);
};

/**
 * Staves that autocast Dark Demonbane at demons (Arceuus spellbook, wiki): base max hit 30, and with Mark of
 * Darkness up, as the wiki's setups keep it, a purging staff makes the demonbane bonus +80% accuracy and +50% damage,
 * scaled by how vulnerable the demon is (Yama 120%, void flares 200%). Surges at anything else.
 */
const DARK_DEMONBANE_STAVES = new Set(["purging staff"]);
const DARK_DEMONBANE = { maxHit: 30, accuracy: 0.8, damage: 0.5, xp: 43.5 };

function spellClass(item: GearItem) {
    const bane = baneOf(item);
    const look = lookOf(item, "staff");
    return class GearAutocastWeapon extends cached(MagicWeapon, item) {
        constructor() {
            super({ visuals: { color: "#ff7a1f" } });
            this.bonuses = bonusesOf(item);
        }

        override attackStyles() {
            return [AttackStyle.AUTOCAST];
        }

        override attackStyleCategory() {
            return AttackStyleTypes.STAFF;
        }

        override defaultStyle() {
            return AttackStyle.AUTOCAST;
        }

        override get isTwoHander() {
            return item.twoHanded;
        }

        override get attackRange() {
            return 10;
        }

        override get attackSpeed() {
            return 5;
        }

        override get attackAnimationId() {
            return animationOf(look === "wand" ? "wand" : "staff");
        }

        /** The Surge being cast: Fire Surge, or the one of the target's weakness, as a player sets autocast. */
        private surge: Surge = FIRE_SURGE;
        /** Dark Demonbane under Mark of Darkness instead, from a purging staff at a demon. */
        private demonbane = false;

        override attack(from: Unit, to: Unit, bonuses: AttackBonuses = {}, options: ProjectileOptions = {}) {
            this.demonbane = DARK_DEMONBANE_STAVES.has(nameOf(item)) && isDemon(to);
            if (this.demonbane) {
                const hit = { ...options, visuals: { ...options.visuals, hidden: true } };
                const done = super.attack(from, to, { ...bonuses, attackStyle: "magic", magicBaseSpellDamage: DARK_DEMONBANE.maxHit }, hit);
                if (done) {
                    from.addSpotAnim({ id: gv("spotanim.dark_demonbane_cast_spotanim"), channel: "cast" });
                    const flight = this.calculateHitDelay(Math.max(1, Math.round(Math.hypot(to.location.x - from.location.x, to.location.y - from.location.y))));
                    to.addSpotAnim({ id: gv("spotanim.dark_demonbane_hit_spotanim"), channel: "demonbane-hit", delay: flight * Math.max(1, Math.round(Settings.tickMs / 20)) });
                }
                return done;
            }
            this.surge = autocastSurge(weaknessOfUnit(to));
            const cast = { ...options, visuals: { ...options.visuals, spotAnim: { id: gv(SURGE_SPOTS[this.surge.element]) } } };
            const max = surgeMaxHit(from.stats.magic);
            return super.attack(from, to, { ...bonuses, attackStyle: "magic", magicBaseSpellDamage: max }, cast);
        }

        /** The spell's base xp, splash or not, then 2 Magic xp a damage (wiki). */
        override grantXp(from: Unit, to: Unit) {
            if (!from.isPlayer) return;
            const base = this.demonbane ? DARK_DEMONBANE.xp : this.surge.xp;
            grant(from, magicXp(Math.max(0, this.damage), base, false, to.xpBonusMultiplier), Math.max(0, this.damage));
        }

        override _attackRoll(from: Unit, to: Unit, bonuses: AttackBonuses) {
            let roll = super._attackRoll(from, to, bonuses);
            if (this.demonbane) return Math.floor(roll * (1 + DARK_DEMONBANE.accuracy * demonbaneShare(to)));
            if (bane?.applies(to)) roll = Math.floor(roll * baneMultiplier(bane, to, "accuracy"));
            const base = this._magicLevel(from, to, bonuses) * (this._equipmentBonus(from, to, bonuses) + 64);
            return elementalAttackRoll(roll, base, weaknessOfUnit(to), this.surge.element);
        }

        override _maxHit(from: Unit, to: Unit, bonuses: AttackBonuses) {
            let max = super._maxHit(from, to, bonuses);
            if (this.demonbane) return Math.floor(max * (1 + DARK_DEMONBANE.damage * demonbaneShare(to)));
            if (bane?.applies(to)) max = Math.floor(max * baneMultiplier(bane, to, "damage"));
            return elementalMaxHit(max, bonuses.magicBaseSpellDamage ?? 0, weaknessOfUnit(to), this.surge.element);
        }
    };
}

function weaponClass(item: GearItem): Ctor<Item> {
    const powered = POWERED[nameOf(item)];
    if (powered) return poweredClass(item, powered);
    const style = styleOf(item);
    return style === "magic" ? spellClass(item) : style === "ranged" ? rangedClass(item) : meleeClass(item);
}

function ammoClass(item: GearItem): Ctor<Item> {
    const blessing = /blessing/.test(nameOf(item));
    return class GearAmmo extends cached(Ammo, item) {
        constructor() {
            super();
            this.bonuses = bonusesOf(item);
        }

        override ammoType() {
            return blessing ? AmmoType.BLESSING : AmmoType.AMMO;
        }
    };
}

/** Cache wear position to the engine's equipment class. */
const SLOT_CLASSES: Record<number, Ctor<Item>> = { 0: Helmet, 1: Cape, 2: Necklace, 4: Chest, 5: Offhand, 7: Legs, 9: Gloves, 10: Feet, 12: Ring };

function gearClass(item: GearItem): Ctor<Item> {
    const Base = SLOT_CLASSES[item.slot ?? -1];
    return class GearEquipment extends cached(Base, item) {
        constructor() {
            super();
            (this as unknown as { bonuses: UnitBonuses }).bonuses = bonusesOf(item);
        }
    };
}

const boost = (player: Player, skill: "attack" | "strength" | "defence" | "range" | "magic", flat: number, percent: number) => {
    const most = player.stats[skill] + flat + Math.floor(player.stats[skill] * percent);
    player.currentStats[skill] = Math.min(most, Math.max(player.currentStats[skill], most));
};

/** Potions the engine has no item for, by their name without the dose. [Base] is the engine potion they act as. */
const POTIONS: Record<string, { Base: Ctor<Potion>; drink?: (player: Player) => void }> = {
    "sanfew serum": { Base: SuperRestore, drink: (player) => PLAYER_POISON.get(player)?.cure(0) },
    // Venom immunity per dose (wiki): 36-54 s, 3 min, ~6.3 min.
    "anti-venom": { Base: Potion, drink: (player) => PLAYER_POISON.get(player)?.cure(75) },
    "anti-venom+": { Base: Potion, drink: (player) => PLAYER_POISON.get(player)?.cure(300) },
    "extended anti-venom+": { Base: Potion, drink: (player) => PLAYER_POISON.get(player)?.cure(630) },
    "divine super combat potion": { Base: SuperCombatPotion },
    "divine bastion potion": { Base: BastionPotion },
    "ranging potion": { Base: Potion, drink: (player) => boost(player, "range", 4, 0.1) },
    "divine ranging potion": { Base: Potion, drink: (player) => boost(player, "range", 4, 0.1) },
    "magic potion": { Base: Potion, drink: (player) => boost(player, "magic", 4, 0) },
    "divine magic potion": { Base: Potion, drink: (player) => boost(player, "magic", 4, 0) },
    "super attack": { Base: Potion, drink: (player) => boost(player, "attack", 5, 0.15) },
    "super strength": { Base: Potion, drink: (player) => boost(player, "strength", 5, 0.15) },
    "super defence": { Base: Potion, drink: (player) => boost(player, "defence", 5, 0.15) },
    "prayer potion": {
        Base: Potion,
        drink: (player) => {
            const level = player.stats.prayer ?? 99;
            player.currentStats.prayer = Math.min(level, (player.currentStats.prayer ?? level) + 7 + Math.floor(level / 4));
        },
    },
};

function potionClass(item: GearItem): Ctor<Item> {
    const base = nameOf(item).replace(/\(\d\)$/, "");
    const kind = POTIONS[base] ?? { Base: Potion };
    if (!POTIONS[base]) console.warn(`Gear setups: ${item.name} drinks without an effect in the sim`);
    const icon = (doses: number) => iconOf(item.doses?.[Math.max(1, Math.min(4, doses)) - 1] ?? item.id);
    return class GearPotion extends cached(kind.Base, item, (self) => icon((self as Potion).doses ?? 4)) {
        constructor(doses = 4) {
            super(doses);
            this.doses = doses;
            this.updateInventorySprite();
        }

        override drink(player: Player) {
            super.drink(player);
            kind.drink?.(player);
        }

        override updateInventorySprite() {
            this.inventorySprite = this.doses > 0 ? ImageLoader.createImage(icon(this.doses)) : this.vial;
        }
    };
}

/** Hitpoints food heals (wiki); anglerfish (0 here) heals by Hitpoints level and past full. */
const FOOD: Record<string, number> = {
    shark: 20,
    "manta ray": 22,
    "dark crab": 22,
    "tuna potato": 22,
    "sea turtle": 21,
    "cooked karambwan": 18,
    marlin: 24,
    anglerfish: 0,
};

function foodClass(item: GearItem): Ctor<Item> {
    const name = nameOf(item);
    const angler = name === "anglerfish";
    return class GearFood extends cached(name === "cooked karambwan" ? Karambwan : Food, item) {
        override healAmount = FOOD[name];

        override eat(player: Player) {
            if (!angler) return super.eat(player);
            const level = player.stats.hitpoint;
            const heal = anglerfishHeal(level);
            player.interruptCombat();
            player.playAnimation(PlayerAnimationIndices.Eat, false);
            player.currentStats.hitpoint = Math.max(player.currentStats.hitpoint, Math.min(player.currentStats.hitpoint + heal, level + heal));
        }
    };
}

/** Lockpicks, loose runes and other things that only sit in the inventory. */
const inertClass = (item: GearItem): Ctor<Item> => class GearItemOnly extends cached(Item, item) {};

/** In-game examine texts (wiki). */
const POUCH_EXAMINE: Record<string, string> = {
    "rune pouch": "You can store runes in here.",
    "divine rune pouch": "A vessel used to store runes that's been imbued with the powers of Elidinis.",
};

/**
 * A rune pouch: left-click Open shows its runes over the game (src/site/RunePouchPanel.tsx). It starts
 * with the runes the chosen setup's pouch holds; spells that need runes pay from it (pouchOf).
 */
function pouchClass(item: GearItem): Ctor<Item> {
    return class GearRunePouch extends cached(Item, item) {
        readonly pouch = new Pouch(item.name, POUCH_CAPACITY[nameOf(item)], pouchRunesFor(Settings.loadout));
        override defaultAction = "Open";

        override get hasInventoryLeftClick() {
            return true;
        }

        override inventoryLeftClick() {
            pouchView.open(this.pouch);
        }

        override contextActions(player: Player) {
            return super.contextActions(player).map((option) =>
                option.text[0]?.text.startsWith("Examine") ? { ...option, action: () => chat.push(POUCH_EXAMINE[nameOf(item)]) } : option,
            );
        }
    };
}

function classOf(item: GearItem): Ctor<Item> {
    if (POUCH_CAPACITY[nameOf(item)]) return pouchClass(item);
    if (item.slot === 3) return weaponClass(item);
    if (item.slot === 13) return ammoClass(item);
    if (item.slot !== null && SLOT_CLASSES[item.slot]) return gearClass(item);
    if (item.doses) return potionClass(item);
    if (FOOD[nameOf(item)] !== undefined) return foodClass(item);
    return inertClass(item);
}

/** Ranged strength of the dragon arrows a quiver holds (wiki). */
const DRAGON_ARROW_STRENGTH = 60;

/**
 * A worn Dizana's quiver holds dragon arrows, as the wiki's setups assume: a weapon that fires them gets
 * their strength while the ammo slot holds something it can't fire (bolts, a blessing).
 */
function holdsArrows<T extends Ctor<Equipment>>(Base: T) {
    return class QuiverWithArrows extends Base {
        private emptyStrength?: number;

        override updateBonuses(gear: Item[]) {
            this.emptyStrength ??= this.bonuses.other.rangedStrength;
            this.bonuses.other.rangedStrength = this.emptyStrength;
            super.updateBonuses(gear);
            const equipment = gear.filter((item): item is Equipment => item instanceof Equipment);
            const weapon = equipment.find((item) => item.type === EquipmentTypes.WEAPON);
            const firesArrows = weapon instanceof RangedWeapon && weapon.compatibleAmmo().includes(ItemName.DRAGON_ARROWS);
            const ammo = equipment.find((item) => item.type === EquipmentTypes.AMMO);
            const loaded = ammo !== undefined && weapon instanceof Weapon && weapon.compatibleAmmo().includes(ammo.itemName);
            if (firesArrows && !loaded) this.bonuses.other.rangedStrength += DRAGON_ARROW_STRENGTH;
        }
    };
}

const QUIVERS = ["dizana's quiver", "blessed dizana's quiver"];

/** Registers every gear-setup item the engine doesn't already know; resolves once they can be used in loadouts. */
export const gearItemsReady = loadLoadoutRegistry().then((registry) => {
    for (const item of Object.values(GEAR_ITEMS)) {
        if (QUIVERS.includes(nameOf(item))) {
            const Base = (registry.get(item.id)?.constructor as Ctor<Equipment> | undefined) ?? (classOf(item) as Ctor<Equipment>);
            registry.set(item.id, new (holdsArrows(Base))());
        } else if (!registry.has(item.id)) {
            registry.set(item.id, new (classOf(item))());
        }
    }
    return registry;
});
