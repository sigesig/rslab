export interface Range {
    readonly min: number;
    readonly max: number;
}

export const range = (min: number, max: number): Range => ({ min, max });

/** Seeded mulberry32, so a practice run can be replayed tick for tick from its seed. */
export class Rng {
    private state: number;

    constructor(seed: number) {
        this.state = seed >>> 0;
    }

    next(): number {
        this.state = (this.state + 0x6d2b79f5) >>> 0;
        let t = this.state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    nextInt(bound: number): number {
        return Math.floor(this.next() * bound);
    }

    bool(): boolean {
        return this.next() < 0.5;
    }

    roll(r: Range): number {
        return r.min + this.nextInt(r.max - r.min + 1);
    }

    pick<T>(items: readonly T[]): T {
        if (items.length === 0) throw new Error("pick from empty list");
        return items[this.nextInt(items.length)];
    }

    shuffle<T>(items: readonly T[]): T[] {
        const out = [...items];
        for (let i = out.length - 1; i > 0; i--) {
            const j = this.nextInt(i + 1);
            [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
    }
}

/** A fresh random seed. Every fight starts on one; only a shared link or Same seed replays a fight. */
export const randomSeed = () => (Math.random() * 2 ** 32) >>> 0;
