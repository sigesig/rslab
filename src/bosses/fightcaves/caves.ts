import { SimNpc } from "../../core/actors.js";
import { Rng } from "../../core/rng.js";
import { Tile } from "../../core/tile.js";

/** The TzHaar Fight Cave's monsters, by what the wiki calls them; "kekSmall" is a split level-22 Tz-Kek. */
export type Kind = "kih" | "kek" | "kekSmall" | "xil" | "mejkot" | "ketzek" | "jad" | "hurkot";

export type SpawnPoint = "NW" | "C" | "SE" | "S" | "SW";

export const WAVES = 63;
export const JAD_WAVE = 63;

/**
 * Skew-binary wave makeup (wiki, Strategies): tiers weigh 1, 3, 7, 15, 31 and 63, at most two of each, summing to
 * the wave number; highest first, the order they spawn in.
 */
const TIERS: readonly { kind: Kind; weight: number }[] = [
    { kind: "jad", weight: 63 },
    { kind: "ketzek", weight: 31 },
    { kind: "mejkot", weight: 15 },
    { kind: "xil", weight: 7 },
    { kind: "kek", weight: 3 },
    { kind: "kih", weight: 1 },
];

export function waveMonsters(wave: number): Kind[] {
    if (wave < 1 || wave > WAVES) throw new Error(`No wave ${wave}`);
    const out: Kind[] = [];
    let left = wave;
    for (const { kind, weight } of TIERS) {
        for (let n = 0; n < 2 && left >= weight; n++) {
            out.push(kind);
            left -= weight;
        }
    }
    return out;
}

/** The wiki's spawn cycle (TzHaar Fight Cave, Map breakdown): wave by wave the first monster moves one step along it. */
export const SPAWN_CYCLE: readonly SpawnPoint[] = ["SE", "SW", "C", "NW", "SW", "SE", "S", "NW", "C", "SE", "SW", "S", "NW", "C", "S"];

/** Where in the cycle each of the wiki's 15 rotations starts (rotation 1 first); checked against every rotation page. */
export const ROTATION_STARTS: readonly number[] = [2, 13, 8, 12, 7, 3, 11, 6, 14, 5, 0, 9, 1, 10, 4];

export const ROTATIONS = ROTATION_STARTS.length;

/** The spawn points' south-west tiles, region-local (region 9551, x east, z north); every monster up to Jad's 5x5 fits. */
export const SPAWN_TILES: Record<SpawnPoint, Tile> = {
    NW: { x: 14, z: 50 },
    C: { x: 32, z: 32 },
    SE: { x: 50, z: 26 },
    S: { x: 32, z: 14 },
    SW: { x: 12, z: 15 },
};

/** Yt-HurKot always come out of these four (wiki, Yt-HurKot). */
export const HEALER_POINTS: readonly SpawnPoint[] = ["SE", "S", "NW", "SW"];

/** Where the cave's entrance drops the player, in its north-east. */
export const PLAYER_START: Tile = { x: 44, z: 59 };

export interface Spawn {
    kind: Kind;
    point: SpawnPoint;
    /** The off-coloured one of a pair, marking where the next tier up will appear. */
    marked: boolean;
}

/** A wave's monsters in a rotation (1-15): highest level first, each at the next point in the cycle. */
export function waveSpawns(rotation: number, wave: number): Spawn[] {
    const start = ROTATION_STARTS[rotation - 1];
    if (start === undefined) throw new Error(`No rotation ${rotation}`);
    const kinds = waveMonsters(wave);
    return kinds.map((kind, i) => ({
        kind,
        point: SPAWN_CYCLE[(start + wave - 1 + i) % SPAWN_CYCLE.length],
        marked: i > 0 && kinds[i - 1] === kind,
    }));
}

/** Tokkul for a run (wiki): 2 + 4 + ... per finished wave, and 4,000 more for Jad. */
export function tokkul(wavesDone: number, killedJad: boolean): number {
    return wavesDone * (wavesDone + 1) + (killedJad ? 4000 : 0);
}

