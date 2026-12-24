import { Tile } from "./tile.js";

export type Protection = "melee" | "missiles" | "magic";

export type CombatStyle = "melee" | "ranged" | "magic";

export type Stat = "attack" | "strength" | "defence" | "ranged" | "magic" | "prayer";

export class SimPlayer {
    /** Told of every protection check an attack makes (the site's prayer overlay listens). */
    static onPrayerCheck: ((player: SimPlayer, protection: Protection, prayed: boolean) => void) | null = null;

    tile: Tile;
    hp: number;
    readonly stats: Record<Stat, number>;
    overhead: Protection | null = null;
    frozenTicks = 0;
    /** Ticks during which the player can't keep or turn on any prayer. */
    prayerLockTicks = 0;
    /** Ticks during which the player can't keep or turn on a protection prayer; other prayers stay on. */
    protectionLockTicks = 0;
    poison = 0;

    constructor(
        readonly name: string,
        start: Tile,
        readonly maxHp = 99,
        readonly baseStats: Record<Stat, number> = {
            attack: 99,
            strength: 99,
            defence: 99,
            ranged: 99,
            magic: 99,
            prayer: 99,
        },
    ) {
        this.tile = start;
        this.hp = maxHp;
        this.stats = { ...baseStats };
    }

    get alive(): boolean {
        return this.hp > 0;
    }

    /** Whether an attack against [p] is prayed; only attacks ask (choosing an attack reads [overhead]). */
    protects(p: Protection): boolean {
        const prayed = this.overhead === p;
        SimPlayer.onPrayerCheck?.(this, p, prayed);
        return prayed;
    }

    drain(stat: Stat, amount: number): void {
        this.stats[stat] = Math.max(0, this.stats[stat] - amount);
    }
}

export class SimNpc {
    hp: number;

    constructor(
        readonly type: string,
        public tile: Tile,
        readonly maxHp: number,
    ) {
        this.hp = maxHp;
    }

    get alive(): boolean {
        return this.hp > 0;
    }

    heal(amount: number): void {
        this.hp = Math.min(this.maxHp, this.hp + amount);
    }
}
