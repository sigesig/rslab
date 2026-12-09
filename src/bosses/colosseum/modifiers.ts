/**
 * Fortis Colosseum modifiers (wiki: Fortis Colosseum/Modifiers, Fortis Colosseum/Strategies#Modifiers).
 * Engine-neutral: what each level does and which three are offered before a wave.
 */

export type ModifierKey =
    | "bees"
    | "blasphemy"
    | "doom"
    | "dynamicDuo"
    | "frailty"
    | "mantimayhem"
    | "myopia"
    | "reentry"
    | "redFlag"
    | "relentless"
    | "solarflare"
    | "quartet"
    | "totemic"
    | "volatility";

export interface ModifierDef {
    key: ModifierKey;
    name: string;
    maxLevel: 1 | 3;
    /** Effect text per level, from the wiki table. */
    levels: string[];
    /** Glory per wave at each level. */
    glory: number[];
    /** Offered only for waves from this one on (Red Flag and Dynamic Duo: wave 7). */
    fromWave?: number;
    /** Not offered for wave 12: no manticores, javelins, minotaurs or shockwave colossi there. */
    noSol?: boolean;
}

export const MODIFIERS: Record<ModifierKey, ModifierDef> = {
    bees: {
        key: "bees",
        name: "Bees!",
        maxLevel: 3,
        levels: [
            "A bee swarm drifts towards you, poisoning for up to 10 a tick while on your tile. 1 hitpoint, back 30 seconds after it dies.",
            "Two bee swarms.",
            "Three bee swarms.",
        ],
        glory: [150, 300, 450],
    },
    blasphemy: {
        key: "blasphemy",
        name: "Blasphemy",
        maxLevel: 3,
        levels: ["Prayer drains by 20% of damage taken from enemies.", "Prayer drains by 40% of damage taken.", "Prayer drains by 60% of damage taken."],
        glory: [100, 200, 300],
    },
    doom: {
        key: "doom",
        name: "Doom",
        maxLevel: 3,
        levels: ["Each hit that damages you adds a stack of Doom; 15 stacks kill you. Cleared after each wave.", "10 stacks kill you.", "5 stacks kill you."],
        glory: [200, 400, 600],
    },
    dynamicDuo: {
        key: "dynamicDuo",
        name: "Dynamic Duo",
        maxLevel: 1,
        levels: ["Shockwave Colossi spawn in pairs."],
        glory: [150],
        fromWave: 7,
        noSol: true,
    },
    frailty: {
        key: "frailty",
        name: "Frailty",
        maxLevel: 3,
        levels: ["Base Hitpoints -10% and no overhealing.", "Base Hitpoints -20%.", "Base Hitpoints -40%."],
        glory: [200, 400, 600],
    },
    mantimayhem: {
        key: "mantimayhem",
        name: "Mantimayhem",
        maxLevel: 3,
        levels: [
            "Manticores fire two projectiles per orb.",
            "Manticore hits you don't pray against envenom you (cured after the wave).",
            "Manticore orbs come in any order.",
        ],
        glory: [150, 300, 450],
        noSol: true,
    },
    myopia: {
        key: "myopia",
        name: "Myopia",
        maxLevel: 3,
        levels: ["Your attack range is 2 tiles shorter (manual casts unaffected).", "4 tiles shorter.", "6 tiles shorter."],
        glory: [200, 400, 600],
    },
    reentry: {
        key: "reentry",
        name: "Reentry",
        maxLevel: 3,
        levels: [
            "Javelin specials leave molten sand where they land until the wave ends.",
            "The sand stays for the run and also covers the tile south-west of the target.",
            "It also covers the tile west of the target.",
        ],
        glory: [150, 300, 450],
        noSol: true,
    },
    redFlag: {
        key: "redFlag",
        name: "Red Flag",
        maxLevel: 1,
        levels: ["Minotaurs path around obstacles: no safespots."],
        glory: [250],
        fromWave: 7,
        noSol: true,
    },
    relentless: {
        key: "relentless",
        name: "Relentless",
        maxLevel: 3,
        levels: [
            "Enemy attacks ignore 33% of your Defence and hit 1 higher.",
            "They ignore 66% of your Defence and hit 3 higher.",
            "They always pass the accuracy roll and hit 6 higher.",
        ],
        glory: [200, 400, 600],
    },
    solarflare: {
        key: "solarflare",
        name: "Solarflare",
        maxLevel: 3,
        levels: [
            "An orb circles the pillars, moving every 2 ticks and resting 7 ticks at each corner.",
            "It no longer rests and hits harder.",
            "It moves every tick, rests 2 ticks at corners, hits harder and turns off your prayers.",
        ],
        glory: [250, 500, 750],
    },
    quartet: {
        key: "quartet",
        name: "Quartet",
        maxLevel: 1,
        levels: ["An extra random Fremennik warbander spawns every wave."],
        glory: [100],
    },
    totemic: {
        key: "totemic",
        name: "Totemic",
        maxLevel: 1,
        levels: ["Enemies at half health or less raise a healing totem that heals them 30% every few ticks."],
        glory: [200],
    },
    volatility: {
        key: "volatility",
        name: "Volatility",
        maxLevel: 3,
        levels: [
            "Enemies explode on death, one tile past their size.",
            "Two tiles past their size.",
            "The centre tile of the blast leaves molten sand until the wave ends.",
        ],
        glory: [100, 200, 300],
    },
};

