const POISON_TICKS = 30;
const HITS_PER_STEP = 5;

/**
 * Poison on one player: it hurts every 30 ticks, starting at its strength and dropping one point
 * every five hits until it wears off. A stronger poison replaces a weaker one; a weaker one does
 * nothing.
 */
export class Poison {
    strength = 0;
    /** Ticks of immunity left (an antipoison's protection). */
    immune = 0;
    private ticks = 0;
    private hits = 0;

    apply(strength: number): void {
        if (this.immune > 0 || strength <= this.strength) return;
        if (this.strength === 0) this.ticks = 0;
        this.strength = strength;
        this.hits = 0;
    }

    /** Cures it and keeps new poison off for [immunity] ticks. */
    cure(immunity = 0): void {
        this.strength = 0;
        this.immune = Math.max(this.immune, immunity);
    }

    /** Damage dealt this tick (0 between hits). */
    tick(): number {
        if (this.immune > 0) this.immune--;
        if (this.strength <= 0) return 0;
        if (++this.ticks < POISON_TICKS) return 0;
        this.ticks = 0;
        const damage = this.strength;
        if (++this.hits % HITS_PER_STEP === 0) this.strength--;
        return damage;
    }
}
