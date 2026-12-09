import { Location, Player, Region } from "osrs-sdk";

const same = (a: Location | null | undefined, b: Location | null | undefined) => !!a && !!b && a.x === b.x && a.y === b.y;

/**
 * An op on a loc of any shape: the player walks to the nearest of the tiles it is used from (beside a
 * sarcophagus, on this side of a door) and it happens on arrival. Clicking elsewhere or being attacked
 * into a fight drops it, like the game's own walk-to-loc.
 */
export class LocOps {
    private op: { from: Location[]; act: () => void } | null = null;
    private sent: Location | null = null;

    constructor(
        private readonly region: Region,
        private readonly player: Player,
    ) {}

    get busy(): boolean {
        return this.op !== null;
    }

    /** Uses something from one of [from] (trainer tiles); acts at once if the player already stands on one. */
    start(from: Location[], act: () => void) {
        this.player.interruptCombat();
        this.op = { from, act };
        this.sent = null;
        this.tick();
    }

    cancel() {
        this.op = null;
    }

    tick() {
        const op = this.op;
        if (!op) return;
        const p = this.player;
        if (p.aggro || (this.sent && !same(p.destinationLocation, this.sent))) {
            this.op = null;
            return;
        }
        if (op.from.some((t) => same(t, p.location)) && (!this.sent || same(p.location, this.sent))) {
            this.op = null;
            op.act();
            return;
        }
        if (this.sent) return;
        const open = op.from.filter((t) => !this.region.isMapBlocked(t.x, t.y, 1));
        const distance = (t: Location) => Math.max(Math.abs(t.x - p.location.x), Math.abs(t.y - p.location.y));
        const best = open.sort((a, b) => distance(a) - distance(b))[0];
        if (!best) {
            this.op = null;
            return;
        }
        p.moveTo(best.x, best.y);
        this.sent = p.destinationLocation ? { ...p.destinationLocation } : best;
    }
}

/** The tiles straight beside a [width] x [height] footprint whose south-west tile is [x], [z] (sim tiles, z north). */
export function besideFootprint(x: number, z: number, width: number, height: number): { x: number; z: number }[] {
    const out: { x: number; z: number }[] = [];
    for (let dx = 0; dx < width; dx++) out.push({ x: x + dx, z: z - 1 }, { x: x + dx, z: z + height });
    for (let dz = 0; dz < height; dz++) out.push({ x: x - 1, z: z + dz }, { x: x + width, z: z + dz });
    return out;
}
