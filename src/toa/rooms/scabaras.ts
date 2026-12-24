import { SimNpc, SimPlayer } from "../../core/actors.js";
import { Fx } from "../../core/fx.js";
import { range } from "../../core/rng.js";
import { Tile, sameTile, tile, tileKey, translate } from "../../core/tile.js";
import { ToaScaling } from "../scaling.js";

/**
 * The Path of Scabaras: four puzzle rooms on two branches (sequence, additions, lights out,
 * obelisks; shuffled), joined by a crawl hole and a stepping stone, then a matching puzzle at the
 * end. Each first room's puzzle unlocks the other branch's second room. Scarabs shoot from the
 * entrance. Port of scabaras/puzzle/*.kt; tiles are region-local (region 14162, plane 0).
 */

export type PuzzleType = "pillar" | "sum" | "memory" | "light";
export const PUZZLE_TYPES: readonly PuzzleType[] = ["pillar", "sum", "memory", "light"];

const W = (x: number, z: number) => tile(x - 3520, z - 5248);
type Offset = readonly [x: number, z: number];

export const SLOT_COUNT = 4;
const SLOT_SIZE = 7;
/** North first, north second, south first, south second. */
export const BASES: readonly Tile[] = [W(3539, 5283), W(3556, 5283), W(3539, 5271), W(3556, 5271)];
/** The door each slot's puzzle opens (the other branch's way on). */
export const GATES: readonly Tile[] = [W(3549, 5274), W(3564, 5274), W(3549, 5286), W(3564, 5286)];
export const LABELS = [1, 3, 2, 4];
const FINAL_LABEL = 5;
export const PREREQUISITE = [-1, 2, -1, 0];
export const EXIT_BARRIER: readonly Tile[] = Array.from({ length: 17 }, (_, i) => W(3575, 5272 + i));
export const BUTTON_OFFSET: Offset = [-1, 5];
export const MEMORY_PLATES: readonly Offset[] = [[2, 4], [1, 3], [2, 2], [3, 5], [3, 3], [3, 1], [4, 4], [4, 2], [5, 3]];
export const SUM_PLATES: Readonly<Record<number, readonly Offset[]>> = {
    1: [[1, 1], [4, 4], [5, 4]],
    2: [[2, 2], [4, 2], [4, 5]],
    3: [[2, 5], [3, 3], [5, 1]],
    4: [[4, 1], [5, 2], [3, 4]],
    5: [[3, 1], [5, 3]],
    6: [[1, 2], [2, 3], [2, 4]],
    7: [[1, 4], [3, 2], [3, 5]],
    8: [[1, 3], [4, 3]],
    9: [[1, 5], [2, 1], [5, 5]],
};
export const LIGHT_RING: readonly Offset[] = [[1, 1], [1, 3], [1, 5], [3, 5], [5, 5], [5, 3], [5, 1], [3, 1]];
export const OBELISKS: readonly Offset[] = [[1, 6], [3, 6], [5, 6], [1, 0], [3, 0]];
export const OBELISK_PRELIT: Offset = [5, 0];
export const FINAL_GRIDS: readonly Tile[] = [W(3568, 5271), W(3568, 5283)];
export const FINAL_PLATES: readonly Offset[] = [[1, 1], [3, 1], [5, 1], [1, 3], [3, 3], [5, 3], [1, 5], [3, 5], [5, 5]];
const SOLO_SOLVED = [1, 3, 5, 7];
const SCARAB_SPAWNS: readonly Tile[] = [W(3534, 5286), W(3534, 5274)];
export const HOLES = [
    { at: W(3548, 5277), exit: W(3548, 5284) },
    { at: W(3548, 5283), exit: W(3548, 5276) },
];
export const STONE = W(3560, 5280);
export const STONE_SIDES = { north: W(3560, 5283), south: W(3560, 5277) };
export const PLAYER_START = W(3534, 5280);

/** Sum plates' glow overlay index by value, and the matching board's by symbol. */
export const SUM_GLOW = [0, 5, 6, 7, 8, 9, 10, 3, 11, 12];
export const MATCH_GLOW = [0, 5, 6, 3, 8, 9, 4, 10, 11, 12];
export const LIGHT_GLOW = 1;

const SEQUENCE_LENGTH = 5;
const FIRST_FLASH = 2;
const MARK_TICKS = 2;
const SUM_GOAL = range(20, 45);
const FLIP_TICKS = 4;
const FLIP_DAMAGE = 20;
const ROCKFALL_COOLDOWN = 5;
const ROCKFALL_DELAY = 5;
const ROCK_TILES = 7;
const ROCK_DAMAGE = 7;
const ROCK_SPREAD = 6;
const SMALL_ROCK_DAMAGE = 6;
const SMALL_ROCK_SPREAD = 2;
const MISMATCH_TICKS = 1;
const SCARAB_FIRST_CHECK = 33;
const SCARAB_CHECK_PERIOD = 10;
const SCARAB_BASE_HP = 12;
export const CRAWL_TICKS = 5;
export const HOP_TICKS = 2;

