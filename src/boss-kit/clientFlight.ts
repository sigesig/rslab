import type { Location3, ProjectileMotionInterpolator } from "osrs-sdk";

/**
 * The client's projectile flight: it starts [progress] cache units out along its path, leaves at [angle]
 * (1/256ths of a turn) above level and falls at a constant rate onto its target, its model pitched along the curve.
 * The client steps this per 20 ms cycle; this is the same parabola in closed form.
 */
export class ClientFlight implements ProjectileMotionInterpolator {
    private readonly slope: number;

    constructor(angle: number, private readonly progress: number, private readonly rise = 0) {
        this.slope = Math.tan((angle * 2 * Math.PI) / 256);
    }

    interpolate(from: Location3, to: Location3, percent: number): Location3 {
        const path = this.path(from, to);
        const z = path.z0 + path.climb * percent + path.fall * percent * percent;
        return { x: path.x + path.dx * percent, y: path.y + path.dy * percent, z };
    }

    /** The engine pitches a model nose-up for a negative angle. */
    interpolatePitch(from: Location3, to: Location3, percent: number): number {
        const path = this.path(from, to);
        const length = Math.hypot(path.dx, path.dy);
        if (length === 0) return 0;
        return -Math.atan((path.climb + 2 * path.fall * percent) / length);
    }

    private path(from: Location3, to: Location3) {
        const tx = to.x;
        const ty = to.y;
        const z1 = (to.z ?? 0) + this.rise;
        const z0 = from.z ?? 0;
        const full = Math.hypot(tx - from.x, ty - from.y);
        const skip = full === 0 ? 0 : Math.min(this.progress / 128, full) / full;
        const x = from.x + (tx - from.x) * skip;
        const y = from.y + (ty - from.y) * skip;
        const climb = full * (1 - skip) * this.slope;
        return { x, y, dx: tx - x, dy: ty - y, z0, climb, fall: z1 - z0 - climb };
    }
}