export const MODIFIER_KEYS = Object.keys(MODIFIERS) as ModifierKey[];

/** Active modifier levels; a missing key is level 0. */
export type ModifierLevels = Partial<Record<ModifierKey, number>>;

export interface Offer {
    key: ModifierKey;
    /** The level picking it gives (current + 1). */
    level: number;
}

/** The first wave always offers these three (Fortis Colosseum/Strategies#Modifiers). */
export const FIRST_WAVE_OFFER: ModifierKey[] = ["relentless", "blasphemy", "frailty"];

/**
 * How much more likely an upgrade of a modifier already picked is than a new one. The wiki only says
 * upgrades are preferred; 2 is our guess.
 */
export const UPGRADE_WEIGHT = 2;

/** What can still be offered before [wave] given [levels]: not maxed, unlocked, and of use on that wave. */
export function offerable(wave: number, levels: ModifierLevels): Offer[] {
    return MODIFIER_KEYS.filter((key) => {
        const def = MODIFIERS[key];
        const level = levels[key] ?? 0;
        if (level >= def.maxLevel) return false;
        if (def.fromWave && wave < def.fromWave) return false;
        if (def.noSol && wave >= 12) return false;
        return true;
    }).map((key) => ({ key, level: (levels[key] ?? 0) + 1 }));
}

/** Three distinct offers before [wave]; [random] returns [0, 1). */
export function offerFor(wave: number, levels: ModifierLevels, random: () => number): Offer[] {
    if (wave === 1) return FIRST_WAVE_OFFER.map((key) => ({ key, level: (levels[key] ?? 0) + 1 }));
    const pool = offerable(wave, levels);
    const picked: Offer[] = [];
    while (picked.length < 3 && pool.length > 0) {
        const weights = pool.map((offer) => (offer.level > 1 ? UPGRADE_WEIGHT : 1));
        let roll = random() * weights.reduce((a, b) => a + b, 0);
        let index = 0;
        while (index < pool.length - 1 && roll >= weights[index]) roll -= weights[index++];
        picked.push(pool.splice(index, 1)[0]);
    }
    return picked;
}

export const level = (levels: ModifierLevels, key: ModifierKey) => levels[key] ?? 0;

/** Doom stacks that kill the player at [doomLevel]; Infinity when Doom is off. */
export function doomLimit(doomLevel: number): number {
    return [Infinity, 15, 10, 5][doomLevel] ?? 5;
}