export const plate = (slot: number, [x, z]: Offset): Tile => translate(BASES[slot], x, z);

export function slotOf(t: Tile): number {
    for (let slot = 0; slot < SLOT_COUNT; slot++) {
        const dx = t.x - BASES[slot].x;
        const dz = t.z - BASES[slot].z;
        if (dx >= -1 && dx < SLOT_SIZE && dz >= 0 && dz < SLOT_SIZE) return slot;
    }
    return -1;
}

export type MemoryPlate = "up" | "flash" | "player" | "down";

export class ScabarasPuzzle {
    readonly layout: PuzzleType[];
    readonly completed = [false, false, false, false];
    started = false;
    complete = false;
    ticks = 0;
    /** Bumped on every change worth redrawing. */
    version = 0;

    // Sequence
    readonly memoryPlates: Tile[];
    private memoryState = new Map<string, MemoryPlate>();
    private sequence: number[] | null = null;
    private stepIndex = 0;
    private inputFrom = 0;
    // Additions
    readonly sumPlates = new Map<string, { at: Tile; value: number }>();
    readonly sumGlowing = new Set<string>();
    goal = 0;
    total = 0;
    // Lights out
    readonly ring: Tile[];
    readonly lit: boolean[] = [];
    // Obelisks
    readonly obelisks: { npc: SimNpc; lit: boolean }[];
    readonly prelit: Tile;
    private order: number[];
    private litCount = 0;
    private rockfallReady = 0;
    // Matching
    readonly symbols: number[][];
    readonly matched: boolean[] = Array(10).fill(false);
    readonly revealed = [-1, -1];
    private comparing = false;
    // Scarabs
    readonly scarabs: SimNpc[][] = [[], []];
    private nextCheck = 0;
    private nextNpc = 0;

    constructor(
        private readonly fx: Fx,
        private readonly scaling: ToaScaling,
        private readonly player: SimPlayer,
        private readonly blocked: (t: Tile) => boolean,
        private readonly teamSize = 1,
        layout?: PuzzleType[],
    ) {
        this.layout = layout ?? fx.random.shuffle(PUZZLE_TYPES);
        const memory = this.slot("memory");
        this.memoryPlates = MEMORY_PLATES.map((o) => plate(memory, o));
        for (const t of this.memoryPlates) this.memoryState.set(tileKey(t), "up");
        const sum = this.slot("sum");
        for (const [value, offsets] of Object.entries(SUM_PLATES))
            for (const o of offsets) {
                const at = plate(sum, o);
                this.sumPlates.set(tileKey(at), { at, value: Number(value) });
            }
        this.ring = LIGHT_RING.map((o) => plate(this.slot("light"), o));
        do {
            for (let i = 0; i < this.ring.length; i++) this.lit[i] = fx.random.nextInt(2) === 1;
        } while (this.lit.every(Boolean));
        const pillar = this.slot("pillar");
        this.obelisks = OBELISKS.map((o, i) => ({ npc: new SimNpc(`obelisk:${i}`, plate(pillar, o), 1), lit: false }));
        this.prelit = plate(pillar, OBELISK_PRELIT);
        this.order = fx.random.shuffle(this.obelisks.map((_, i) => i));
        if (teamSize <= 1) for (const s of SOLO_SOLVED) this.matched[s] = true;
        const symbols = [1, 2, 3, 4, 5, 6, 7, 8, 9];
        this.symbols = FINAL_GRIDS.map(() => fx.random.shuffle(symbols));
    }

    slot(type: PuzzleType): number {
        return this.layout.indexOf(type);
    }

    start() {
        if (this.started) return;
        this.started = true;
        this.nextCheck = this.ticks + SCARAB_FIRST_CHECK;
        this.fx.message("Challenge started: Path of Scabaras");
    }

    canUse(slot: number): boolean {
        const before = PREREQUISITE[slot];
        return this.started && !this.complete && (before < 0 || this.completed[before]);
    }

    gateOpen(slot: number): boolean {
        return this.completed[slot];
    }

    /** Tiles the room's doors and the exit hold shut right now. */
    closed(t: Tile): boolean {
        const gate = GATES.findIndex((g) => sameTile(g, t));
        if (gate >= 0) return !this.completed[gate];
        return !this.complete && EXIT_BARRIER.some((b) => sameTile(b, t));
    }

