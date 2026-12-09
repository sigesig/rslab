import { Weakness, autocastSurge, elementalAttackRoll, elementalMaxHit, surgeMaxHit } from "./weakness.js";

/**
 * Damage per second of a gear setup against one target, by the OSRS wiki's formulas (Damage per second/Melee,
 * /Ranged, /Magic and the items' own pages). Levels are 99s; prayers and boosts are options. Pure: the
 * loadout builder runs it on every change, the tests pin it against hand-worked numbers.
 */

export type GearSlot = "head" | "cape" | "neck" | "ammo" | "weapon" | "body" | "shield" | "legs" | "hands" | "feet" | "ring";

/** An item's equipment stats; attack/defence are stab, slash, crush, magic, ranged (src/generated/gear-items.ts). */
export interface DpsItem {
    name: string;
    speed?: number;
    attack: number[];
    defence: number[];
    meleeStrength: number;
    rangedStrength: number;
    magicDamage: number;
    prayer: number;
}

export type TargetAttribute = "dragon" | "demon" | "undead" | "kalphite" | "xerician" | "spectral" | "fiery";

/** A monster's combat stats as its wiki infobox gives them. */
export interface DpsTarget {
    name: string;
    /** Wiki page and infobox version, e.g. "Vardorvis#Awakened". */
    source: string;
    hitpoints: number;
    defence: number;
    magic: number;
    magicAttack: number;
    size: number;
    bonuses: { stab: number; slash: number; crush: number; magic: number; light: number; standard: number; heavy: number };
    attributes?: TargetAttribute[];
    raid?: "cox" | "toa";
    /** Share of a demonbane boost the demon takes, when not all of it (Duke Sucellus: 0.7, wiki). */
    demonbaneShare?: number;
    /** Elemental weakness (wiki infobox): spells of this element gain severity% accuracy and max hit. */
    weakness?: Weakness;
    /** Hits above limit become low..high instead (Zulrah: above 50 hits 45-50, wiki). */
    damageCap?: { limit: number; low: number; high: number };
}

export type Stance = "accurate" | "aggressive" | "controlled" | "defensive" | "rapid" | "longrange" | "autocast";
export type MeleeType = "stab" | "slash" | "crush";
export type Prayer = "none" | "low" | "best";
export type Boost = "none" | "potion" | "heart" | "overload" | "salts";

export interface DpsOptions {
    stance?: Stance;
    meleeType?: MeleeType;
    prayer: Prayer;
    boost: Boost;
    onTask: boolean;
    /** Defence levels the target has lost (warhammer, godsword, ...). */
    defenceDrain: number;
}

export type CombatStyle = "melee" | "ranged" | "magic";

export interface DpsResult {
    style: CombatStyle;
    /** "Slash", "Rapid", "Fire Surge", ... */
    label: string;
    stances: Stance[];
    stance: Stance;
    meleeType?: MeleeType;
    /** Max hit of each hit an attack makes (one, or the scythe's three). */
    maxHits: number[];
    accuracy: number;
    attackRoll: number;
    defenceRoll: number;
    speedTicks: number;
    perAttack: number;
    dps: number;
    /** Seconds to take the target's hitpoints at this rate. */
    ttk: number;
    notes: string[];
}

export const LEVEL = 99;
const TICK = 0.6;

/** Dragonbane weapons (wiki): accuracy and damage against draconic targets. */
export const DRAGONBANE: Record<string, { accuracy: number; damage: number }> = {
    "dragon hunter lance": { accuracy: 1.2, damage: 1.2 },
    "dragon hunter crossbow": { accuracy: 1.3, damage: 1.25 },
    "dragon hunter wand": { accuracy: 1.75, damage: 1.4 },
};

/** Demonbane weapons (wiki, Demonbane weapons): accuracy and damage against demons. */
export const DEMONBANE: Record<string, { accuracy: number; damage: number }> = {
    silverlight: { accuracy: 1, damage: 1.6 },
    darklight: { accuracy: 1, damage: 1.6 },
    arclight: { accuracy: 1.7, damage: 1.7 },
    emberlight: { accuracy: 1.7, damage: 1.7 },
    "burning claws": { accuracy: 1.05, damage: 1.05 },
    "scorching bow": { accuracy: 1.3, damage: 1.3 },
};

