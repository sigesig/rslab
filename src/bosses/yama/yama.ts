import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { Tile, chebyshev, sameTile, tile, translate } from "../../core/tile.js";

/**
 * Yama, the Master of Pacts (Yama's Domain, region 6045, plane 0), solo and without a contract: two phases of
 * standard attacks and glyph-blocked special attacks with arena hazards and void flares, a Judge of Yama across the
 * lava after each, and a final phase in the middle of the arena with Shadow Crash, shadow waves and shadow flares.
 * From the OSRS Wiki (Yama, Yama/Strategies, Judge of Yama, Void Flare, Transcript:Yama) and cache data; the wiki
 * gives no tick timings or damage for several attacks, so those numbers are guesses (docs/DEVELOPMENT.md, Yama).
 * Phase 3's clock, waves, crashes and flares, and how much of a hit prayer lets through, are from packet captures
 * (Scim.GG, https://github.com/scimgg/scimgg, MIT: docs/encounters/yama-facts-spec.md).
 * Engine-neutral: the region rolls the accuracy-based standard attacks and moves the npcs. Tiles are region-local,
 * x east and z north.
 */

export type Element = "fire" | "shadow";
export type Phase = "p1" | "judge1" | "p2" | "judge2" | "p3" | "dead";
export type Standard = "magic" | "ranged";
/** What his current target last hit him with: melee makes him chase, magic and ranged root him in place. */
export type Stance = "melee" | "magic";

/** Infobox: 2,500 hitpoints, size 5, 8-tick attacks and 7 in phase 3. */
export const MAX_HP = 2500;
export const SIZE = 5;
export const ATTACK_SPEED = 8;
export const P3_SPEED = 7;
/** "Upon reaching 66.6% and 33.3% of his health" the phase ends. */
export const PHASE_HP = [Math.floor((MAX_HP * 2) / 3), Math.floor(MAX_HP / 3)] as const;
/** After the threshold "he gains 50% damage resistance" until the teleport. */
export const TRANSITION_RESIST = 0.5;
/** Every standard attack hits up to 46, in every phase. */
export const STANDARD_MAX = 46;
/**
 * The share of a roll that gets through the right prayer, rounded down: melee up to 6 (22 in phase 3), ranged and
 * magic nothing (up to 3 in phase 3). Phase 3's shares are captured, phase 1 and 2's melee is set from the wiki's 6.
 */
export const LEAK = { melee: [0.14, 0.48], distance: [0, 0.08] } as const;
/** "Yama also inflicts poison starting at 20": guess, one damaging melee hit in four. */
export const POISON = 20;
export const POISON_ODDS = 4;
/** Defence drains stop at 145 (80 below 225). */
export const DEFENCE_FLOOR = 145;

/** The arena (region-local): his throne to the north, the five glyphs on the floor in a pentagram. */
export const PLAYER_START = tile(31, 38);
/** His south-west tile with his centre on the arena's middle, where he spawns and stands for phase 3. */
export const CENTRE_SW = tile(29, 28);
export const ARENA = { minX: 17, maxX: 45, minZ: 21, maxZ: 40 } as const;
/** The five glyph locs' south-west tiles (3x3); a glyph works from its centre tile. Map order: west, north-west, south, north-east, east. */
export const GLYPH_SW: readonly Tile[] = [tile(23, 29), tile(25, 36), tile(30, 24), tile(35, 36), tile(37, 29)];
/** The two north glyphs nearest the throne and the south one share a colour; the west and east one have the other (guess). */
export const GLYPH_SIDE: readonly ("main" | "other")[] = ["other", "main", "main", "main", "other"];
/** "10 ticks (6.0 seconds) of immunity"; the same kind works again 2 ticks after it ends. */
export const GLYPH_IMMUNITY = 10;
export const GLYPH_COOLDOWN = 12;
/** Stepping on a glyph costs 2/6/9/12 hitpoints (fire) or prayer (shadow) as Yama is 4+/3/2/1 tiles from it. */
export const GLYPH_COST = [12, 12, 9, 6, 2] as const;

/** "After three regular attacks ... Yama uses another special attack." */
export const STANDARDS_PER_SPECIAL = 3;
/** Ticks from the cast to the snap that lands a magic or ranged standard (captured in phase 3). */
export const SNAP_DELAY = 3;
/** Phase 1 and 2 special attacks land 6 ticks after the cast (wiki: contracts make phase 1's land "6->5"). */
export const SPECIAL_LANDS = 6;
/** He holds his first attack this long after he appears (guess). */
export const SPAWN_HOLD = 6;
/** Phase 1 specials (wiki gives no numbers: guesses). */
export const ROCKFALL = { min: 25, max: 50 } as const;
export const SHADOW_SPIKE = { min: 25, max: 50 } as const;
export const SPIKE_DRAIN = 10;
/** Phase 2: Meteor Strike, a 5x5 blast: dead at 0-1 tiles from its centre, 80 at 2, 40 at 3. */
export const METEOR_DAMAGE = [Infinity, Infinity, 80, 40] as const;
/** Shadow Stomp: "up to 60 damage, rooting the player in place for 2 ticks and draining prayer" (drain guessed). */
export const STOMP = { min: 30, max: 60 } as const;
export const STOMP_ROOT = 2;
export const STOMP_DRAIN = 15;

/** Shadow waves: a diagonal band two tiles deep, two tiles further each tick; 16-20 (captured) and prayers off. */
export const WAVE_DAMAGE = { min: 16, max: 20 } as const;
export const WAVE_STEP = 2;
/** Fire streaks run along a row "at running speed"; standing in one burns and binds (numbers guessed). */
export const STREAK_DAMAGE = { min: 8, max: 15 } as const;
export const STREAK_BIND = 3;
export const STREAK_STEP = 2;
export const STREAKS = [3, 5] as const;

