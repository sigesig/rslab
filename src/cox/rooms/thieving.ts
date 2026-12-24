import { Fx } from "../../core/fx.js";
import { SimPlayer } from "../../core/actors.js";
import { Tile } from "../../core/tile.js";
import { CoxScaling } from "../scaling.js";

export type ChestContents = "grubs" | "bats" | "poison";

const SOLO_GRUBS = 30;
const GRUBS_PER_RAIDER = 16;
const POISON_CHESTS = 3;
const MIN_BATS = 5;
const MAX_BATS = 25;
const POISON_MIN = 1;
const POISON_MAX = 3;
/** Cavern grubs stack to 28 (wiki). */
export const GRUB_STACK = 28;
/** Guess (docs/quirks.md): an opened chest locks itself again after this many ticks. */
export const RELOCK_TICKS = 8;
/** Guess (docs/quirks.md): the scavenger eats one grub from the trough every this many ticks. */
export const EAT_TICKS = 2;
/** Wiki: hunger starts coming back after 60 seconds without food. */
export const HUNGER_DELAY = 100;
/** Guess (docs/quirks.md): then one grub's worth of hunger returns every this many ticks. */
export const HUNGER_TICKS = 10;

/** Wiki (Mod Ash): 30 grubs solo, else 16 a raider. */
export function grubsNeeded(partySize: number): number {
    return partySize <= 1 ? SOLO_GRUBS : GRUBS_PER_RAIDER * partySize;
}

/**
 * Chance in 256 to pick a chest lock on one tick (Mod Ash): 39% at level 1 rising to 61% at 99
 * (the wiki's skilling chart, 99/256 to 155/256), plus 21 points with a lockpick.
 */
export function pickChance(thieving: number, lockpick: boolean): number {
    const level = Math.max(1, Math.min(99, thieving));
    const [low, high] = lockpick ? [153, 209] : [99, 155];
    return 1 + Math.floor((low * (99 - level)) / 98 + (high * (level - 1)) / 98 + 0.5);
}

/** Mod Ash: roll 0..thieving/25, then raise to the minimum (1, or 2 from level 95). */
export function grubsFromChest(fx: Fx, thieving: number): number {
    const max = Math.floor(thieving / 25);
    const min = thieving >= 95 ? 2 : 1;
    return Math.max(min, fx.random.nextInt(max + 1));
}

/** One psykk bat a raider, at least five and at most 25 (Mod Ash). */
export function batsFor(partySize: number): number {
    return Math.min(MAX_BATS, Math.max(MIN_BATS, partySize));
}

export interface Chest {
    tile: Tile;
    contents: ChestContents;
    openUntil: number;
}

/**
 * The creature keeper's room: chests to pick for cavern grubs (one roost of psykk bats, three that
 * puff poison at whoever stands beside them), and a corrupted scavenger blocking the way that eats
 * grubs from its trough until it is full and falls asleep. Picking is tried every tick until it
 * works; a chest locks itself again a little after it opens. Port of ThievingRoom in
 * content/raids/cox, rules per the wiki.
 */
export class ThievingFight {
    readonly chests: Chest[];
    readonly needed: number;
    fed = 0;
    trough = 0;
    asleep = false;
    cycle = 0;
    private lastMeal = 0;
    private nextBite = 0;
    private readonly partySize: number;

    constructor(
        private readonly fx: Fx,
        scaling: CoxScaling,
        tiles: readonly Tile[],
    ) {
        this.needed = grubsNeeded(scaling.partySize);
        this.partySize = scaling.partySize;
        const order = tiles.map((tile) => ({ tile, key: fx.random.nextInt(1 << 30) })).sort((a, b) => a.key - b.key);
        this.chests = order.map(({ tile }, i) => ({ tile, contents: i === 0 ? "bats" : i <= POISON_CHESTS ? "poison" : "grubs", openUntil: 0 }));
    }

    get cleared(): boolean {
        return this.asleep;
    }

    isOpen(chest: Chest): boolean {
        return this.cycle < chest.openUntil;
    }

    /** One tick's lock-picking attempt; true when the lock gives. */
    pick(thieving: number, lockpick: boolean): boolean {
        return this.fx.random.nextInt(256) < pickChance(thieving, lockpick);
    }

    /**
     * Opens [chest] for [player]: returns what they find (grubs or bats to take), or null for a
     * poison chest, which hurts everyone beside it.
     */
    open(chest: Chest, player: SimPlayer, thieving: number): { grubs: number; bats: number } | null {
        if (this.isOpen(chest)) return { grubs: 0, bats: 0 };
        chest.openUntil = this.cycle + RELOCK_TICKS;
        if (chest.contents === "poison") {
            if (Math.max(Math.abs(player.tile.x - chest.tile.x), Math.abs(player.tile.z - chest.tile.z)) <= 1)
                this.fx.hazard(player, POISON_MIN + this.fx.random.nextInt(POISON_MAX - POISON_MIN + 1), 0, "Poison chest");
            this.fx.message("A cloud of poison bursts out of the chest.");
            return null;
        }
        if (chest.contents === "bats") {
            chest.contents = "grubs";
            return { grubs: 0, bats: batsFor(this.partySize) };
        }
        return { grubs: grubsFromChest(this.fx, thieving), bats: 0 };
    }

    /** Tips [grubs] into the trough; the scavenger takes them from there. Returns how many went in. */
    deposit(grubs: number): number {
        if (this.asleep || grubs <= 0) return 0;
        this.trough += grubs;
        return grubs;
    }

    /** One tick: the scavenger eats from the trough, or grows hungry again after a minute unfed. Returns true on a bite. */
    tick(): boolean {
        this.cycle++;
        if (this.asleep) return false;
        if (this.trough > 0 && this.cycle >= this.nextBite) {
            this.trough--;
            this.fed++;
            this.lastMeal = this.cycle;
            this.nextBite = this.cycle + EAT_TICKS;
            if (this.fed >= this.needed) {
                this.asleep = true;
                this.fx.message("The corrupted scavenger is full and falls asleep.");
            }
            return true;
        }
        if (this.trough === 0 && this.fed > 0 && this.cycle - this.lastMeal >= HUNGER_DELAY && (this.cycle - this.lastMeal - HUNGER_DELAY) % HUNGER_TICKS === 0) this.fed--;
        return false;
    }
}
