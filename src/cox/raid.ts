import { Rng } from "../core/rng.js";

export type CombatRoom = "tekton" | "vasa" | "guardians" | "mystics" | "shamans" | "muttadiles" | "vanguards" | "vespula";
export type PuzzleRoom = "iceDemon" | "tightrope" | "crabs" | "thieving";
export type PrepRoom = "resources" | "scavengers";
export type RaidRoom = CombatRoom | PuzzleRoom | PrepRoom | "olm";

/** The combat rooms in the order raids cycle through them (CoxRoomsTable combatOrder). */
export const COMBAT_CYCLE: readonly CombatRoom[] = ["tekton", "vasa", "guardians", "mystics", "shamans", "muttadiles", "vanguards", "vespula"];
export const PUZZLES: readonly PuzzleRoom[] = ["iceDemon", "tightrope", "crabs", "thieving"];

const GRID_X = 4;
const GRID_Z = 2;
const MIN_PATH = 5;
const MAX_PATH = 7;
const FIVE_COMBAT_CHANCE = 0.08;
const THREE_PUZZLE_CHANCE = 0.05;
const MIN_ROOMS_FOR_SCAVENGER = 4;
const MAX_ATTEMPTS = 1000;

const STEPS = [
    { dx: 0, dz: 1, rotation: 0 },
    { dx: 1, dz: 0, rotation: 1 },
    { dx: 0, dz: -1, rotation: 2 },
    { dx: -1, dz: 0, rotation: 3 },
];

/** Length of a random self-avoiding walk over a floor's 4x2 room grid, as the server lays floors out. */
export function floorLength(rng: Rng): number {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const length = MIN_PATH + rng.nextInt(MAX_PATH - MIN_PATH + 1);
        const walk = [[rng.nextInt(GRID_X), rng.nextInt(GRID_Z)]];
        let entered = 0;
        while (walk.length < length) {
            const [x, z] = walk[walk.length - 1];
            const options = STEPS.filter((s) => {
                if (walk.length === 1 && s.dz !== 0) return false;
                if ((s.rotation - entered + 4) % 4 === 2) return false;
                const nx = x + s.dx;
                const nz = z + s.dz;
                return nx >= 0 && nx < GRID_X && nz >= 0 && nz < GRID_Z && !walk.some(([wx, wz]) => wx === nx && wz === nz);
            });
            if (options.length === 0) break;
            const step = rng.pick(options);
            walk.push([x + step.dx, z + step.dz]);
            entered = step.rotation;
        }
        if (walk.length === length) return length;
    }
    throw new Error("Could not lay out a CoX floor.");
}

/**
 * A solo raid's rooms floor by floor, the way the server's CoxLayout picks them: each floor's
 * middle rooms hold one resource room, a scavenger room on floors of four or more, and the rest
 * combat rooms taken in cycle order (from a random start, either direction) and puzzles, four
 * combat rooms (five, 8%) and two puzzles (three, 5%) in all. The Great Olm follows.
 */
export function planRaid(rng: Rng): RaidRoom[][] {
    const upper = floorLength(rng) - 2;
    const lower = floorLength(rng) - 2;
    const puzzles = [...PUZZLES];
    for (let i = puzzles.length - 1; i > 0; i--) {
        const j = rng.nextInt(i + 1);
        [puzzles[i], puzzles[j]] = [puzzles[j], puzzles[i]];
    }
    let combatLeft = rng.next() < FIVE_COMBAT_CHANCE ? 5 : 4;
    let puzzleLeft = rng.next() < THREE_PUZZLE_CHANCE ? 3 : 2;
    const fixed = 2 + [upper, lower].filter((n) => n >= MIN_ROOMS_FOR_SCAVENGER).length;
    combatLeft = Math.min(combatLeft, upper + lower - fixed);
    puzzleLeft = Math.min(puzzleLeft, upper + lower - fixed - combatLeft);
    let combatIndex = rng.nextInt(COMBAT_CYCLE.length);
    const combatStep = rng.bool() ? 1 : -1;

    const fill = (count: number): RaidRoom[] => {
        const resourceAt = rng.nextInt(count);
        const others = Array.from({ length: count }, (_, i) => i).filter((i) => i !== resourceAt);
        const scavengerAt = count >= MIN_ROOMS_FOR_SCAVENGER ? rng.pick(others) : -1;
        const out: RaidRoom[] = [];
        for (let i = 0; i < count; i++) {
            if (i === resourceAt) {
                out.push("resources");
                continue;
            }
            if (i === scavengerAt) {
                out.push("scavengers");
                continue;
            }
            const options: ("combat" | "puzzle")[] = [];
            if (combatLeft > 0) options.push("combat");
            if (puzzleLeft > 0) options.push("puzzle");
            if (options.length === 0) {
                out.push("scavengers");
                continue;
            }
            if (rng.pick(options) === "combat") {
                out.push(COMBAT_CYCLE[combatIndex]);
                combatIndex = (combatIndex + combatStep + COMBAT_CYCLE.length) % COMBAT_CYCLE.length;
                combatLeft--;
            } else {
                out.push(puzzles.shift()!);
                puzzleLeft--;
            }
        }
        return out;
    };

    return [fill(upper), fill(lower), ["olm"]];
}

/** The rooms of a plan the sim plays, in order: prep rooms are left out (the loadout is the prep). */
export function playable(plan: RaidRoom[][]): RaidRoom[] {
    return plan.flat().filter((room) => room !== "resources" && room !== "scavengers");
}