/** Void flares: 140 hitpoints (71 in phase 3), nothing can touch them for their first 3 ticks, then they charge. */
export const FLARE_HP = 140;
export const P3_FLARE_HP = 71;
export const FLARE_INERT = 3;
/** Ticks from appearing to going off: a pair in phases 1 and 2, a pair in phase 3, the one a phase 3 swing drops. */
export const FLARE_FUSE = 26;
export const P3_FLARE_FUSE = 25;
export const MELEE_FLARE_FUSE = 17;
/**
 * A flare's blast by the hitpoints it has left: a quarter of them plus 6-10. Fitted to the wiki's 42-44 at 140 and
 * the four captured phase 3 blasts (23, 26 and 27 at 71 hitpoints, 10 at 1-3).
 */
export const FLARE_BLAST = { min: 6, max: 10 } as const;
/** He heals 8/3 of what it hits you for (captured). A flare under a bind or poison does a quarter of both. */
export const FLARE_HEAL = 8 / 3;
export const FLARE_AFFLICTED = 0.25;
export const P3_MAX_FLARES = 4;
/** The four spots phase 3's flares take by turns; only the first one is random. */
export const P3_FLARE_SPOTS: readonly Tile[] = [tile(26, 25), tile(23, 33), tile(35, 25), tile(38, 33)];

/**
 * Phase 3's clock, in ticks since you came back: an action every 7 from the 5th, in rounds of ten. The 1st, 4th and
 * 8th are Shadow Crash; the 1st and 8th (and the 4th in the first round) come without a standard attack. The 9th
 * also brings two void flares.
 */
export const P3_FIRST = 5;
export const P3_ROUND = 10;
export const P3_CRASHES: readonly number[] = [0, 3, 7];
export const P3_CRASH_ONLY: readonly number[] = [0, 7];
export const P3_FLARES = 8;
/** Each round's shadow waves, crossing pairs: only the second one comes in the first round. */
export const P3_WAVES: readonly number[] = [16, 30, 37];
/** The part of the arena the crossing waves cover: x + z and z - x. */
export const P3_WAVE_SUM = { min: 40, max: 81 } as const;
export const P3_WAVE_DIFF = { min: -19, max: 19 } as const;
/** Shadow Crash: three lines of three fireballs, aimed 3, 6 and 9 ticks after he throws, landing 2 ticks after that. */
export const CRASH_AIMS: readonly number[] = [3, 6, 9];
export const CRASH_LANDS = 2;
/** The tick after they land, shadows spread between the outer fireballs and the middle one. */
export const CRASH_BURST = 3;
export const CRASH_DAMAGE = { min: 0, max: 20 } as const;
/** A perfect dodge (one tile off the line, with Mark of Darkness up) keeps the waves off you for 2 ticks (wiki). */
export const DODGE_IMMUNITY = 2;

/** The transition: he slams his pommel, and you land at the lava pocket 4 ticks later. */
export const SLAM_TELEPORT = 4;
export const JUDGE_HP = 400;
export const JUDGE_SIZE = 3;
export const JUDGE_SPEED = 5;
/** The west pocket: you land on the south platform and hop the stones to the Judge on the north one. */
export const POCKET_START = tile(7, 29);
export const JUDGE_SW = tile(6, 49);
/** The pocket's stepping stones (map loc yama_steppingstone), south to north. */
export const STONES: readonly Tile[] = [
    tile(7, 31),
    tile(6, 34),
    tile(8, 34),
    tile(5, 37),
    tile(7, 37),
    tile(9, 37),
    tile(5, 40),
    tile(7, 40),
    tile(9, 40),
    tile(6, 43),
    tile(8, 43),
    tile(7, 46),
];
/** A stone, or the platform past it, within this many tiles can be jumped to. */
export const JUMP_REACH = 3;
/** "Upon reaching the last stone" the Judge stops its surges and throws fireballs at your tile instead. */
export const FIREBALL_Z = STONES[STONES.length - 1].z;
/** Fire surges at stones ahead of you "up to 30"; the platform fireball "around 20" (infobox 18), 13-18 to the Judge under it. */
export const SURGE_DAMAGE = { min: 15, max: 29 } as const;
export const SURGE_FLIGHT = 3;
export const FIREBALL = { min: 12, max: 18 } as const;
export const FIREBALL_JUDGE = { min: 13, max: 18 } as const;
export const FIREBALL_FLIGHT = 3;
/** "The cavern will shake, dealing 5-7 damage" on the Judge's 5th and 13th attack. */
export const SHAKES = [5, 13] as const;
export const SHAKE_DAMAGE = { min: 5, max: 7 } as const;
/** The Judge first acts once you are up from the fall (guess), and you go back 2 ticks after it dies. */
export const JUDGE_HOLD = 4;
export const RETURN_DELAY = 2;
export const NEXT_PHASE_HOLD = 4;
/** You come back somewhere on these tiles in front of the throne (captured before phase 3). */
export const RETURN = { x: 29, z: 35, size: 5 } as const;

export const SAY = {
    fire: ["Colabi, infernus", "Ven, estella infernus", "Colabesur infernus"],
    shadow: ["Ven, umbra eclipta", "Umbra, proriumpse", "Umbra apprerendehe"],
    slam: ["Begone", "You bore me.", "Enough."],
    win: ["Fair is fair.", "Your reward, as agreed.", "A passing performance."],
    lost: ["Lacking.", "Pathetic.", "The price is paid."],
} as const;

export const other = (e: Element): Element => (e === "fire" ? "shadow" : "fire");
/** A fire standard is magic, a shadow standard is ranged. */
export const styleOf = (e: Element): Standard => (e === "fire" ? "magic" : "ranged");