/** Powered staves' built-in spell max hit by (boosted) Magic level (wiki). */
export const POWERED: Record<string, (magic: number) => number> = {
    "trident of the seas": (m) => Math.floor(m / 3) - 5,
    "trident of the swamp": (m) => Math.floor(m / 3) - 2,
    "sanguinesti staff": (m) => Math.floor(m / 3),
    "accursed sceptre": (m) => Math.floor(m / 3) - 6,
    "thammaron's sceptre": (m) => Math.floor(m / 3) - 8,
    "warped sceptre": (m) => Math.floor((8 * m + 96) / 37),
    "tumeken's shadow": (m) => Math.floor(m / 3) + 1,
    "eye of ayak": (m) => Math.floor(m / 3) - 6,
};

/** Sanguinesti staff: a fifth of its hits that land deal this much more (wiki DPS calculator). */
const SANG_BONUS = 8;

const capped = (damage: number, target: DpsTarget) =>
    target.damageCap && damage > target.damageCap.limit ? (target.damageCap.low + target.damageCap.high) / 2 : damage;


const lower = (item?: DpsItem) => item?.name.toLowerCase() ?? "";

/**
 * How [weapon] attacks; the sim's generic items use the same rule (src/site/gearItems.ts): powered staves
 * and staves, wands and sceptres with any magic bonus cast, otherwise the best bonus decides.
 */
export function styleOf(weapon?: DpsItem): CombatStyle {
    if (!weapon) return "melee";
    if (POWERED[lower(weapon)]) return "magic";
    const [stab, slash, crush, magic, range] = weapon.attack;
    if (magic > 0 && /staff|wand|sceptre|trident/.test(lower(weapon))) return "magic";
    if (magic > Math.max(stab, slash, crush, range)) return "magic";
    if (range > Math.max(stab, slash, crush)) return "ranged";
    return "melee";
}

/** The melee type a weapon swings with in the sim: its best attack bonus. */
export function bestMeleeType(weapon?: DpsItem): MeleeType {
    if (!weapon) return "crush";
    const [stab, slash, crush] = weapon.attack;
    return stab >= slash && stab >= crush ? "stab" : slash >= crush ? "slash" : "crush";
}

/** Melee weapons whose attack styles leave out some stances (wiki weapon categories). */
const MELEE_STANCES: [RegExp, Stance[]][] = [
    [/whip|tentacle/, ["accurate", "controlled", "defensive"]],
    [/lance|hasta|spear/, ["controlled", "defensive"]],
    [/bludgeon/, ["aggressive"]],
];

export function stancesOf(weapon: DpsItem | undefined): Stance[] {
    const style = styleOf(weapon);
    if (style === "melee") return MELEE_STANCES.find(([pattern]) => pattern.test(lower(weapon)))?.[1] ?? ["accurate", "aggressive", "controlled", "defensive"];
    if (style === "ranged") return ["accurate", "rapid", "longrange"];
    return POWERED[lower(weapon)] ? ["accurate", "longrange"] : ["autocast"];
}

const DEFAULT_STANCE: Record<CombatStyle, Stance> = { melee: "aggressive", ranged: "rapid", magic: "accurate" };

/** Stats summed over everything worn, as the equipment stats screen shows them. */
export function totals(worn: Partial<Record<GearSlot, DpsItem>>) {
    const items = Object.values(worn).filter((item): item is DpsItem => !!item);
    const sum = (of: (item: DpsItem) => number) => items.reduce((total, item) => total + of(item), 0);
    return {
        attack: [0, 1, 2, 3, 4].map((i) => sum((item) => item.attack[i] ?? 0)),
        defence: [0, 1, 2, 3, 4].map((i) => sum((item) => item.defence[i] ?? 0)),
        meleeStrength: sum((item) => item.meleeStrength),
        rangedStrength: sum((item) => item.rangedStrength),
        magicDamage: sum((item) => item.magicDamage),
        prayer: sum((item) => item.prayer),
    };
}

/** Wiki hit chance from an attack roll and a defence roll. */
export function hitChance(attack: number, defence: number): number {
    return attack > defence ? 1 - (defence + 2) / (2 * (attack + 1)) : attack / (2 * (defence + 1));
}

