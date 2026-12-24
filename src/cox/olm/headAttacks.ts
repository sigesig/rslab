import { Rng } from "../../core/rng.js";

/*
 * How Olm's head picks an attack, after Scim.GG's Great Olm facts (MIT, github.com/scimgg/scimgg), which come from
 * recorded live raids. The cooldowns count head attacks, not ticks; turning the head isn't an attack.
 */

export type Power = "acid" | "flame" | "crystal";
export type PowerAttack = "acid-drip" | "acid-spray" | "fire-wall" | "deep-burn" | "target-crystals" | "crystal-bombs";
export type HeadAttack = { kind: "power"; attack: PowerAttack } | { kind: "siphon" } | { kind: "sphere" } | { kind: "auto" };

const LONG_COOLDOWN = 10;
const SHORT_COOLDOWN = 6;
const SIPHON_COOLDOWN = 10;
/** No two power attacks (or one after a siphon) within this many head attacks. */
const SHARED_COOLDOWN = 3;
/** A phase never opens with a power attack: the first three head attacks are autos or spheres. */
const PHASE_START_LOCKOUT = 3;
const POWER_ODDS = 3;
const ENRAGED_POWER_ODDS = 2;
const SIPHON_ODDS = 10;
const SPHERE_ODDS = 12;

const POWER_ATTACKS: ReadonlyArray<{ attack: PowerAttack; power: Power; cooldown: number }> = [
    { attack: "acid-drip", power: "acid", cooldown: LONG_COOLDOWN },
    { attack: "acid-spray", power: "acid", cooldown: SHORT_COOLDOWN },
    { attack: "fire-wall", power: "flame", cooldown: LONG_COOLDOWN },
    { attack: "deep-burn", power: "flame", cooldown: LONG_COOLDOWN },
    { attack: "target-crystals", power: "crystal", cooldown: LONG_COOLDOWN },
    { attack: "crystal-bombs", power: "crystal", cooldown: SHORT_COOLDOWN },
];

export interface HeadState {
    /** One power, or null once every power is open (from the penultimate phase on). */
    readonly power: Power | null;
    readonly finalStand: boolean;
    readonly sphereReady: boolean;
}

/** The cooldowns of one risen head: the penultimate head keeps its own into the final stand. */
export class HeadAttacks {
    private count = 0;
    private sharedReady = 0;
    private siphonReady = 0;
    private readonly ready = new Map<PowerAttack, number>();

    /** Picks the next attack and starts its cooldown. [fits] says no to an attack that would do nothing (no cooldown then). */
    next(state: HeadState, random: Rng, fits: (attack: PowerAttack) => boolean = () => true): HeadAttack | null {
        const index = this.count++;
        const open = index >= this.sharedReady && (state.finalStand || index >= PHASE_START_LOCKOUT);
        const powers = open ? POWER_ATTACKS.filter((a) => (state.power === null || a.power === state.power) && index >= (this.ready.get(a.attack) ?? 0)) : [];
        if (powers.length > 0 && random.nextInt(state.power === null ? ENRAGED_POWER_ODDS : POWER_ODDS) === 0) {
            const chosen = random.pick(powers);
            if (!fits(chosen.attack)) return null;
            this.ready.set(chosen.attack, index + chosen.cooldown);
            this.sharedReady = index + SHARED_COOLDOWN;
            return { kind: "power", attack: chosen.attack };
        }
        if (state.finalStand && index >= this.siphonReady && random.nextInt(SIPHON_ODDS) === 0) {
            this.siphonReady = index + SIPHON_COOLDOWN;
            this.sharedReady = index + SHARED_COOLDOWN;
            return { kind: "siphon" };
        }
        if (state.sphereReady && random.nextInt(SPHERE_ODDS) === 0) return { kind: "sphere" };
        return { kind: "auto" };
    }
}
