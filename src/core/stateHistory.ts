/**
 * Tick-by-tick history of a live object graph, so a fight can be wound back to any recorded tick and played on.
 *
 * Every object reachable from the roots is remembered by identity: a capture stores an object's own values only
 * when they changed since the last capture, and a restore writes each object's values back into the same object.
 * Nothing is copied into new objects, so closures, timers and render-side maps that hold on to game objects
 * still point at the right ones after a restore. Objects made after the restored tick just drop out of the
 * graph again.
 */

/** Values that are kept by reference and never walked: render objects, DOM, buffers, frozen data. */
export type OpaqueTest = (value: object) => boolean;

const enum Kind {
    Plain,
    List,
    Keyed,
    Members,
    Numbers,
    Script,
}

interface Track {
    readonly kind: Kind;
    readonly ticks: number[];
    readonly records: unknown[][];
    /** Tick of the capture that last visited this object (each object is recorded once per capture). */
    seen: number;
}

interface TypedArray {
    readonly length: number;
    readonly [index: number]: number | bigint;
    slice(): TypedArray;
}

/** A typed array past this length is treated as fixed data. */
const MAX_TYPED_LENGTH = 1 << 20;

const EMPTY_TEST: OpaqueTest = () => false;

function isTyped(value: object): value is object & TypedArray {
    return ArrayBuffer.isView(value) && !(value instanceof DataView);
}

/** A suspended generator: its place and locals can't be read, only how many steps it has taken. */
interface Steps {
    steps: number;
    ended: boolean;
}

const scripts = new WeakMap<object, Steps>();

function isGenerator(value: object): value is Generator {
    return Object.prototype.toString.call(value) === "[object Generator]";
}

/** Counts a generator's steps from now on (its own next/return/throw wrap the shared ones). */
function counted(script: Generator): Steps {
    let steps = scripts.get(script);
    if (steps) return steps;
    const counter: Steps = { steps: 0, ended: false };
    steps = counter;
    scripts.set(script, counter);
    const next = script.next.bind(script);
    const end = script.return.bind(script);
    const done = { done: true, value: undefined } as IteratorResult<unknown, void>;
    Object.defineProperty(script, "next", {
        configurable: true,
        value: (...args: [] | [unknown]) => {
            if (counter.ended) return done;
            counter.steps++;
            return next(...args);
        },
    });
    Object.defineProperty(script, "return", {
        configurable: true,
        value: (value: void) => {
            counter.ended = true;
            return end(value);
        },
    });
    return counter;
}

function kindOf(value: object): Kind {
    if (isGenerator(value)) return Kind.Script;
    if (Array.isArray(value)) return Kind.List;
    if (value instanceof Map) return Kind.Keyed;
    if (value instanceof Set) return Kind.Members;
    if (isTyped(value)) return Kind.Numbers;
    return Kind.Plain;
}

/** True for values no capture ever walks into, whatever the caller's own test says. */
export function alwaysOpaque(value: object): boolean {
    if (typeof value === "function") return true;
    if (isGenerator(value)) return false;
    if (value instanceof ArrayBuffer || value instanceof DataView) return true;
    if (isTyped(value) && value.length > MAX_TYPED_LENGTH) return true;
    if (value instanceof Promise || value instanceof WeakMap || value instanceof WeakSet || value instanceof RegExp || value instanceof Date) return true;
    if (typeof EventTarget !== "undefined" && value instanceof EventTarget) return true;
    return Object.isFrozen(value);
}

function sameRecord(record: unknown[], next: unknown[]): boolean {
    if (record.length !== next.length) return false;
    for (let i = 0; i < next.length; i++) if (!Object.is(record[i], next[i])) return false;
    return true;
}

function sameNumbers(record: unknown[], value: TypedArray): boolean {
    const numbers = record[0] as TypedArray;
    if (numbers.length !== value.length) return false;
    for (let i = 0; i < value.length; i++) if (!Object.is(numbers[i], value[i])) return false;
    return true;
}

/** Index of the last entry of [ticks] at or before [tick], or -1. */
export function lastAtOrBefore(ticks: readonly number[], tick: number): number {
    let low = 0;
    let high = ticks.length - 1;
    let found = -1;
    while (low <= high) {
        const middle = (low + high) >> 1;
        if (ticks[middle] <= tick) {
            found = middle;
            low = middle + 1;
        } else high = middle - 1;
    }
    return found;
}

export interface RootSlot {
    get(): unknown;
    set(value: unknown): void;
}

export class StateHistory {
    private readonly tracks = new Map<object, Track>();
    private readonly slotTicks: number[] = [];
    private readonly slotValues: unknown[][] = [];
    /** Values held across all records; past the budget, captures stop and the history ends at its last tick. */
    private stored = 0;
    private last = -1;
    full = false;

    /**
     * [roots] lists the graph's entry points each capture (the region, the player, pending actions);
     * [slots] are single values outside any walked object (a static list, a world counter) that a restore
     * puts back too; [opaque] marks objects kept by reference only; properties named in [liveKeys] (render data
     * a unit caches, say) are neither recorded nor put back: they keep whatever they hold now.
     */
    constructor(
        private readonly roots: () => readonly object[],
        private readonly slots: readonly RootSlot[] = [],
        private readonly opaque: OpaqueTest = EMPTY_TEST,
        private readonly budget = 40_000_000,
        private readonly liveKeys: ReadonlySet<string> = new Set(),
    ) {}

