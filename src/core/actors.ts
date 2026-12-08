import { Tile } from "./tile.js";

export type Protection = "melee" | "missiles" | "magic";

export type CombatStyle = "melee" | "ranged" | "magic";

export type Stat = "attack" | "strength" | "defence" | "ranged" | "magic" | "prayer";

export class SimPlayer {
    tile: Tile;
    hp: number;
    readonly stats: Record<Stat, number>;
    overhead: Protection | null = null;
    frozenTicks = 0;
    /** Ticks during which the player can't keep or turn on any prayer. */
    prayerLockTicks = 0;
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

    protects(p: Protection): boolean {
        return this.overhead === p;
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
