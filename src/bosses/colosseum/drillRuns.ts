import { DrillRun, DrillTick, Round } from "../../core/drills.js";

/** The parts of Sol Heredit's mob the drill reads. */
interface Sol {
    attackDelay: number;
    readonly stats: { hitpoint: number };
    readonly currentStats: { hitpoint: number };
}

const SLAM = "Ground slam";

/** Sol held at full hitpoints, where he only uses his spear and shield. */
export class SolSlams implements DrillRun {
    private delay: number | null = null;
    private attacking = false;
    private damage = 0;

    constructor(private readonly find: () => Sol | undefined) {}

    tick(seen: DrillTick): Round[] {
        const sol = this.find();
        if (!sol) return [];
        sol.currentStats.hitpoint = sol.stats.hitpoint;
        this.damage += seen.hits.reduce((sum, hit) => (hit.source === SLAM ? sum + hit.damage : sum), 0);
        const struck = this.delay !== null && sol.attackDelay > this.delay;
        this.delay = sol.attackDelay;
        if (!struck) return [];
        const { attacking, damage } = this;
        this.attacking = true;
        this.damage = 0;
        return attacking ? [{ ok: damage === 0, note: damage === 0 ? "Dodged" : "A slam hit you" }] : [];
    }
}
