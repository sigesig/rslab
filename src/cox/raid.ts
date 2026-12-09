import { Rng } from "../core/rng.js";

export type CombatRoom = "tekton" | "vasa" | "guardians" | "mystics" | "shamans" | "muttadiles" | "vanguards" | "vespula";
export type PuzzleRoom = "iceDemon" | "tightrope" | "crabs" | "thieving";
export type PrepRoom = "resources" | "scavengers";
export type RaidRoom = CombatRoom | PuzzleRoom | PrepRoom | "olm";

/** The combat rooms in the order raids cycle through them (CoxRoomsTable combatOrder). */
export const COMBAT_CYCLE: readonly CombatRoom[] = ["tekton", "vasa", "guardians", "mystics", "shamans", "muttadiles", "vanguards", "vespula"];
export const PUZZLES: readonly PuzzleRoom[] = ["iceDemon", "tightrope", "crabs", "thieving"];

/** Rooms between a floor's start and finish: a regular raid's floors, and a large raid's. */
export const REGULAR_FLOOR_ROOMS = 5;
export const LARGE_FLOOR_ROOMS = 6;
const MEDIUM_RAID_COMBAT = 4;
const MEDIUM_RAID_PUZZLES = 2;
const LARGE_RAID_COMBAT = 5;
const LARGE_RAID_PUZZLES = 3;
// Guess (sim README): how many regular raids are small rather than medium.
const SMALL_RAID_CHANCE = 0.5;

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
 * rules): a regular raid's floors hold five rooms, a large raid's six; every floor has one resource
 * room and one scavenger room, and the rest are combat rooms (in cycle order from a random start,
 * either direction) and puzzles, five combat rooms and three puzzles in a large raid, four and two in
 * a medium one. A small raid trades one of a medium raid's for a second scavenger room, but never its
 * last puzzle. The first scavenger room comes before the first puzzle. The Great Olm follows.
 */
export function planRaid(rng: Rng, large = false): RaidRoom[][] {
    const puzzles = shuffle(rng, [...PUZZLES]);
    const floorRooms = large ? LARGE_FLOOR_ROOMS : REGULAR_FLOOR_ROOMS;

    let combatCount = large ? LARGE_RAID_COMBAT : MEDIUM_RAID_COMBAT;
    let puzzleCount = large ? LARGE_RAID_PUZZLES : MEDIUM_RAID_PUZZLES;
    if (!large && rng.next() < SMALL_RAID_CHANCE) {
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
