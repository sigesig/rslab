import { Location, Player, Region } from "osrs-sdk";
import type { Side } from "./coords";

export interface ErrandSpec {
    /** South-west tile (trainer coordinates) of the thing to use. */
    at: Location;
    size: number;
    /** Tiles east-west and north-south when it isn't square (a loc two tiles long); [size] otherwise. */
    width?: number;
    length?: number;
    /** The only side it can be used from (a loc whose cache access flags leave one side open, see locFront). */
    from?: Side;
    /** Uses it; returns ticks until the next use (chopping goes on), or 0 when done. */
    act: () => number;
}

const same = (a: Location | null | undefined, b: Location | null | undefined) => !!a && !!b && a.x === b.x && a.y === b.y;

/**
 * Walking the player beside a room object and using it, the way an op on a loc works: the walk is
 * dropped as soon as the player clicks somewhere else, attacks or moves off while still using it.
 */
export class Errands {
    private errand: ErrandSpec | null = null;
    private sent: Location | null = null;
    private standing: Location | null = null;
    private wait = 0;

    constructor(
        private readonly region: Region,
        private readonly player: Player,
    ) {}

    get busy(): boolean {
        return this.errand !== null;
    }

    start(spec: ErrandSpec) {
        this.player.interruptCombat();
        this.errand = spec;
        this.sent = null;
        this.standing = null;
        this.wait = 0;
    }

    cancel() {
        this.errand = null;
    }

    private get footprint() {
        const { size, width, length } = this.errand!;
        return { w: width ?? size, l: length ?? size };
    }

    private gap(t: Location): number {
        const { at } = this.errand!;
        const { w, l } = this.footprint;
        return Math.max(at.x - t.x, t.x - (at.x + w - 1), at.y - l + 1 - t.y, t.y - at.y, 0);
    }

    /** Next to it on one side (not across a corner), where a loc op is done from. */
    private beside(t: Location): boolean {
        const { at } = this.errand!;
        const { w, l } = this.footprint;
        const outX = t.x < at.x || t.x > at.x + w - 1;
        const outY = t.y < at.y - l + 1 || t.y > at.y;
        if (this.gap(t) !== 1 || (outX && outY)) return false;
        switch (this.errand!.from) {
            case "north":
                return t.y < at.y - l + 1;
            case "south":
                return t.y > at.y;
            case "west":
                return t.x < at.x;
            case "east":
                return t.x > at.x + w - 1;
            default:
                return true;
        }
    }

    tick() {
        const errand = this.errand;
        if (!errand) return;
        const p = this.player;
        if (p.aggro || (this.sent && !same(p.destinationLocation, this.sent)) || (this.standing && !same(p.location, this.standing))) {
            this.errand = null;
            return;
        }
        if (this.beside(p.location)) {
            this.sent = null;
            this.standing = { ...p.location };
            if (this.wait > 0 && --this.wait > 0) return;
            this.wait = errand.act();
            if (this.wait <= 0) this.errand = null;
            return;
        }
        if (this.sent) return;
        let best: Location | null = null;
        // Steps to get there, then the straightest line: along a long side every tile is as many steps away.
        const distance = (t: Location) => {
            const dx = Math.abs(t.x - p.location.x);
            const dy = Math.abs(t.y - p.location.y);
            return Math.max(dx, dy) * 1000 + dx * dx + dy * dy;
        };
        const { w, l } = this.footprint;
        for (let x = errand.at.x - 1; x <= errand.at.x + w; x++)
            for (let y = errand.at.y - l; y <= errand.at.y + 1; y++) {
                const t = { x, y };
                if (!this.beside(t) || this.region.isMapBlocked(x, y, 1)) continue;
                if (!best || distance(t) < distance(best)) best = t;
            }
        if (!best) {
            this.errand = null;
            return;
        }
        p.moveTo(best.x, best.y);
        this.sent = p.destinationLocation ? { ...p.destinationLocation } : best;
    }
}