export type JudgePrayer = "melee" | "magic";

export class Flare {
    charge = 0;
    afflicted = false;
    gone = false;
    exploded = false;
    constructor(
        readonly element: Element,
        readonly npc: SimNpc,
        readonly fuse: number,
    ) {}
    get alive() {
        return !this.gone && this.npc.alive;
    }
    /** How full its yellow bar is: it shows once it can be attacked and fills 2 ticks before the blast. */
    get filled() {
        return Math.min(1, Math.max(0, (this.charge - FLARE_INERT) / (this.fuse - FLARE_INERT - 2)));
    }
}

export interface Wave {
    readonly from: "sw" | "se";
    /** The band's south-west-most diagonal: x + z from the south-west, z - x from the south-east. */
    at: number;
    readonly end: number;
    /** One of phase 3's crossing waves, kept to the middle of the arena. */
    readonly crossing: boolean;
}

export interface Streak {
    readonly z: number;
    readonly dir: 1 | -1;
    x: number;
    readonly end: number;
    /** Tiles it burned this tick (for the graphics). */
    swept: Tile[];
}

export type CrashLine = "vertical" | "horizontal" | "diagonal";

export interface Crash {
    readonly centre: Tile;
    readonly line: CrashLine;
    /** The three fireballs, the middle one first. */
    readonly tiles: Tile[];
    /** Where the shadows spread the tick after. */
    readonly burst: Tile[];
    readonly landsAt: number;
    readonly burstsAt: number;
}

/** From the middle fireball to an outer one. */
const CRASH_STEP: Record<CrashLine, readonly [number, number]> = { vertical: [0, 3], horizontal: [3, 0], diagonal: [2, -2] };
/** One tile off the middle fireball, square to the line. */
const CRASH_DODGE: Record<CrashLine, readonly [number, number]> = { vertical: [1, 0], horizontal: [0, 1], diagonal: [1, 1] };

/** The bowtie the shadows make: two triangles meeting on the middle fireball, opening towards the outer ones. */
export function crashBurst(centre: Tile, line: CrashLine): Tile[] {
    const out: Tile[] = [];
    for (let dx = -5; dx <= 5; dx++)
        for (let dz = -5; dz <= 5; dz++) {
            const [ax, az] = [Math.abs(dx), Math.abs(dz)];
            const inside = line === "vertical" ? ax <= az && az <= 3 : line === "horizontal" ? az <= ax && ax <= 3 : dx * dz <= 0 && dx * -dz >= 0 && ax + az <= 5;
            if (inside) out.push(translate(centre, dx, dz));
        }
    return out;
}

/** What the region draws or rolls. */
export type YamaEvent =
    | { kind: "cast"; style: Standard | "melee" }
    | { kind: "snap"; style: Standard; blocked: boolean }
    | { kind: "melee" }
    | { kind: "special"; element: Element; name: "rockfall" | "spike" | "meteor" | "stomp" }
    | { kind: "meteor"; centre: Tile }
    | { kind: "flares" }
    | { kind: "slam" }
    | { kind: "throw" }
    | { kind: "crash"; crash: Crash }
    | { kind: "burst"; crash: Crash };

export interface YamaWorld {
    /** Open arena floor: no wall or scenery on it. */
    walkable(t: Tile): boolean;
    /** Run is off for a while (Meteor Strike), and what you were doing is cancelled. */
    stagger(ticks: number): void;
    /** A perfect dodge under Mark of Darkness: your next attack comes a tick sooner. False without Mark of Darkness. */
    quicken(): boolean;
}

const edgeGap = (p: number, ps: number, q: number, qs: number) => Math.max(p - (q + qs - 1), q - (p + ps - 1), 0);
/** Chebyshev distance between two boxes' nearest tiles (0 when they overlap). */
export function boxDistance(a: Tile, aSize: number, b: Tile, bSize = 1): number {
    return Math.max(edgeGap(a.x, aSize, b.x, bSize), edgeGap(a.z, aSize, b.z, bSize));
}

export class YamaFight {
    readonly yama = new SimNpc("npc.yama", CENTRE_SW, MAX_HP);
    readonly judge = new SimNpc("npc.yama_judge_of_yama", JUDGE_SW, JUDGE_HP);
    phase: Phase = "p1";
    ticks = 0;
    stance: Stance = "melee";
    /** Element of the two north glyphs (and the south one) this phase. */
    mainGlyph: Element;
    /** Element of the main glyphs in the last fighting phase, for phase 3's opening style. */
    lastMain: Element;
    style: Standard;
    nextElement: Element;
    standardsLeft = 1;
    specialsDone = 0;
    /** Which shadow special (0-based count of shadow slots) becomes the void flares this phase, or -1 once used. */
    flareSlot: number;
    shadowSlots = 0;
    nextAttack = SPAWN_HOLD;
    /** Ticks he can't walk (casting a special, slamming). */
    busyUntil = 0;
    transition = false;
    transitionAt = -1;
    /** Slammed, waiting for the teleport: he still takes half. */
    slamming = false;
    /** The standard attack wound up and not yet snapped: the prayer that matters now. */
    casting: Standard | null = null;
    immune: Record<Element, number> = { fire: -1, shadow: -1 };
    ready: Record<Element, number> = { fire: 0, shadow: 0 };
    readonly flares: Flare[] = [];
    readonly waves: Wave[] = [];
    readonly streaks: Streak[] = [];
    readonly crashes: Crash[] = [];
    meteor: { centre: Tile; landsAt: number } | null = null;
    judgePrayers: JudgePrayer = "melee";
    judgeAttacks = 0;
    judgeNext = 0;
    judgeDeadAt = -1;
    /** The tick phase 3 began. */
    p3Start = 0;
    private flareSpot = 0;
    private waveImmuneUntil = -1;
    killedAt = -1;
    lastPlayerTile: Tile;
    moved = false;
    readonly npcHits: { npc: SimNpc; damage: number }[] = [];
    readonly heals: number[] = [];
    readonly events: YamaEvent[] = [];
    private readonly later: { at: number; run: () => void }[] = [];
    /** Practice score. */
    glyphsUsed = 0;
    specialsTaken = 0;
    specialsBlocked = 0;