export interface KindSpec {
    name: string;
    level: number;
    hp: number;
    size: number;
    attackSpeed: number;
    /** Tiles it attacks from: 1 for melee only, 15 for the cave's rangers and mages. */
    reach: number;
    maxHit: { melee?: number; ranged?: number; magic?: number };
    stats: { attack: number; strength: number; defence: number; range: number; magic: number };
    magicAttack: number;
}

/** Infobox numbers (OSRS wiki, each monster's page). */
export const KINDS: Record<Kind, KindSpec> = {
    kih: {
        name: "Tz-Kih",
        level: 22,
        hp: 10,
        size: 1,
        attackSpeed: 4,
        reach: 1,
        maxHit: { melee: 4 },
        stats: { attack: 20, strength: 30, defence: 15, range: 30, magic: 15 },
        magicAttack: 0,
    },
    kek: {
        name: "Tz-Kek",
        level: 45,
        hp: 20,
        size: 2,
        attackSpeed: 4,
        reach: 1,
        maxHit: { melee: 7 },
        stats: { attack: 40, strength: 60, defence: 30, range: 60, magic: 30 },
        magicAttack: 0,
    },
    kekSmall: {
        name: "Tz-Kek",
        level: 22,
        hp: 10,
        size: 1,
        attackSpeed: 4,
        reach: 1,
        maxHit: { melee: 4 },
        stats: { attack: 20, strength: 30, defence: 15, range: 30, magic: 15 },
        magicAttack: 0,
    },
    xil: {
        name: "Tok-Xil",
        level: 90,
        hp: 40,
        size: 3,
        attackSpeed: 4,
        reach: 15,
        maxHit: { melee: 13, ranged: 14 },
        stats: { attack: 80, strength: 120, defence: 60, range: 120, magic: 60 },
        magicAttack: 0,
    },
    mejkot: {
        name: "Yt-MejKot",
        level: 180,
        hp: 80,
        size: 4,
        attackSpeed: 4,
        reach: 1,
        maxHit: { melee: 25 },
        stats: { attack: 160, strength: 240, defence: 120, range: 240, magic: 120 },
        magicAttack: 0,
    },
    ketzek: {
        name: "Ket-Zek",
        level: 360,
        hp: 160,
        size: 5,
        attackSpeed: 4,
        reach: 15,
        maxHit: { melee: 55, magic: 49 },
        stats: { attack: 320, strength: 480, defence: 240, range: 480, magic: 240 },
        magicAttack: 60,
    },
    jad: {
        name: "TzTok-Jad",
        level: 702,
        hp: 250,
        size: 5,
        attackSpeed: 8,
        reach: 15,
        maxHit: { melee: 97, ranged: 97, magic: 95 },
        stats: { attack: 640, strength: 960, defence: 480, range: 960, magic: 480 },
        magicAttack: 60,
    },
    hurkot: {
        name: "Yt-HurKot",
        level: 108,
        hp: 60,
        size: 1,
        attackSpeed: 4,
        reach: 1,
        maxHit: { melee: 14 },
        stats: { attack: 140, strength: 100, defence: 60, range: 120, magic: 120 },
        magicAttack: 0,
    },
};

/** A Tz-Kek's melee recoil: 1 damage back for any melee hit on it (wiki, Tz-Kek). */
export const KEK_RECOIL = 1;

/** Each Tz-Kih hit drains a prayer point, damage or not (wiki, Tz-Kih). */
export const KIH_PRAYER_DRAIN = 1;

/**
 * The next wave shows 5 ticks after the killing hit (4 waves in two videos, docs/DEVELOPMENT.md). The run sees the kill
 * a tick later and new monsters are drawn a tick late, so it counts 3.
 */
export const WAVE_GAP = 3;

/** Ticks from entering to wave 1 (the TzHaar's "prepare to fight" line). */
export const FIRST_WAVE_DELAY = 5;

/**
 * The run's wave clock: which wave is up, when the next one spawns, and where. Engine-neutral; the region
 * spawns what [tick] returns and reports how many of the wave's monsters still stand.
 */
export class CaveRun {
    wave: number;
    /** Ticks until the next wave spawns, or -1 while one is being fought. */
    countdown = FIRST_WAVE_DELAY;
    ticks = 0;
    waveStartedAt = 0;
    won = false;

