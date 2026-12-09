import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile } from "../../core/tile.js";
import { CoxScaling } from "../scaling.js";

export const DEMON_SIZE = 2;
export const DEMON_BASE_HP = 140;
const SOLO_KINDLING = 54;
const KINDLING_PER_PLAYER = 0.5;
const MAX_FIENDS = 4;
const FIEND_TICKS = range(3, 4);
const FIEND_ODDS = 6;
const FIRE_PERCENT = 250;
const DEMONBANE_PERCENT = 115;
const OTHER_PERCENT = 33;
const LIGHT_MIN = 8;
const LIGHT_MAX = 78;
const KINDLING_LEVELS = 12;
const MAX_KINDLING = 8;
const MIN_DEPLETE_ODDS = 3;
const DEMON_ROOM_DEPLETE_FACTOR = 5;
/** A stack of raid kindling holds at most 28 (wiki). */
export const KINDLING_STACK = 28;

export type DemonAttack = "snowball" | "burst";
export type DemonHitKind = "fire" | "demonbane" | "other";

export class Brazier {
    kindling = 0;
    lit = false;

    constructor(readonly tile: Tile) {}
}

class Fiend {
    next = 0;

    constructor(
        readonly npc: SimNpc,
        readonly brazier: Brazier,
    ) {}
}

const chebyshev = (a: Tile, b: Tile) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));

/** Chance in 100 of lighting a full brazier on one try, by Firemaking level. */
export function lightChance(firemaking: number): number {
    const level = Math.min(99, Math.max(1, firemaking));
    return LIGHT_MIN + Math.floor(((LIGHT_MAX - LIGHT_MIN) * (level - 1)) / 98);
}

/** Kindling cut from a sapling in one chop: 1 up to level / 12 (at most 8). */
export function kindlingYield(fx: Fx, woodcutting: number): number {
    const most = Math.min(MAX_KINDLING, Math.floor(woodcutting / KINDLING_LEVELS));
    return Math.max(1, fx.roll(range(0, most)));
}

/** One in max(3, 2 x party) per chop, five times rarer in the ice demon's room (wiki). */
export function saplingDepleteOdds(partySize: number): number {
    return Math.max(MIN_DEPLETE_ODDS, 2 * partySize) * DEMON_ROOM_DEPLETE_FACTOR;
}

/**
 * The ice demon sits frozen behind four braziers. Raiders fill each with its share of kindling and
 * light it; while lit, each icefiend (one per raider, up to four) beside a brazier tries every 3-4
 * ticks, one time in six, to pull a kindling out, and an empty brazier goes out. With all four
 * burning at once the demon thaws and fights: it reads the overhead and throws the attack that
 * prayer is set against, both splashing the 3x3 round the target's tile. It takes a third of most
 * damage, 115% from demonbane and 250% from fire spells. Port of IceDemonRoom and IceDemon in
 * content/raids/cox.
 */
export class IceDemonFight {
    readonly demon: SimNpc;
    readonly braziers: Brazier[];
    readonly fiends: Fiend[];
    readonly perBrazier: number;
    thawed = false;
    private ticks = 0;

    constructor(
        private readonly fx: Fx,
        scaling: CoxScaling,
        spots: { demon: Tile; braziers: readonly Tile[]; fiends: readonly Tile[] },
    ) {
        this.demon = new SimNpc("npc.raids_icedemon_combat", spots.demon, scaling.hitpoints(DEMON_BASE_HP));
        this.braziers = spots.braziers.map((t) => new Brazier(t));
        const fiendCount = Math.min(MAX_FIENDS, Math.max(1, scaling.partySize));
        this.fiends = spots.fiends.slice(0, fiendCount).map((tile) => {
            const brazier = this.braziers.reduce((a, b) => (chebyshev(b.tile, tile) < chebyshev(a.tile, tile) ? b : a));
            return new Fiend(new SimNpc("npc.raids_icefiend", tile, 1), brazier);
        });
        const total = Math.floor(SOLO_KINDLING * (1 + KINDLING_PER_PLAYER * (scaling.partySize - 1)));
        this.perBrazier = Math.ceil(total / Math.max(1, this.braziers.length));
    }

    get cleared(): boolean {
        return !this.demon.alive;
    }

    remaining(brazier: Brazier): number {
        return Math.max(0, this.perBrazier - brazier.kindling);
    }

    /** Adds up to [amount] kindling to an unlit brazier; returns how much it took. */
    feed(brazier: Brazier, amount: number): number {
        if (brazier.lit || this.thawed) return 0;
        const taken = Math.min(amount, this.remaining(brazier));
        brazier.kindling += taken;
        return taken;
    }

    /** One try at lighting a full, unlit brazier; true once it burns. */
    light(brazier: Brazier, firemaking: number): boolean {
        if (brazier.lit || this.thawed || this.remaining(brazier) > 0) return false;
        if (this.fx.random.nextInt(100) >= lightChance(firemaking)) return false;
        brazier.lit = true;
        this.fx.message("The brazier roars into life.");
        return true;
    }

    tick(): void {
        if (this.thawed) return;
        this.ticks++;
        for (const fiend of this.fiends) {
            if (this.ticks < fiend.next) continue;
            fiend.next = this.ticks + this.fx.roll(FIEND_TICKS);
            const brazier = fiend.brazier;
            if (!brazier.lit || this.fx.random.nextInt(FIEND_ODDS) !== 0) continue;
            brazier.kindling--;
            if (brazier.kindling <= 0) {
                brazier.kindling = 0;
                brazier.lit = false;
                this.fx.message("An icefiend puts out a brazier!");
            }
        }
        if (this.braziers.length && this.braziers.every((b) => b.lit)) {
            this.thawed = true;
            this.fx.message("The ice demon breaks free of the ice!");
        }
    }

    /** Snowballs against Protect from Missiles, Ice Burst against Protect from Magic (wiki), else either. */
    chooseAttack(player: SimPlayer): DemonAttack {
        if (player.overhead === "missiles") return "snowball";
        if (player.overhead === "magic") return "burst";
        return this.fx.random.nextInt(2) === 0 ? "snowball" : "burst";
    }

    hit(rolled: number, kind: DemonHitKind): number {
        if (!this.thawed || !this.demon.alive) return 0;
        const percent = kind === "fire" ? FIRE_PERCENT : kind === "demonbane" ? DEMONBANE_PERCENT : OTHER_PERCENT;
        const damage = Math.min(this.demon.hp, Math.floor((Math.max(0, rolled) * percent) / 100));
        this.demon.hp -= damage;
        return damage;
    }
}