    constructor(
        readonly fx: Fx,
        readonly player: SimPlayer,
        readonly world: YamaWorld,
        main?: Element,
    ) {
        this.mainGlyph = main ?? (fx.random.bool() ? "fire" : "shadow");
        this.lastMain = this.mainGlyph;
        this.style = this.mainGlyph === "fire" ? "ranged" : "magic";
        this.nextElement = this.mainGlyph;
        this.flareSlot = this.rollFlareSlot();
        this.lastPlayerTile = player.tile;
    }

    get dead() {
        return this.killedAt >= 0;
    }

    get fighting() {
        return this.phase === "p1" || this.phase === "p2" || this.phase === "p3";
    }

    get atJudge() {
        return this.phase === "judge1" || this.phase === "judge2";
    }

    /** The protection prayer for his next ranged or magic hit: the one he's winding up, else the next. */
    get prayFor(): Standard {
        return this.casting ?? this.style;
    }

    get speed() {
        return this.phase === "p3" ? P3_SPEED : ATTACK_SPEED;
    }

    glyphElement(i: number): Element | null {
        if (this.phase !== "p1" && this.phase !== "p2") return null;
        return GLYPH_SIDE[i] === "main" ? this.mainGlyph : other(this.mainGlyph);
    }

    glyphCentre(i: number): Tile {
        return translate(GLYPH_SW[i], 1, 1);
    }

    /** Whether the glyph's element can be taken again now. */
    glyphReady(i: number): boolean {
        const element = this.glyphElement(i);
        return element !== null && this.ticks >= this.ready[element];
    }

    isImmune(e: Element): boolean {
        return this.ticks <= this.immune[e];
    }

    /** Edge distance from Yama to [t]. */
    distanceTo(t: Tile, size = 1): number {
        return boxDistance(this.yama.tile, SIZE, t, size);
    }

    beside(): boolean {
        const p = this.player.tile;
        const y = this.yama.tile;
        const insideX = p.x >= y.x && p.x < y.x + SIZE;
        const insideZ = p.z >= y.z && p.z < y.z + SIZE;
        return (insideZ && (p.x === y.x - 1 || p.x === y.x + SIZE)) || (insideX && (p.z === y.z - 1 || p.z === y.z + SIZE));
    }

    private after(ticks: number, run: () => void) {
        this.later.push({ at: this.ticks + ticks, run });
    }

    private takeDue() {
        const at = this.later.findIndex((j) => j.at <= this.ticks);
        return at < 0 ? undefined : this.later.splice(at, 1)[0];
    }

    private say(list: readonly string[]) {
        this.fx.say(this.yama, list[this.fx.random.nextInt(list.length)]);
    }

    /** "The flares can only be used on the second or third shadow attack" when shadow comes first, else the first or second. */
    private rollFlareSlot(): number {
        const shadowFirst = this.nextElement === "shadow";
        return (shadowFirst ? 1 : 0) + this.fx.random.nextInt(2);
    }

    tick(): YamaEvent[] {
        this.ticks++;
        this.moved = !sameTile(this.lastPlayerTile, this.player.tile);
        // One at a time, so a job due now that an earlier one adds still runs this tick.
        for (let job = this.takeDue(); job; job = this.takeDue()) if (!this.dead) job.run();
        if (!this.dead) {
            this.glyphStep();
            if (this.phase === "p3") this.p3Waves();
            this.hazards();
            this.flareStep();
            if (this.atJudge) this.judgeStep();
            else if (this.fighting) this.yamaStep();
        }
        this.lastPlayerTile = this.player.tile;
        return this.events.splice(0);
    }

    private yamaStep() {
        if (!this.yama.alive) return this.die();
        if (this.phase !== "p3" && !this.transition && !this.slamming && this.yama.hp <= PHASE_HP[this.phase === "p1" ? 0 : 1]) {
            this.transition = true;
            this.transitionAt = this.ticks;
        }
        if (this.ticks < this.nextAttack) return;
        if (this.phase === "p3") return this.p3Attack();
        if (this.transition) return this.slam();
        if (this.standardsLeft > 0) {
            this.standardAttack();
            this.standardsLeft--;
        } else this.specialAttack();
        this.nextAttack = this.ticks + this.speed;
    }

    private standardAttack() {
        if (this.beside()) {
            this.events.push({ kind: "melee" });
            return;
        }
        this.cast(this.style);
    }

    private cast(style: Standard) {
        this.events.push({ kind: "cast", style });
        this.casting = style;
        const element: Element = style === "magic" ? "fire" : "shadow";
        this.after(SNAP_DELAY, () => {
            this.casting = null;
            if (!this.fighting || this.slamming) return;
            this.events.push({ kind: "snap", style, blocked: this.isImmune(element) });
        });
    }