/** Hit chance when the attack is rolled twice and the higher roll kept (wiki: Osmumten's fang, outside ToA). */
export function fangHitChance(attack: number, defence: number): number {
    return attack > defence
        ? 1 - ((defence + 2) * (2 * defence + 3)) / ((attack + 1) * (attack + 1) * 6)
        : (attack * (4 * attack + 5)) / (6 * (attack + 1) * (defence + 1));
}

/** Average damage of an attack that lands with [chance] and rolls 0..[max] (wiki, Damage per second). */
export function averageHit(chance: number, max: number, cap?: DpsTarget["damageCap"]): number {
    if (max <= 0) return 0;
    if (!cap || max <= cap.limit) return chance * (max / 2 + 1 / (max + 1));
    const over = max - cap.limit;
    const below = (cap.limit * (cap.limit + 1)) / 2 + 1;
    return (chance * (below + over * ((cap.low + cap.high) / 2))) / (max + 1);
}

/** Visible level after a boost (wiki, Temporary skill boost). */
function boosted(skill: "attack" | "strength" | "ranged" | "magic", boost: Boost): number {
    const pct = (flat: number, percent: number) => LEVEL + flat + Math.floor(LEVEL * percent);
    switch (boost) {
        case "potion":
            return skill === "ranged" ? pct(4, 0.1) : skill === "magic" ? pct(4, 0) : pct(5, 0.15);
        case "heart":
            return skill === "magic" ? pct(1, 0.1) : LEVEL;
        case "overload":
            return pct(6, 0.16);
        case "salts":
            return pct(11, 0.16);
        default:
            return LEVEL;
    }
}

/** Prayer multipliers [accuracy, damage]: Piety/Rigour/Augury, or the 15% prayers. */
function prayerOf(style: CombatStyle, prayer: Prayer): [number, number] {
    if (prayer === "none") return [1, 1];
    if (style === "melee") return prayer === "best" ? [1.2, 1.23] : [1.15, 1.15];
    if (style === "ranged") return prayer === "best" ? [1.2, 1.23] : [1.15, 1.15];
    return prayer === "best" ? [1.25, 1] : [1.15, 1];
}

const has = (worn: Partial<Record<GearSlot, DpsItem>>, slot: GearSlot, ...names: string[]) => names.includes(lower(worn[slot]));

/** Which void set is worn: melee, ranged or magic (by helm), and whether it is elite. */
function voidSet(worn: Partial<Record<GearSlot, DpsItem>>): { style: CombatStyle; elite: boolean } | undefined {
    const top = has(worn, "body", "void knight top", "elite void top");
    const robe = has(worn, "legs", "void knight robe", "elite void robe");
    if (!top || !robe || !has(worn, "hands", "void knight gloves")) return undefined;
    const elite = has(worn, "body", "elite void top") && has(worn, "legs", "elite void robe");
    if (has(worn, "head", "void melee helm")) return { style: "melee", elite };
    if (has(worn, "head", "void ranger helm")) return { style: "ranged", elite };
    if (has(worn, "head", "void mage helm")) return { style: "magic", elite };
    return undefined;
}

/** Twisted bow accuracy and damage multipliers from the target's magic (wiki). */
export function twistedBow(target: DpsTarget): [number, number] {
    const magic = Math.min(target.raid === "cox" ? 350 : 250, Math.max(target.magic, target.magicAttack));
    const m = Math.trunc((magic * 3) / 10);
    const accuracy = Math.min(140, Math.max(0, 140 + Math.trunc((3 * magic - 10) / 100) - Math.trunc((m - 100) ** 2 / 100)));
    const damage = Math.min(250, Math.max(0, 250 + Math.trunc((3 * magic - 14) / 100) - Math.trunc((m - 140) ** 2 / 100)));
    return [accuracy / 100, damage / 100];
}

/** Ammo a weapon fires, by name: bows arrows, crossbows bolts, ballistae javelins, the atlatl darts. */
function firesAmmo(weapon: string, ammo: string): boolean {
    if (/crossbow/.test(weapon)) return /bolts/.test(ammo);
    if (/ballista/.test(weapon)) return /javelin/.test(ammo);
    if (/atlatl/.test(weapon)) return /atlatl dart/.test(ammo);
    if (/bow/.test(weapon)) return /arrow/.test(ammo);
    return false;
}

/** Bows that make their own arrows. */
export const AMMOLESS_BOWS = ["bow of faerdhinen", "crystal bow"];

