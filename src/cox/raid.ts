import { Rng } from "../core/rng.js";

export type CombatRoom = "tekton" | "vasa" | "guardians" | "mystics" | "shamans" | "muttadiles" | "vanguards" | "vespula";
export type PuzzleRoom = "iceDemon" | "tightrope" | "crabs" | "thieving";
export type PrepRoom = "resources" | "scavengers";
export type RaidRoom = CombatRoom | PuzzleRoom | PrepRoom | "olm";

/** The combat rooms in the order raids cycle through them (CoxRoomsTable combatOrder). */
export const COMBAT_CYCLE: readonly CombatRoom[] = ["tekton", "vasa", "guardians", "mystics", "shamans", "muttadiles", "vanguards", "vespula"];
export const PUZZLES: readonly PuzzleRoom[] = ["iceDemon", "tightrope", "crabs", "thieving"];

/** Rooms between a floor's start and finish: a small raid's floors, and a large raid's. */
export const SMALL_FLOOR_ROOMS = 5;
export const LARGE_FLOOR_ROOMS = 6;
const SMALL_RAID_COMBAT = 4;
const LARGE_RAID_COMBAT = 5;
const RAID_PUZZLES = 2;
// Guesses (sim README): how often a raid is large, has a third puzzle or a second scavenger room.
const LARGE_RAID_CHANCE = 0.08;
const THIRD_PUZZLE_CHANCE = 0.5;
const EXTRA_SCAVENGER_CHANCE = 0.33;

function shuffle<T>(rng: Rng, items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
        const j = rng.nextInt(i + 1);
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

type Slot = "combat" | "puzzle" | "scavengers" | "resources";

/**
 * A solo raid's rooms floor by floor, the way the server's CoxLayout picks them (the wiki's layout
 * rules): a small raid's floors hold five rooms, a large raid's six; every floor has one resource
 * room and one scavenger room, and the rest are combat rooms (in cycle order from a random start,
 * either direction) and puzzles, four combat rooms and two puzzles in a small raid, five and two or
 * three in a large one. A small raid sometimes trades one of them for a second scavenger room, but
 * never its last puzzle. The first scavenger room comes before the first puzzle. The Great Olm follows.
 */
export function planRaid(rng: Rng): RaidRoom[][] {
    const puzzles = shuffle(rng, [...PUZZLES]);
    const large = rng.next() < LARGE_RAID_CHANCE;
    const floorRooms = large ? LARGE_FLOOR_ROOMS : SMALL_FLOOR_ROOMS;

    let combatCount = large ? LARGE_RAID_COMBAT : SMALL_RAID_COMBAT;
    let puzzleCount = large && rng.next() < THIRD_PUZZLE_CHANCE ? RAID_PUZZLES + 1 : RAID_PUZZLES;
    if (!large && rng.next() < EXTRA_SCAVENGER_CHANCE) {
        if (rng.bool()) combatCount--;
        else puzzleCount--;
    }
    const slots = 2 * (floorRooms - 2);
    const challenges = shuffle<Slot>(rng, [
        ...Array<Slot>(combatCount).fill("combat"),
        ...Array<Slot>(puzzleCount).fill("puzzle"),
        ...Array<Slot>(slots - combatCount - puzzleCount).fill("scavengers"),
    ]);
    const fixed: Slot[] = ["resources", "scavengers"];
    const upper = shuffle(rng, [...fixed, ...challenges.slice(0, slots / 2)]);
    const lower = shuffle(rng, [...fixed, ...challenges.slice(slots / 2)]);
    const firstPuzzle = upper.indexOf("puzzle");
    const firstScavenger = upper.indexOf("scavengers");
    if (firstPuzzle >= 0 && firstPuzzle < firstScavenger) [upper[firstPuzzle], upper[firstScavenger]] = ["scavengers", "puzzle"];

    let combatIndex = rng.nextInt(COMBAT_CYCLE.length);
    const combatStep = rng.bool() ? 1 : -1;
    const room = (slot: Slot): RaidRoom => {
        if (slot === "combat") {
            const next = COMBAT_CYCLE[combatIndex];
            combatIndex = (combatIndex + combatStep + COMBAT_CYCLE.length) % COMBAT_CYCLE.length;
            return next;
        }
        return slot === "puzzle" ? puzzles.shift()! : slot;
    };
    return [upper.map(room), lower.map(room), ["olm"]];
}

/** The rooms of a plan the sim plays, in order: prep rooms are left out (the loadout is the prep). */
export function playable(plan: RaidRoom[][]): RaidRoom[] {
    return plan.flat().filter((room) => room !== "resources" && room !== "scavengers");
}