    private specialAttack() {
        const element = this.nextElement;
        this.standardsLeft = STANDARDS_PER_SPECIAL;
        this.specialsDone++;
        if (element === "shadow") {
            const slot = this.shadowSlots++;
            if (slot === this.flareSlot) {
                this.flareSlot = -1;
                this.nextElement = "fire";
                this.summonFlares();
                return;
            }
        }
        this.nextElement = other(element);
        this.style = this.style === "magic" ? "ranged" : "magic";
        this.busyUntil = this.ticks + 4;
        const p2 = this.phase === "p2";
        const aim = this.player.tile;
        if (element === "fire") {
            this.startStreaks(STREAKS[p2 ? 1 : 0]);
            this.say(SAY.fire);
            if (p2) {
                this.meteor = { centre: aim, landsAt: this.ticks + SPECIAL_LANDS };
                this.world.stagger(SPECIAL_LANDS);
                this.events.push({ kind: "special", element, name: "meteor" }, { kind: "meteor", centre: aim });
                this.after(SPECIAL_LANDS, () => this.meteorLands());
            } else {
                this.events.push({ kind: "special", element, name: "rockfall" });
                this.after(SPECIAL_LANDS, () => this.specialLands("fire", ROCKFALL, 0, 0));
            }
        } else {
            this.startWaves(p2 ? ["sw", "se"] : [this.fx.random.bool() ? "sw" : "se"]);
            this.say(SAY.shadow);
            if (p2) {
                this.events.push({ kind: "special", element, name: "stomp" });
                this.after(SPECIAL_LANDS, () => this.specialLands("shadow", STOMP, STOMP_DRAIN, STOMP_ROOT));
            } else {
                this.events.push({ kind: "special", element, name: "spike" });
                this.after(SPECIAL_LANDS, () => this.specialLands("shadow", SHADOW_SPIKE, SPIKE_DRAIN, 0));
            }
        }
    }

    private specialLands(element: Element, damage: { min: number; max: number }, drain: number, root: number) {
        if (!this.fighting || this.slamming) return;
        if (this.isImmune(element)) {
            this.specialsBlocked++;
            this.fx.spot(element === "fire" ? "spotanim.vfx_yama_flaming_rock_impact_01" : "spotanim.vfx_yama_shadow_spike_impactanim_01", this.player.tile);
            return;
        }
        this.specialsTaken++;
        const name = element === "fire" ? "Infernal Rockfall" : root > 0 ? "Shadow Stomp" : "Shadow spikes";
        this.fx.hazard(this.player, this.fx.roll(damage), 0, name);
        this.fx.spot(element === "fire" ? "spotanim.vfx_player_yama_falling_rock_impact01" : root > 0 ? "spotanim.vfx_yama_shadow_root_impact_01" : "spotanim.vfx_yama_shadow_spike_impactanim_01", this.player);
        if (drain > 0) this.player.stats.prayer = Math.max(0, this.player.stats.prayer - drain);
        if (root > 0) this.player.frozenTicks = root;
    }

    private meteorLands() {
        const meteor = this.meteor;
        this.meteor = null;
        if (!meteor || !this.fighting || this.slamming) return;
        this.fx.sound("synth.yama_meteor_impact", meteor.centre);
        const distance = chebyshev(meteor.centre, this.player.tile);
        if (distance >= METEOR_DAMAGE.length) return;
        if (this.isImmune("fire")) {
            this.specialsBlocked++;
            return;
        }
        this.specialsTaken++;
        const damage = METEOR_DAMAGE[distance];
        this.fx.hazard(this.player, damage === Infinity ? this.player.hp : damage, 0, "Meteor Strike");
    }

    private summonFlares() {
        this.events.push({ kind: "flares" });
        this.fx.message("Yama conjures a pair of void flares.", "a53fff");
        const near = this.flareTiles(2);
        this.flares.push(
            new Flare("fire", new SimNpc("npc.yama_voidflare", near[0], FLARE_HP), FLARE_FUSE),
            new Flare("shadow", new SimNpc("npc.yama_voidflare", near[1], FLARE_HP), FLARE_FUSE),
        );
    }

    /** Open 2x2 spots a few tiles either side of you, away from Yama. */
    flareTiles(count: number): Tile[] {
        const out: Tile[] = [];
        const p = this.player.tile;
        for (let attempt = 0; out.length < count && attempt < 200; attempt++) {
            const t = tile(p.x - 6 + this.fx.random.nextInt(12), p.z - 6 + this.fx.random.nextInt(12));
            const open = [t, translate(t, 1, 0), translate(t, 0, 1), translate(t, 1, 1)].every((s) => this.world.walkable(s));
            if (!open || boxDistance(t, 2, p) < 2 || this.distanceTo(t, 2) < 2) continue;
            if (out.some((o) => boxDistance(o, 2, t, 2) < 2) || this.flares.some((f) => f.alive && boxDistance(f.npc.tile, 2, t, 2) < 1)) continue;
            out.push(t);
        }
        while (out.length < count) out.push(translate(CENTRE_SW, out.length * 6 - 3, -4));
        return out;
    }

    private flareStep() {
        for (const flare of this.flares) {
            if (flare.gone) continue;
            if (!flare.npc.alive) {
                flare.gone = true;
                this.fx.sound("synth.yama_red_void_flare_death_01", flare.npc.tile);
                continue;
            }
            if (++flare.charge < flare.fuse) continue;
            flare.gone = true;
            flare.exploded = true;
            const damage = Math.floor((Math.floor(flare.npc.hp / 4) + this.fx.roll(FLARE_BLAST)) * (flare.afflicted ? FLARE_AFFLICTED : 1));
            flare.npc.hp = 0;
            this.fx.spot(flare.element === "fire" ? "spotanim.vfx_voidflare_explode_red" : "spotanim.vfx_voidflare_explode_blue", flare.npc.tile);
            if (this.isImmune(flare.element)) continue;
            this.fx.hazard(this.player, damage, 1, "Void flare");
            this.fx.spot(flare.element === "fire" ? "spotanim.vfx_voidflare_human_impact_red" : "spotanim.vfx_voidflare_human_impact_blue", this.player);
            const healed = Math.min(MAX_HP - this.yama.hp, Math.floor(damage * FLARE_HEAL));
            if (healed > 0 && this.yama.alive) {
                this.yama.hp += healed;
                this.heals.push(healed);
            }
        }
        for (let i = this.flares.length - 1; i >= 0; i--) if (this.flares[i].gone && !this.flares[i].npc.alive) this.flares.splice(i, 1);
    }

