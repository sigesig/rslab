import { Rng } from "../core/rng.js";
import { Invocations } from "./invocations.js";

export type ToaPathName = "scabaras" | "het" | "apmeken" | "crondis";
export type ToaRoom = "scabaras" | "kephri" | "het" | "akkha" | "apmeken" | "baba" | "crondis" | "zebak" | "wardens" | "wardensFinal";

/** Each path's puzzle room, then its boss. */
export const PATH_ROOMS: Record<ToaPathName, readonly [ToaRoom, ToaRoom]> = {
    scabaras: ["scabaras", "kephri"],
    het: ["het", "akkha"],
    apmeken: ["apmeken", "baba"],
    crondis: ["crondis", "zebak"],
};

export const PATHS: readonly ToaPathName[] = ["scabaras", "het", "apmeken", "crondis"];

/** The helpful spirit offers supplies once this many paths are done. */
export const SUPPLY_OFFERS_AFTER: readonly number[] = [2, 4];

export interface ToaStep {
    room: ToaRoom;
    path: ToaPathName | null;
    /** The room's path level (0 for the Wardens, who aren't path scaled). */
    level: number;
    /** The spirit has supplies waiting in the Nexus before this room. */
    supplies: boolean;
}

/**
 * A solo raid's rooms in order: the four paths in a random order (a raider picks one in the Nexus,
 * each puzzle before its boss), then the Wardens. Path levels follow the server's Nexus: every visit
 * raises each unfinished path by the Pathseeker/finder/master base, and Walk the Path adds one to
 * two random unfinished paths after the first path and one after the second and third.
 */
export function planToa(rng: Rng, invocations: Invocations): ToaStep[] {
    const order = [...PATHS];
    for (let i = order.length - 1; i > 0; i--) {
        const j = rng.nextInt(i + 1);
        [order[i], order[j]] = [order[j], order[i]];
    }
    const base = invocations.pathLevelStep;
    const walk = invocations.has("walk_the_path");
    const increases = Object.fromEntries(PATHS.map((p) => [p, base])) as Record<ToaPathName, number>;
    const levels = Object.fromEntries(PATHS.map((p) => [p, 0])) as Record<ToaPathName, number>;
    const steps: ToaStep[] = [];
    const done: ToaPathName[] = [];
    const nexus = () => {
        if (walk) {
            const rolls = done.length === 1 ? 2 : done.length === 2 || done.length === 3 ? 1 : 0;
            const remaining = PATHS.filter((p) => !done.includes(p));
            for (let i = remaining.length - 1; i > 0; i--) {
                const j = rng.nextInt(i + 1);
                [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
            }
            for (const p of remaining.slice(0, rolls)) increases[p]++;
        }
        for (const p of PATHS) levels[p] += increases[p];
    };
    for (const path of order) {
        nexus();
        const supplies = SUPPLY_OFFERS_AFTER.includes(done.length);
        const [puzzle, boss] = PATH_ROOMS[path];
        steps.push({ room: puzzle, path, level: levels[path], supplies });
        steps.push({ room: boss, path, level: levels[path], supplies: false });
        done.push(path);
    }
    nexus();
    steps.push({ room: "wardens", path: null, level: 0, supplies: SUPPLY_OFFERS_AFTER.includes(done.length) });
    steps.push({ room: "wardensFinal", path: null, level: 0, supplies: false });
    return steps;
}