    tick() {
        this.ticks++;
        if (!this.started || this.complete) return;
        for (const side of this.scarabs) for (let i = side.length - 1; i >= 0; i--) if (!side[i].alive) side.splice(i, 1);
        if (this.ticks >= this.nextCheck) {
            this.nextCheck = this.ticks + SCARAB_CHECK_PERIOD;
            this.topUpScarabs();
        }
    }

    /** The player ends a tick on [t]: plates react to it. */
    stepped(t: Tile) {
        if (!this.started || this.complete) return;
        this.stepMemory(t);
        this.stepSum(t);
        this.stepLights(t);
    }

    private done(type: PuzzleType) {
        return this.completed[this.slot(type)];
    }

    private completeSlot(slot: number) {
        if (this.completed[slot]) return;
        this.completed[slot] = true;
        this.version++;
        this.fx.message(`Puzzle ${LABELS[slot]} has been completed!`, "229628");
    }

    private smallRocks() {
        this.fx.spot("spotanim.mm_roofcollapse", this.player.tile);
        this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(SMALL_ROCK_DAMAGE, SMALL_ROCK_SPREAD)), 0, "Falling rocks");
    }

    // ---- Sequence ----

    memoryPlate(t: Tile): MemoryPlate | undefined {
        return this.memoryState.get(tileKey(t));
    }

    private setMemory(t: Tile, state: MemoryPlate) {
        this.memoryState.set(tileKey(t), state);
        this.version++;
    }

    pressButton(): boolean {
        const slot = this.slot("memory");
        if (!this.canUse(slot)) return false;
        if (this.completed[slot]) {
            this.fx.message("You have already completed this puzzle.");
            return false;
        }
        if (this.sequence && this.ticks < this.inputFrom) {
            this.fx.message("You must wait until the sequence has finished before you can request another.");
            return false;
        }
        const chosen = this.fx.random.shuffle(this.memoryPlates.map((_, i) => i)).slice(0, SEQUENCE_LENGTH);
        this.sequence = chosen;
        this.stepIndex = 0;
        chosen.forEach((index, order) =>
            this.fx.later(FIRST_FLASH + order, () => {
                if (this.done("memory")) return;
                const at = this.memoryPlates[index];
                this.setMemory(at, "flash");
                this.fx.later(1, () => !this.done("memory") && this.setMemory(at, "up"));
            }),
        );
        this.inputFrom = this.ticks + FIRST_FLASH + SEQUENCE_LENGTH;
        return true;
    }

    get sequenceShown(): readonly number[] | null {
        return this.sequence;
    }

    private stepMemory(t: Tile) {
        const index = this.memoryPlates.findIndex((p) => sameTile(p, t));
        const slot = this.slot("memory");
        if (!this.sequence || index < 0 || this.completed[slot] || !this.canUse(slot) || this.ticks < this.inputFrom) return;
        if (index !== this.sequence[this.stepIndex]) {
            this.sequence = null;
            this.smallRocks();
            return;
        }
        const at = this.memoryPlates[index];
        this.setMemory(at, "player");
        this.fx.later(MARK_TICKS, () => !this.done("memory") && this.setMemory(at, "up"));
        if (++this.stepIndex < this.sequence.length) return;
        this.sequence = null;
        for (const p of this.memoryPlates) this.memoryState.set(tileKey(p), "down");
        this.completeSlot(slot);
    }

    // ---- Additions ----

    readTablet(): number {
        const slot = this.slot("sum");
        if (!this.canUse(slot)) return 0;
        if (this.completed[slot]) {
            this.fx.message("You have already completed this puzzle.");
            return 0;
        }
        if (this.goal === 0) this.goal = this.fx.roll(SUM_GOAL);
        this.fx.message(`The number ${this.goal} has been hastily chipped into the stone.`);
        return this.goal;
    }

    private stepSum(t: Tile) {
        const entry = this.sumPlates.get(tileKey(t));
        const slot = this.slot("sum");
        if (!entry || this.goal === 0 || this.completed[slot] || !this.canUse(slot)) return;
        this.total += entry.value;
        this.sumGlowing.add(tileKey(t));
        this.version++;
        if (this.total === this.goal) {
            for (const key of this.sumPlates.keys()) this.sumGlowing.add(key);
            this.completeSlot(slot);
        } else if (this.total > this.goal) {
            this.total = 0;
            this.sumGlowing.clear();
            this.smallRocks();
        }
    }

    // ---- Lights out ----

    private toggle(index: number) {
        const i = ((index % this.ring.length) + this.ring.length) % this.ring.length;
        this.lit[i] = !this.lit[i];
        this.version++;
    }

    private stepLights(t: Tile) {
        const index = this.ring.findIndex((p) => sameTile(p, t));
        const slot = this.slot("light");
        if (index < 0 || this.completed[slot] || !this.canUse(slot)) return;
        this.toggle(index - 1);
        this.toggle(index);
        this.toggle(index + 1);
        if (this.lit.every(Boolean)) this.completeSlot(slot);
    }

    /** Flips one plate by hand: four ticks, then 20 unavoidable damage. */
    flip(t: Tile): boolean {
        const index = this.ring.findIndex((p) => sameTile(p, t));
        const slot = this.slot("light");
        if (index < 0 || this.completed[slot] || !this.canUse(slot)) return false;
        this.fx.later(FLIP_TICKS, () => {
            this.toggle(index);
            this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(FLIP_DAMAGE, 0)), 0, "Light puzzle");
            if (this.lit.every(Boolean)) this.completeSlot(slot);
        });
        return true;
    }

    // ---- Obelisks ----

    hitObelisk(index: number) {
        const slot = this.slot("pillar");
        if (this.completed[slot] || !this.canUse(slot)) return;
        const obelisk = this.obelisks[index];
        if (!obelisk || obelisk.lit) return;
        if (index !== this.order[this.litCount]) return this.wrongObelisk(slot);
        obelisk.lit = true;
        this.litCount++;
        this.version++;
        if (this.litCount === this.order.length) this.completeSlot(slot);
    }

    get obeliskOrder(): readonly number[] {
        return this.order;
    }

    private wrongObelisk(slot: number) {
        if (this.ticks < this.rockfallReady) return;
        this.rockfallReady = this.ticks + ROCKFALL_COOLDOWN;
        this.litCount = 0;
        for (const o of this.obelisks) o.lit = false;
        this.version++;
        const free: Tile[] = [];
        for (let x = 1; x <= 5; x++) for (let z = 1; z <= 5; z++) {
            const t = plate(slot, [x, z]);
            if (!this.blocked(t)) free.push(t);
        }
        const tiles = this.fx.random.shuffle(free).slice(0, ROCK_TILES);
        if (slotOf(this.player.tile) === slot && !tiles.some((t) => sameTile(t, this.player.tile))) tiles.push({ ...this.player.tile });
        for (const t of tiles) this.fx.spot("spotanim.ga_beast_rock_fall", t);
        this.fx.later(ROCKFALL_DELAY, () => {
            if (tiles.some((t) => sameTile(t, this.player.tile)))
                this.fx.hazard(this.player, this.fx.roll(this.scaling.hazard(ROCK_DAMAGE, ROCK_SPREAD)), 0, "Falling rocks");
        });
    }

    // ---- Matching ----

    matchTile(grid: number, index: number): Tile {
        const [x, z] = FINAL_PLATES[index];
        return translate(FINAL_GRIDS[grid], x, z);
    }

    shown(grid: number, index: number): boolean {
        return this.matched[this.symbols[grid][index]] || this.revealed[grid] === index;
    }

    touch(grid: number, index: number) {
        if (!this.started || this.complete || this.comparing) return;
        if (this.matched[this.symbols[grid][index]] || this.revealed[grid] === index) return;
        this.revealed[grid] = index;
        this.version++;
        if (this.revealed.some((r) => r < 0)) return;
        this.comparing = true;
        this.fx.later(MISMATCH_TICKS, () => this.compare());
    }

    private compare() {
        this.comparing = false;
        const [a, b] = [this.symbols[0][this.revealed[0]], this.symbols[1][this.revealed[1]]];
        if (a === b) this.matched[a] = true;
        this.revealed.fill(-1);
        this.version++;
        if (this.matched.slice(1).every(Boolean)) this.finish();
    }

    private finish() {
        this.complete = true;
        this.version++;
        this.fx.message(`Puzzle ${FINAL_LABEL} has been completed!`, "229628");
        this.fx.message("Challenge complete: Path of Scabaras.", "00ff00");
    }

    // ---- Shortcuts ----

    /** Where the crawl hole at [t] lets out, or null. */
    holeExit(t: Tile): Tile | null {
        return HOLES.find((h) => sameTile(h.at, t))?.exit ?? null;
    }

    // ---- Scarabs ----

    private topUpScarabs() {
        const wanted = Math.floor((this.teamSize + 1) / 2);
        this.scarabs.forEach((side, i) => {
            while (side.length < wanted) {
                const at = translate(SCARAB_SPAWNS[i], this.fx.roll(range(-1, 1)), this.fx.roll(range(-1, 1)));
                const npc = new SimNpc(`scarab:${this.nextNpc++}`, at, this.scaling.hitpoints(SCARAB_BASE_HP));
                side.push(npc);
                this.fx.events.push({ kind: "npc-anim", npc, seq: "seq.npc_scarab_spawn" });
            }
        });
    }
}