    private clearArena() {
        for (const flare of this.flares) {
            flare.gone = true;
            flare.npc.hp = 0;
        }
        this.flares.length = 0;
        this.waves.length = 0;
        this.streaks.length = 0;
        this.crashes.length = 0;
        this.meteor = null;
    }

    private slam() {
        this.transition = false;
        this.slamming = true;
        this.busyUntil = this.ticks + SLAM_TELEPORT + 2;
        this.nextAttack = Number.MAX_SAFE_INTEGER;
        this.events.push({ kind: "slam" });
        this.say(SAY.slam);
        this.after(SLAM_TELEPORT, () => {
            this.slamming = false;
            this.clearArena();
            this.phase = this.phase === "p1" ? "judge1" : "judge2";
            this.judge.hp = JUDGE_HP;
            this.judgePrayers = "melee";
            this.judgeAttacks = 0;
            this.judgeNext = this.ticks + JUDGE_HOLD;
            this.judgeDeadAt = -1;
            this.fx.teleport(this.player, POCKET_START);
            this.fx.message("Yama sends you to face his judge.", "ff981f");
        });
    }

    /** Glyphs: stepping on a lit glyph's centre gives its immunity, for hitpoints (fire) or prayer (shadow). */
    private glyphStep() {
        if (this.phase !== "p1" && this.phase !== "p2") return;
        for (let i = 0; i < GLYPH_SW.length; i++) {
            if (!sameTile(this.glyphCentre(i), this.player.tile) || !this.glyphReady(i)) continue;
            const element = this.glyphElement(i)!;
            this.immune[element] = this.ticks + GLYPH_IMMUNITY - 1;
            this.ready[element] = this.ticks + GLYPH_COOLDOWN;
            this.glyphsUsed++;
            const cost = GLYPH_COST[Math.min(GLYPH_COST.length - 1, this.distanceTo(GLYPH_SW[i], 3))];
            if (element === "fire") this.fx.hazard(this.player, cost, 0, "Glyph of Fire");
            else this.player.stats.prayer = Math.max(0, this.player.stats.prayer - cost);
            this.fx.sound(element === "fire" ? "synth.yama_glyph_fire_activate" : "synth.yama_glyph_shadow_activate");
            this.after(GLYPH_COOLDOWN - 1, () => this.fx.sound(element === "fire" ? "synth.yama_glyph_fire_deactivate" : "synth.yama_glyph_shadow_deactivate"));
        }
    }

    private arenaTiles(): Tile[] {
        const out: Tile[] = [];
        for (let x = ARENA.minX; x <= ARENA.maxX; x++) for (let z = ARENA.minZ; z <= ARENA.maxZ; z++) if (this.world.walkable(tile(x, z))) out.push(tile(x, z));
        return out;
    }

    private waveValue(from: "sw" | "se", t: Tile) {
        return from === "sw" ? t.x + t.z : t.z - t.x;
    }

    private startWaves(from: ("sw" | "se")[]) {
        this.fx.sound("synth.yama_shadow_wave_pre_attack_01");
        for (const side of from) {
            const values = this.arenaTiles().map((t) => this.waveValue(side, t));
            this.waves.push({ from: side, at: Math.min(...values) - WAVE_STEP, end: Math.max(...values), crossing: false });
        }
    }

    private startStreaks(count: number) {
        this.fx.sound("synth.yama_fire_wave_pre_attack_01");
        const rows = new Set<number>();
        while (rows.size < count) rows.add(ARENA.minZ + 1 + this.fx.random.nextInt(ARENA.maxZ - ARENA.minZ - 1));
        for (const z of rows) {
            const dir: 1 | -1 = this.fx.random.bool() ? 1 : -1;
            this.streaks.push({ z, dir, x: dir === 1 ? ARENA.minX - 1 : ARENA.maxX + 1, end: dir === 1 ? ARENA.maxX : ARENA.minX, swept: [] });
        }
    }

    waveTiles(wave: Wave): Tile[] {
        return this.arenaTiles().filter((t) => this.inWave(wave, t));
    }

    private inWave(wave: Wave, t: Tile): boolean {
        const v = this.waveValue(wave.from, t);
        if (v < wave.at || v >= wave.at + WAVE_STEP) return false;
        if (!wave.crossing) return true;
        const [sum, diff] = [t.x + t.z, t.z - t.x];
        return sum >= P3_WAVE_SUM.min && sum <= P3_WAVE_SUM.max && diff >= P3_WAVE_DIFF.min && diff <= P3_WAVE_DIFF.max;
    }