    constructor(
        readonly rotation: number,
        startWave = 1,
    ) {
        if (rotation < 1 || rotation > ROTATIONS) throw new Error(`No rotation ${rotation}`);
        this.wave = Math.max(1, Math.min(WAVES, startWave));
    }

    /** One tick; [alive] counts the wave's monsters still up. Returns the spawns of a wave that starts now. */
    tick(alive: number): Spawn[] | null {
        this.ticks++;
        if (this.won) return null;
        if (this.countdown < 0) {
            if (alive > 0) return null;
            if (this.wave === JAD_WAVE) {
                this.won = true;
                return null;
            }
            this.wave++;
            this.countdown = WAVE_GAP;
            return null;
        }
        if (--this.countdown > 0) return null;
        this.countdown = -1;
        this.waveStartedAt = this.ticks;
        return waveSpawns(this.rotation, this.wave);
    }

    /** Waves finished so far. */
    get wavesDone(): number {
        return this.won ? WAVES : this.wave - 1;
    }
}

export type JadStyle = "melee" | "ranged" | "magic";

/** Jad picks magic or ranged at even odds; next to him he may also bite (wiki; a third each is a guess). */
export function jadStyle(rng: Rng, adjacent: boolean): JadStyle {
    if (adjacent) return rng.pick(["melee", "ranged", "magic"] as const);
    return rng.bool() ? "magic" : "ranged";
}

/** Ticks after a bite before Jad attacks again (wiki: melee every 4 ticks instead of 8). */
export const JAD_MELEE_SPEED = 4;

/**
 * Ticks from Jad's wind-up to the moment the prayer counts, and from there to a rock landing. Recorded on the
 * Inferno's Jad (Scim.GG, docs/encounters/inferno-facts-spec.md), who uses the same attacks.
 */
export const JAD_PRAYER_TICKS = 3;
export const JAD_ROCK_TICKS = 2;

/** Client cycles from the prayer counting to his fire leaving and arriving: 2, and 8 a tile from his middle (recorded). */
export function jadFireFlight(distance: number): { start: number; end: number } {
    return { start: 2, end: 2 + 8 * (distance + 2) };
}

/** Ticks until his fire hits, 30 cycles each rounded down: next to him it hits on the tick it leaves. */
export function jadFireTicks(distance: number): number {
    return Math.floor(jadFireFlight(distance).end / 30);
}

/** Below this many hitpoints Jad calls his healers (wiki). */
export const JAD_HEALER_HP = 150;
export const HEALERS = 4;
/** Flat heal per healer every 4 ticks (Mod Ash, cited on the wiki). */
export const HEALER_HEAL = 5;
/** A healer fighting the player still heals from this close to Jad (wiki, Yt-HurKot). */
export const HEALER_REACH_TAGGED = 5;
/** A healer drops the player and goes back to Jad once the player is this far (guess; the wiki says "too far"). */
export const HEALER_LEASH = 15;

/**
 * When Jad's healers come (wiki, TzTok-Jad and Yt-HurKot): four when he falls below 150, and only if the
 * last set healed him back to full do the dead ones come again the next time he falls below 150.
 */
export class JadHealers {
    private armed = true;

    /** How many healers to spawn after Jad's hitpoints changed; [alive] counts healers still standing. */
    update(jad: SimNpc, alive: number): number {
        if (jad.hp >= jad.maxHp) {
            this.armed = true;
            return 0;
        }
        if (!this.armed || jad.hp >= JAD_HEALER_HP || jad.hp <= 0) return 0;
        this.armed = false;
        return Math.max(0, HEALERS - alive);
    }
}

/** Yt-MejKot heals up to 10 (wiki); 1 to 10 is a guess. */
export const MEJKOT_HEAL = { min: 1, max: 10 } as const;

/**
 * Yt-MejKot's turn next to the player (wiki): if it or a monster beside it is below half its hitpoints, it heals
 * that one instead of attacking. Returns who it heals, itself first, or null to attack.
 */
export function mejkotHealTarget(self: SimNpc, beside: readonly SimNpc[]): SimNpc | null {
    if (self.hp > 0 && self.hp < self.maxHp / 2) return self;
    return beside.find((npc) => npc.alive && npc.hp < npc.maxHp / 2) ?? null;
}
