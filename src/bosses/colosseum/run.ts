import { ModifierKey, ModifierLevels, Offer, blasphemyDrain, doomLimit, level, offerFor, sandIsPermanent } from "./modifiers.js";

export const FINAL_WAVE = 12;

/** What each wave spawns besides the Fremennik warband (Fortis Colosseum/Strategies#Wave breakdown). */
export const WAVES: Record<number, { shaman: number; javelin: number; manticore: number; shockwave: number }> = {
    1: { shaman: 1, javelin: 0, manticore: 0, shockwave: 0 },
    2: { shaman: 1, javelin: 1, manticore: 0, shockwave: 0 },
    3: { shaman: 1, javelin: 2, manticore: 0, shockwave: 0 },
    4: { shaman: 1, javelin: 0, manticore: 1, shockwave: 0 },
    5: { shaman: 1, javelin: 1, manticore: 1, shockwave: 0 },
    6: { shaman: 1, javelin: 2, manticore: 1, shockwave: 0 },
    7: { shaman: 0, javelin: 1, manticore: 1, shockwave: 1 },
    8: { shaman: 0, javelin: 2, manticore: 1, shockwave: 1 },
    9: { shaman: 0, javelin: 1, manticore: 2, shockwave: 0 },
    10: { shaman: 0, javelin: 2, manticore: 2, shockwave: 0 },
    11: { shaman: 0, javelin: 1, manticore: 2, shockwave: 1 },
};

export type Reinforcement = "jaguar" | "shaman" | "minotaur";

/** Reinforcements 40 seconds into a wave: jaguar on 1-3, jaguar and shaman on 4-6, minotaur on 7-9, minotaur and shaman on 10-11. */
export function reinforcementsOf(wave: number): Reinforcement[] {
    if (wave <= 3) return ["jaguar"];
    if (wave <= 6) return ["shaman", "jaguar"];
    if (wave <= 9) return ["minotaur"];
    if (wave <= 11) return ["minotaur", "shaman"];
    return [];
}

/** Ticks into a wave the reinforcements walk in. */
export const REINFORCEMENT_TICKS = 66;

export type Phase = "choosing" | "countdown" | "active" | "won" | "lost";

/**
 * One Colosseum run: which wave, the modifiers picked so far, the offer on the table and Doom stacks.
 * The engine side asks it what to do; it never touches the engine.
 */
export class ColosseumRun {
    wave: number;
    levels: ModifierLevels;
    phase: Phase = "choosing";
    offer: Offer[];
    doom = 0;
    /** Ticks each cleared wave took. */
    readonly splits: number[] = [];
    waveTicks = 0;
    /** Modifiers in the order they were picked, with the wave they were picked for. */
    readonly picks: { wave: number; key: ModifierKey; level: number }[] = [];

    constructor(
        startWave: number,
        levels: ModifierLevels,
        private readonly random: () => number,
    ) {
        this.wave = startWave;
        this.levels = { ...levels };
        // A Sol-only start goes in with the modifiers it was given: no offer on the table.
        if (startWave === FINAL_WAVE) {
            this.offer = [];
            this.phase = "countdown";
        } else {
            this.offer = offerFor(this.wave, this.levels, this.random);
        }
    }

    get isSol() {
        return this.wave === FINAL_WAVE;
    }

    /** Takes offer [index]; the wave starts counting down. */
    pick(index: number): Offer | null {
        if (this.phase !== "choosing") return null;
        const chosen = this.offer[index];
        if (!chosen) return null;
        this.levels[chosen.key] = chosen.level;
        this.picks.push({ wave: this.wave, ...chosen });
        this.offer = [];
        this.phase = "countdown";
        return chosen;
    }

    start() {
        if (this.phase === "countdown") {
            this.phase = "active";
            this.waveTicks = 0;
            this.doom = 0;
        }
    }

    tick() {
        if (this.phase === "active") this.waveTicks++;
    }

    /** The wave's last enemy is gone: the next offer goes up, or the run is won. Doom stacks stay until the next wave starts. */
    cleared() {
        if (this.phase !== "active") return;
        this.splits.push(this.waveTicks);
        if (this.wave >= FINAL_WAVE) {
            this.phase = "won";
            return;
        }
        this.wave++;
        this.offer = offerFor(this.wave, this.levels, this.random);
        this.phase = "choosing";
    }

    /**
     * The player took [damage] from an enemy in [hits] hits ([doomStacks] stacks: a javelin special is worth 2).
     * Returns the prayer Blasphemy drains and whether Doom kills them.
     */
    hurt(damage: number, doomStacks: number): { prayerDrain: number; doomed: boolean } {
        if (this.phase !== "active" && this.phase !== "won") return { prayerDrain: 0, doomed: false };
        if (damage > 0 && level(this.levels, "doom") > 0) this.doom += doomStacks;
        return {
            prayerDrain: blasphemyDrain(level(this.levels, "blasphemy"), damage),
            doomed: this.doom >= doomLimit(level(this.levels, "doom")),
        };
    }

    get doomLimit() {
        return doomLimit(level(this.levels, "doom"));
    }

    get sandPermanent() {
        return sandIsPermanent(this.levels);
    }

    lose() {
        this.phase = "lost";
    }
}