    /** The ticks a restore can go back to: from the first capture to the last. */
    get firstTick(): number {
        return this.slotTicks[0] ?? -1;
    }

    get lastTick(): number {
        return this.last;
    }

    get objects(): number {
        return this.tracks.size;
    }

    get size(): number {
        return this.stored;
    }

    has(tick: number): boolean {
        return this.slotTicks.length > 0 && tick >= this.firstTick && tick <= this.last;
    }

    /** Records the graph as it stands at [tick] (ticks only go up). */
    capture(tick: number) {
        if (this.full || tick <= this.last) return;
        const stack: object[] = [...this.roots()];
        const slotValues = this.slots.map((slot) => slot.get());
        for (const value of slotValues) if (value !== null && typeof value === "object") stack.push(value);
        this.slotTicks.push(tick);
        this.slotValues.push(slotValues);
        this.stored += slotValues.length;
        while (stack.length > 0) {
            const value = stack.pop()!;
            let track = this.tracks.get(value);
            if (track?.seen === tick) continue;
            if (!track) {
                if (alwaysOpaque(value) || this.opaque(value)) continue;
                track = { kind: kindOf(value), ticks: [], records: [], seen: tick };
                this.tracks.set(value, track);
            }
            track.seen = tick;
            const previous = track.records[track.records.length - 1];
            let record: unknown[] | null;
            switch (track.kind) {
                case Kind.Numbers: {
                    const numbers = value as TypedArray;
                    record = previous && sameNumbers(previous, numbers) ? null : [numbers.slice()];
                    if (record) this.stored += numbers.length;
                    break;
                }
                case Kind.Script: {
                    const steps = counted(value as Generator).steps;
                    record = previous && previous[0] === steps ? null : [steps];
                    if (record) this.stored++;
                    break;
                }
                case Kind.List:
                    record = (value as unknown[]).slice();
                    break;
                case Kind.Keyed: {
                    record = [];
                    for (const [key, entry] of value as Map<unknown, unknown>) record.push(key, entry);
                    break;
                }
                case Kind.Members:
                    record = [...(value as Set<unknown>)];
                    break;
                default: {
                    record = [];
                    const object = value as Record<string, unknown>;
                    for (const key of Object.keys(object)) {
                        if (this.liveKeys.has(key)) continue;
                        const entry = object[key];
                        record.push(key, entry);
                        if (entry !== null && typeof entry === "object") stack.push(entry);
                    }
                }
            }
            if (track.kind !== Kind.Numbers && track.kind !== Kind.Script) {
                if (track.kind !== Kind.Plain) for (const entry of record!) if (entry !== null && typeof entry === "object") stack.push(entry);
                if (previous && sameRecord(previous, record!)) record = null;
                else this.stored += record!.length;
            }
            if (record) {
                track.ticks.push(tick);
                track.records.push(record);
            }
        }
        this.last = tick;
        if (this.stored > this.budget) this.full = true;
    }

    /** Puts every recorded object back the way it was at [tick]; false when [tick] isn't in the history. */
    restore(tick: number): boolean {
        if (!this.has(tick)) return false;
        for (const [value, track] of this.tracks) {
            const index = lastAtOrBefore(track.ticks, tick);
            if (index < 0) continue;
            write(value, track.kind, track.records[index], this.liveKeys);
        }
        const slotIndex = lastAtOrBefore(this.slotTicks, tick);
        this.slots.forEach((slot, i) => slot.set(this.slotValues[slotIndex][i]));
        return true;
    }
}

function write(value: object, kind: Kind, record: unknown[], liveKeys: ReadonlySet<string>) {
    switch (kind) {
        case Kind.Script: {
            // A generator can't step back: one that went on past the tick ends here, so its owner moves on.
            const steps = scripts.get(value);
            if (steps && steps.steps !== record[0]) steps.ended = true;
            return;
        }
        case Kind.Numbers:
            (value as { set(source: unknown): void }).set(record[0]);
            return;
        case Kind.List: {
            const list = value as unknown[];
            list.length = record.length;
            for (let i = 0; i < record.length; i++) list[i] = record[i];
            return;
        }
        case Kind.Keyed: {
            const map = value as Map<unknown, unknown>;
            map.clear();
            for (let i = 0; i < record.length; i += 2) map.set(record[i], record[i + 1]);
            return;
        }
        case Kind.Members: {
            const set = value as Set<unknown>;
            set.clear();
            record.forEach((member) => set.add(member));
            return;
        }
        default: {
            const object = value as Record<string, unknown>;
            const kept = new Set<string>();
            for (let i = 0; i < record.length; i += 2) kept.add(record[i] as string);
            for (const key of Object.keys(object)) {
                if (!kept.has(key) && !liveKeys.has(key)) {
                    try {
                        delete object[key];
                    } catch {
                        // a non-configurable property stays
                    }
                }
            }
            for (let i = 0; i < record.length; i += 2) {
                const key = record[i] as string;
                if (Object.is(object[key], record[i + 1])) continue;
                try {
                    object[key] = record[i + 1];
                } catch {
                    // read-only: it can't have changed either
                }
            }
        }
    }
}