    private hazards() {
        const p = this.player.tile;
        for (const wave of [...this.waves]) {
            wave.at += WAVE_STEP;
            if (wave.at > wave.end) {
                this.waves.splice(this.waves.indexOf(wave), 1);
                continue;
            }
            if (this.ticks > this.waveImmuneUntil && this.inArena(p) && this.inWave(wave, p)) {
                this.fx.hazard(this.player, this.fx.roll(WAVE_DAMAGE), 0, "Shadow wave");
                this.player.prayerLockTicks = 1;
                this.fx.sound("synth.yama_shadow_wave_04", p);
            }
        }
        for (const streak of [...this.streaks]) {
            const from = streak.x;
            streak.x += streak.dir * STREAK_STEP;
            streak.swept = [];
            for (let x = from + streak.dir; streak.dir === 1 ? x <= streak.x : x >= streak.x; x += streak.dir) {
                if (x < ARENA.minX || x > ARENA.maxX) continue;
                if (this.world.walkable(tile(x, streak.z))) streak.swept.push(tile(x, streak.z));
            }
            if (!this.moved && streak.swept.some((t) => sameTile(t, p))) {
                this.fx.hazard(this.player, this.fx.roll(STREAK_DAMAGE), 0, "Fire streak");
                this.player.frozenTicks = STREAK_BIND;
            }
            if (streak.dir === 1 ? streak.x >= streak.end : streak.x <= streak.end) this.streaks.splice(this.streaks.indexOf(streak), 1);
        }
        for (const crash of [...this.crashes]) {
            if (crash.landsAt === this.ticks) this.fx.sound("synth.yama_aoe_rock_impact_01", crash.centre);
            const hits = crash.landsAt === this.ticks ? crash.tiles : crash.burstsAt === this.ticks ? crash.burst : [];
            if (hits.some((t) => sameTile(t, p))) this.fx.hazard(this.player, this.fx.roll(CRASH_DAMAGE), 0, "Shadow Crash");
            if (crash.burstsAt > this.ticks) continue;
            this.crashes.splice(this.crashes.indexOf(crash), 1);
            this.events.push({ kind: "burst", crash });
            const [dx, dz] = CRASH_DODGE[crash.line];
            const dodged = [1, -1].some((side) => sameTile(p, translate(crash.centre, dx * side, dz * side)));
            if (dodged && this.world.quicken()) this.waveImmuneUntil = this.ticks + DODGE_IMMUNITY;
        }
    }

    private inArena(t: Tile) {
        return t.x >= ARENA.minX && t.x <= ARENA.maxX && t.z >= ARENA.minZ && t.z <= ARENA.maxZ;
    }

    /** Phase 3's crossing waves come up from the south, meeting on x = 30. */
    private p3Waves() {
        const since = this.ticks - this.p3Start;
        const round = P3_ROUND * P3_SPEED;
        const wave = P3_WAVES.findIndex((at) => since >= at && (since - at) % round === 0);
        if (wave < 0 || (since < round && wave !== 1)) return;
        this.fx.sound("synth.yama_shadow_wave_pre_attack_01");
        this.waves.push(
            { from: "sw", at: P3_WAVE_SUM.min - WAVE_STEP, end: P3_WAVE_SUM.max, crossing: true },
            { from: "se", at: P3_WAVE_DIFF.min - 1 - WAVE_STEP, end: P3_WAVE_DIFF.max, crossing: true },
        );
    }

    private p3Flares(count: number, fuse: number) {
        const room = P3_MAX_FLARES - this.flares.filter((f) => f.alive).length;
        const free = (t: Tile) => !sameTile(t, this.player.tile) && !this.flares.some((f) => f.alive && boxDistance(f.npc.tile, 2, t, 2) < 1);
        for (let i = 0; i < Math.min(count, room); i++) {
            const turn = this.flareSpot++;
            const spot = P3_FLARE_SPOTS.map((_, step) => P3_FLARE_SPOTS[(turn + step) % P3_FLARE_SPOTS.length]).find(free);
            if (!spot) return;
            const npc = new SimNpc("npc.yama_voidflare", spot, FLARE_HP);
            npc.hp = P3_FLARE_HP;
            this.flares.push(new Flare("shadow", npc, fuse));
        }
    }

    /** Shadow Crash: three lines of three fireballs, each on where you stand then: straight, diagonal, the other straight. */
    private shadowCrash() {
        this.events.push({ kind: "throw" });
        const first: CrashLine = this.fx.random.bool() ? "vertical" : "horizontal";
        const lines: CrashLine[] = [first, "diagonal", first === "vertical" ? "horizontal" : "vertical"];
        lines.forEach((line, i) => {
            this.after(CRASH_AIMS[i], () => {
                if (this.phase !== "p3") return;
                const centre = this.player.tile;
                const [dx, dz] = CRASH_STEP[line];
                const tiles = [centre, translate(centre, -dx, -dz), translate(centre, dx, dz)];
                const crash: Crash = { centre, line, tiles, burst: crashBurst(centre, line), landsAt: this.ticks + CRASH_LANDS, burstsAt: this.ticks + CRASH_BURST };
                this.crashes.push(crash);
                this.events.push({ kind: "crash", crash });
            });
        });
    }

    /** One of phase 3's actions: a swing at you beside him whatever was due (it drops a flare), else what the round has. */
    private p3Attack() {
        const action = (this.ticks - this.p3Start - P3_FIRST) / P3_SPEED;
        const turn = action % P3_ROUND;
        this.nextAttack = this.ticks + P3_SPEED;
        if (this.beside()) {
            this.events.push({ kind: "melee" });
            this.p3Flares(1, MELEE_FLARE_FUSE);
        } else {
            const crash = P3_CRASHES.includes(turn);
            if (crash) this.shadowCrash();
            if (!crash || (action >= P3_ROUND && !P3_CRASH_ONLY.includes(turn))) {
                this.cast(this.style);
                this.style = this.style === "magic" ? "ranged" : "magic";
            }
        }
        if (turn === P3_FLARES) {
            this.events.push({ kind: "flares" });
            this.p3Flares(2, P3_FLARE_FUSE);
        }
    }