/** Prayer drained by Blasphemy for [damage] taken. */
export function blasphemyDrain(blasphemyLevel: number, damage: number): number {
    return Math.floor((damage * [0, 20, 40, 60][blasphemyLevel]) / 100);
}

/** Base Hitpoints under Frailty. */
export function frailtyHitpoints(base: number, frailtyLevel: number): number {
    return Math.floor((base * (100 - [0, 10, 20, 40][frailtyLevel])) / 100);
}

/** The player's attack range under Myopia (never below 1). Manual casts are unaffected. */
export function myopiaRange(range: number, myopiaLevel: number): number {
    return Math.max(1, range - [0, 2, 4, 6][myopiaLevel]);
}

/** Relentless: share of the player's Defence level enemies ignore, max hit bonus, and whether accuracy is skipped. */
export function relentless(relentlessLevel: number): { defenceIgnored: number; maxHitBonus: number; alwaysHits: boolean } {
    return {
        defenceIgnored: [0, 0.33, 0.66, 1][relentlessLevel],
        maxHitBonus: [0, 1, 3, 6][relentlessLevel],
        alwaysHits: relentlessLevel >= 3,
    };
}

/** Side of the square a Volatility explosion covers, centred on the dying enemy. */
export function volatilitySide(size: number, volatilityLevel: number): number {
    if (volatilityLevel <= 0) return 0;
    return size + 2 * (volatilityLevel >= 2 ? 2 : 1);
}

/** Bee swarms in the arena. */
export const beeSwarms = (beesLevel: number) => beesLevel;

/**
 * Molten sand tiles a javelin special leaves at Reentry [reentryLevel], from its [target]: the target, then
 * south-west, then west, each replaced by [fallback] when blocked or already sand.
 */
export function reentryTiles(
    reentryLevel: number,
    target: { x: number; y: number },
    blocked: (x: number, y: number) => boolean,
    fallback: () => { x: number; y: number } | null,
): { x: number; y: number }[] {
    if (reentryLevel <= 0) return [];
    const wanted = [target, { x: target.x - 1, y: target.y - 1 }, { x: target.x - 1, y: target.y }].slice(0, reentryLevel);
    const out: { x: number; y: number }[] = [];
    for (const tile of wanted) {
        const taken = (t: { x: number; y: number }) => out.some((o) => o.x === t.x && o.y === t.y);
        if (!blocked(tile.x, tile.y) && !taken(tile)) out.push(tile);
        else if (tile !== target) {
            const other = fallback();
            if (other && !taken(other)) out.push(other);
        }
    }
    return out;
}

/** Whether molten sand from javelins (and Volatility III) outlasts the wave. */
export const sandIsPermanent = (levels: ModifierLevels) => level(levels, "reentry") >= 2;

/** Glory per wave the active modifiers are worth. */
export function modifierGlory(levels: ModifierLevels): number {
    return MODIFIER_KEYS.reduce((sum, key) => sum + (level(levels, key) > 0 ? MODIFIERS[key].glory[level(levels, key) - 1] : 0), 0);
}

/** Short tags for a share link: "bees2.doom1". */
export function encodeLevels(levels: ModifierLevels): string {
    return MODIFIER_KEYS.filter((key) => level(levels, key) > 0)
        .map((key) => `${key}${level(levels, key)}`)
        .join(".");
}

export function decodeLevels(text: string | null): ModifierLevels {
    const out: ModifierLevels = {};
    for (const part of (text ?? "").split(".")) {
        const match = /^([a-zA-Z]+)([1-3])$/.exec(part);
        if (!match) continue;
        const key = match[1] as ModifierKey;
        if (!MODIFIERS[key]) continue;
        out[key] = Math.min(Number(match[2]), MODIFIERS[key].maxLevel);
    }
    return out;
}