const usesAmmo = (weapon: string) => /bow|ballista|atlatl/.test(weapon) && !AMMOLESS_BOWS.includes(weapon);

/** Ranged strength of what the blowpipe is loaded with in the sim (dragon darts) and a quiver's arrows. */
const DRAGON_DART_STRENGTH = 35;
const DRAGON_ARROW_STRENGTH = 60;

export function dps(worn: Partial<Record<GearSlot, DpsItem>>, target: DpsTarget, options: DpsOptions): DpsResult {
    const weapon = worn.weapon;
    const weaponName = lower(weapon);
    const style = styleOf(weapon);
    const stances = stancesOf(weapon);
    const stance = options.stance && stances.includes(options.stance) ? options.stance : stances.includes(DEFAULT_STANCE[style]) ? DEFAULT_STANCE[style] : stances[0];
    const stats = totals(worn);
    const attrs = new Set(target.attributes ?? []);
    const notes: string[] = [];
    const [prayAcc, prayDmg] = prayerOf(style, options.prayer);
    const voids = voidSet(worn);
    const salve = has(worn, "neck", "salve amulet(ei)", "salve amulet (ei)") && attrs.has("undead");
    const slayer = !salve && options.onTask && has(worn, "head", "slayer helmet (i)", "black mask (i)", "slayer helmet", "black mask");
    const dragonbane = attrs.has("dragon") ? DRAGONBANE[weaponName] : undefined;
    const demonbane = attrs.has("demon") ? DEMONBANE[weaponName] : undefined;
    const share = target.demonbaneShare ?? 1;
    const bane = dragonbane ?? (demonbane && { accuracy: 1 + (demonbane.accuracy - 1) * share, damage: 1 + (demonbane.damage - 1) * share });
    const defence = Math.max(0, target.defence - Math.max(0, options.defenceDrain));
    let speedTicks = weapon?.speed ?? 4;
    let attackRoll: number;
    let defenceRoll: number;
    let maxHits: number[];
    let label: string;
    let meleeType: MeleeType | undefined;
    let perAttackOverride: number | undefined;
    let fangAccuracy: number | undefined;

    if (style === "melee") {
        meleeType = options.meleeType ?? bestMeleeType(weapon);
        label = meleeType[0].toUpperCase() + meleeType.slice(1);
        const voidMul = voids?.style === "melee" ? 1.1 : 1;
        const attBonus = stance === "accurate" ? 3 : stance === "controlled" ? 1 : 0;
        const strBonus = stance === "aggressive" ? 3 : stance === "controlled" ? 1 : 0;
        const effAtt = Math.floor((Math.floor(boosted("attack", options.boost) * prayAcc) + attBonus + 8) * voidMul);
        const effStr = Math.floor((Math.floor(boosted("strength", options.boost) * prayDmg) + strBonus + 8) * voidMul);
        const index = meleeType === "stab" ? 0 : meleeType === "slash" ? 1 : 2;
        attackRoll = effAtt * (stats.attack[index] + 64);
        let max = Math.floor((effStr * (stats.meleeStrength + 64) + 320) / 640);
        if (salve) {
            attackRoll = Math.floor(attackRoll * 1.2);
            max = Math.floor(max * 1.2);
        } else if (slayer) {
            attackRoll = Math.floor((attackRoll * 7) / 6);
            max = Math.floor((max * 7) / 6);
        }
        if (meleeType === "crush") {
            const pieces = (["head", "body", "legs"] as GearSlot[]).filter((slot) => /^inquisitor's/.test(lower(worn[slot]))).length;
            const inq = pieces * 0.005 + (pieces === 3 ? 0.01 : 0);
            if (inq > 0) {
                attackRoll = Math.floor(attackRoll * (1 + inq));
                max = Math.floor(max * (1 + inq));
            }
        }
        if (bane) {
            attackRoll = Math.floor(attackRoll * bane.accuracy);
            max = Math.floor(max * bane.damage);
        }
        if (/^keris partisan/.test(weaponName) && attrs.has("kalphite")) {
            if (weaponName === "keris partisan of breaching") attackRoll = Math.floor(attackRoll * 1.33);
            max = Math.floor((max * 133) / 100);
        }
        defenceRoll = (defence + 9) * (target.bonuses[meleeType] + 64);
        maxHits = [max];
        if (weaponName === "scythe of vitur" && target.size > 1) {
            maxHits = target.size >= 3 ? [max, Math.floor(max / 2), Math.floor(max / 4)] : [max, Math.floor(max / 2)];
        }
        if (weaponName === "osmumten's fang" && meleeType === "stab") {
            fangAccuracy = target.raid === "toa" ? 1 - (1 - hitChance(attackRoll, defenceRoll)) ** 2 : fangHitChance(attackRoll, defenceRoll);
            const low = Math.floor(max * 0.15);
            maxHits = [max - low];
            perAttackOverride = fangAccuracy * ((low + (max - low)) / 2);
            notes.push(`Fang: rolls its attack twice, hits land ${low}-${max - low}`);
        }
    } else if (style === "ranged") {
        label = stance[0].toUpperCase() + stance.slice(1);
        if (stance === "rapid") speedTicks -= 1;
        const voidAcc = voids?.style === "ranged" ? 1.1 : 1;
        const voidStr = voids?.style === "ranged" ? (voids.elite ? 1.125 : 1.1) : 1;
        const bonus = stance === "accurate" ? 3 : 0;
        const level = boosted("ranged", options.boost);
        const effAtt = Math.floor((Math.floor(level * prayAcc) + bonus + 8) * voidAcc);
        const effStr = Math.floor((Math.floor(level * prayDmg) + bonus + 8) * voidStr);
        const ammo = lower(worn.ammo);
        let strength = stats.rangedStrength;
        let rangedAttack = stats.attack[4];
        if (usesAmmo(weaponName) && !firesAmmo(weaponName, ammo)) {
            strength -= worn.ammo?.rangedStrength ?? 0;
            const quiver = has(worn, "cape", "dizana's quiver", "blessed dizana's quiver");
            if (quiver && /bow/.test(weaponName) && !/crossbow/.test(weaponName)) {
                strength += DRAGON_ARROW_STRENGTH;
                notes.push("Quiver holds dragon arrows");
            } else {
                notes.push(`Needs ${/crossbow/.test(weaponName) ? "bolts" : /ballista/.test(weaponName) ? "javelins" : "arrows"} in the ammo slot`);
                strength = -64;
            }
        } else if (!usesAmmo(weaponName)) {
            strength -= worn.ammo?.rangedStrength ?? 0;
        } else if (/bow/.test(weaponName) && has(worn, "cape", "dizana's quiver", "blessed dizana's quiver")) {
            rangedAttack += 10;
            strength += 1;
        }
        if (weaponName === "toxic blowpipe") {
            strength += DRAGON_DART_STRENGTH;
            notes.push("Blowpipe loaded with dragon darts");
        }
        attackRoll = effAtt * (rangedAttack + 64);
        let max = Math.floor(0.5 + (effStr * (strength + 64)) / 640);
        if (salve) {
            attackRoll = Math.floor(attackRoll * 1.2);
            max = Math.floor(max * 1.2);
        } else if (slayer) {
            attackRoll = Math.floor(attackRoll * 1.15);
            max = Math.floor(max * 1.15);
        }
        if (weaponName === "bow of faerdhinen" || weaponName === "crystal bow") {
            const pieces = { head: [0.05, 0.025], body: [0.15, 0.075], legs: [0.1, 0.05] } as const;
            let acc = 1;
            let dmg = 1;
            for (const slot of ["head", "body", "legs"] as const) {
                if (/^crystal (helm|body|legs)/.test(lower(worn[slot]))) {
                    acc += pieces[slot][0];
                    dmg += pieces[slot][1];
                }
            }
            attackRoll = Math.floor(attackRoll * acc);
            max = Math.floor(max * dmg);
        }
        if (weaponName === "twisted bow") {
            const [acc, dmg] = twistedBow(target);
            attackRoll = Math.floor(attackRoll * acc);
            max = Math.floor(max * dmg);
        }
        if (bane) {
            attackRoll = Math.floor(attackRoll * bane.accuracy);
            max = Math.floor(max * bane.damage);
        }
        const kind = /crossbow|ballista/.test(weaponName) ? "heavy" : /bow/.test(weaponName) ? "standard" : "light";
        defenceRoll = (defence + 9) * (target.bonuses[kind] + 64);
        maxHits = [max];
        const bolt = /crossbow/.test(weaponName) ? ammo : "";
        const zaryte = weaponName === "zaryte crossbow";
        if (/^ruby (dragon )?bolts \(e\)/.test(bolt)) {
            const proc = 0.066;
            const special = Math.min(zaryte ? 110 : 100, Math.floor(target.hitpoints * (zaryte ? 0.22 : 0.2)));
            perAttackOverride = proc * capped(special, target) + (1 - proc) * averageHit(hitChance(attackRoll, defenceRoll), max, target.damageCap);
            notes.push(`Ruby bolts: 6.6% for ${special}`);
        } else if (/^diamond (dragon )?bolts \(e\)/.test(bolt)) {
            const proc = 0.11;
            const boostedMax = Math.floor(max * (zaryte ? 1.26 : 1.15));
            perAttackOverride = proc * averageHit(1, boostedMax, target.damageCap) + (1 - proc) * averageHit(hitChance(attackRoll, defenceRoll), max, target.damageCap);
            notes.push(`Diamond bolts: 11% to hit up to ${boostedMax}`);
        }
    } else {
        const powered = POWERED[weaponName] as ((magic: number) => number) | undefined;
        const level = boosted("magic", options.boost);
        if (!powered) speedTicks = 5;
        const shadow = weaponName === "tumeken's shadow";
        const shadowMul = shadow ? (target.raid === "toa" ? 4 : 3) : 1;
        const voidMul = voids?.style === "magic" ? 1.45 : 1;
        const effMagic = Math.floor(Math.floor(level * prayAcc) * voidMul) + (powered && stance === "accurate" ? 2 : 0) + 9;
        const magicAttack = stats.attack[3] * shadowMul;
        let damage = stats.magicDamage + (options.prayer === "best" ? 0.04 : 0) + (voids?.style === "magic" && voids.elite ? 0.05 : 0);
        if (shadow) damage = Math.min(1, damage + (shadowMul - 1) * stats.magicDamage);
        if (salve) damage += 0.2;
        defenceRoll = (target.magic + 9) * (target.bonuses.magic + 64);
        const baseRoll = effMagic * (magicAttack + 64);
        attackRoll = salve ? Math.floor(baseRoll * 1.2) : slayer ? Math.floor(baseRoll * 1.15) : baseRoll;
        if (bane) attackRoll = Math.floor(attackRoll * bane.accuracy);
        const maxOf = (base: number) => {
            let max = Math.floor(base * (1 + damage));
            if (!salve && slayer) max = Math.floor(max * 1.15);
            return bane ? Math.floor(max * bane.damage) : max;
        };
        const weakness = target.weakness;
        const spell = powered ? undefined : autocastSurge(weakness);
        label = powered ? weapon!.name : spell!.name;
        if (spell) notes.push(`The sim's staves and wands autocast ${spell.name}${spell.element === weakness?.element ? " (the target's weakness)" : ""}`);
        const base = powered ? powered(level) : surgeMaxHit(LEVEL);
        let max = maxOf(base);
        if (spell && weakness?.element === spell.element) {
            attackRoll = elementalAttackRoll(attackRoll, baseRoll, weakness, spell.element);
            max = elementalMaxHit(max, base, weakness, spell.element);
            notes.push(`Weak to ${weakness.element}: +${weakness.severity}% accuracy and damage`);
        }
        maxHits = [max];
    }

    const accuracy = fangAccuracy ?? hitChance(attackRoll, defenceRoll);
    let perAttack = perAttackOverride ?? maxHits.reduce((total, max) => total + averageHit(accuracy, max, target.damageCap), 0);
    if (weaponName === "sanguinesti staff") perAttack += accuracy * 0.2 * SANG_BONUS;
    if (target.damageCap && maxHits.some((max) => max > target.damageCap!.limit)) {
        notes.push(`Hits over ${target.damageCap.limit} land ${target.damageCap.low}-${target.damageCap.high}`);
    }
    const result = perAttack / (speedTicks * TICK);
    return {
        style,
        label,
        stances,
        stance,
        meleeType,
        maxHits,
        accuracy,
        attackRoll,
        defenceRoll,
        speedTicks,
        perAttack,
        dps: result,
        ttk: result > 0 ? target.hitpoints / result : Infinity,
        notes,
    };
}