    private startPhase(phase: "p2" | "p3") {
        this.phase = phase;
        this.transition = false;
        this.yama.tile = CENTRE_SW;
        this.nextAttack = this.ticks + NEXT_PHASE_HOLD;
        this.busyUntil = this.ticks + NEXT_PHASE_HOLD;
        this.stance = "melee";
        this.immune = { fire: -1, shadow: -1 };
        this.ready = { fire: 0, shadow: 0 };
        if (phase === "p2") {
            this.mainGlyph = this.fx.random.bool() ? "fire" : "shadow";
            this.lastMain = this.mainGlyph;
            this.style = this.mainGlyph === "fire" ? "ranged" : "magic";
            this.nextElement = this.mainGlyph;
            this.standardsLeft = 1;
            this.shadowSlots = 0;
            this.flareSlot = this.rollFlareSlot();
        } else {
            this.style = this.lastMain === "shadow" ? "ranged" : "magic";
            this.p3Start = this.ticks;
            this.nextAttack = this.ticks + P3_FIRST;
            this.flareSpot = this.fx.random.nextInt(P3_FLARE_SPOTS.length);
            this.waveImmuneUntil = -1;
        }
    }

    private returnTile(): Tile {
        return tile(RETURN.x + this.fx.random.nextInt(RETURN.size), RETURN.z + this.fx.random.nextInt(RETURN.size));
    }

    private judgeStep() {
        if (!this.judge.alive) {
            if (this.judgeDeadAt < 0) {
                this.judgeDeadAt = this.ticks;
                this.after(RETURN_DELAY, () => {
                    this.fx.teleport(this.player, this.returnTile());
                    this.startPhase(this.phase === "judge1" ? "p2" : "p3");
                });
            }
            return;
        }
        if (this.ticks < this.judgeNext) return;
        this.judgeNext = this.ticks + JUDGE_SPEED;
        this.judgeAttacks++;
        this.fx.anim(this.judge, "seq.judgeofyama_attack");
        if (SHAKES.includes(this.judgeAttacks as 5 | 13)) {
            this.fx.message("The cavern shakes!", "ff3045");
            this.fx.hazard(this.player, this.fx.roll(SHAKE_DAMAGE), 1, "Cavern shake");
        }
        const p = this.player.tile;
        if (p.z >= FIREBALL_Z) {
            const aim = p;
            this.fx.projectile(this.judge, aim, "spotanim.firesurge_travel", FIREBALL_FLIGHT, { start: 140, end: 0, angle: 16, delay: 30, travel: FIREBALL_FLIGHT * 30 - 30 });
            this.after(FIREBALL_FLIGHT, () => {
                if (!this.atJudge) return;
                this.fx.spot("spotanim.firesurge_impact", aim);
                if (sameTile(this.player.tile, aim)) this.fx.hazard(this.player, this.fx.roll(FIREBALL), 0, "Judge's fireball");
                if (this.judge.alive && boxDistance(this.judge.tile, JUDGE_SIZE, aim) === 0) {
                    const dealt = Math.min(this.judge.hp, this.fx.roll(FIREBALL_JUDGE));
                    this.judge.hp -= dealt;
                    this.npcHits.push({ npc: this.judge, damage: dealt });
                }
            });
            return;
        }
        const ahead = STONES.filter((s) => s.z > p.z && s.z <= p.z + 6);
        const targets: Tile[] = [];
        const count = Math.min(ahead.length, 1 + this.fx.random.nextInt(2));
        while (targets.length < count) {
            const pick = ahead[this.fx.random.nextInt(ahead.length)];
            if (!targets.some((t) => sameTile(t, pick))) targets.push(pick);
        }
        for (const aim of targets) {
            this.fx.projectile(this.judge, aim, "spotanim.firesurge_travel", SURGE_FLIGHT, { start: 140, end: 0, angle: 16, delay: 30, travel: SURGE_FLIGHT * 30 - 30 });
            this.after(SURGE_FLIGHT, () => {
                if (!this.atJudge) return;
                this.fx.spot("spotanim.firesurge_impact", aim);
                if (sameTile(this.player.tile, aim)) this.fx.hazard(this.player, this.fx.roll(SURGE_DAMAGE), 0, "Fire surge");
            });
        }
    }

    /** A hit on the Judge: always a max hit, but nothing through its prayers; it then prays against what hit it. */
    hitJudge(damage: number, style: "melee" | "ranged" | "magic"): number {
        const blocked = style === "ranged" || style === this.judgePrayers;
        const dealt = blocked ? 0 : Math.min(this.judge.hp, damage);
        this.judge.hp -= dealt;
        if (style !== "ranged") this.judgePrayers = style;
        return dealt;
    }

    /** A hit on Yama: it sets his stance, and between a phase threshold and the teleport he takes half. */
    hitYama(damage: number, style: "melee" | "ranged" | "magic"): number {
        if (!this.fighting) return 0;
        this.stance = style === "melee" ? "melee" : "magic";
        const taken = this.transition || this.slamming ? Math.floor(damage * TRANSITION_RESIST) : damage;
        const dealt = Math.min(this.yama.hp, taken);
        this.yama.hp -= dealt;
        return dealt;
    }

    hitFlare(flare: Flare, damage: number, afflicts: boolean): number {
        const dealt = Math.min(flare.npc.hp, damage);
        flare.npc.hp -= dealt;
        if (afflicts) flare.afflicted = true;
        return dealt;
    }

    private die() {
        this.killedAt = this.ticks;
        this.phase = "dead";
        this.clearArena();
        this.say(SAY.win);
        this.fx.anim(this.yama, "seq.npc_yama01_despawn01");
    }

    /** Practice: jump to a phase with full checks skipped (sets his hitpoints to the phase's top). */
    skipTo(phase: "p2" | "p3" | "judge1") {
        if (phase === "judge1") {
            this.yama.hp = PHASE_HP[0];
            this.transition = true;
            this.nextAttack = this.ticks;
            return;
        }
        this.clearArena();
        this.yama.hp = phase === "p2" ? PHASE_HP[0] : PHASE_HP[1];
        this.fx.teleport(this.player, this.returnTile());
        this.startPhase(phase);
    }
}

