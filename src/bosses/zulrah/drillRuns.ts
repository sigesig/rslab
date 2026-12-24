import { DrillRun, DrillTick, Round, prayerRound, refill } from "../../core/drills.js";
import { ZulrahFight } from "./logic/fight.js";
import { ROTATIONS } from "./logic/rotations.js";

/** Rotation numbers in the order the drill visits them: west (ranged first), then east (magic first). */
const ORDER = [1, 3, 2, 4] as const;

/** Jad phase after Jad phase: everything between them is skipped, and it dives after the last spit. */
export class JadPhase implements DrillRun {
    private visit = 0;
    private set = false;

    constructor(private readonly fight: ZulrahFight) {}

    tick(seen: DrillTick): Round[] {
        const { fight } = this;
        refill(fight.zulrah);
        if (fight.state === "diving") {
            if (!this.set) this.queueJad();
            return [];
        }
        if (fight.state !== "active") return [];
        this.set = false;
        const { acts, jad } = fight.phase;
        if (!jad) {
            fight.act = acts.length;
            return [];
        }
        const spits = acts.filter((act) => act === "ranged" || act === "magic").length;
        if (fight.act >= spits) fight.act = acts.length;
        return seen.checks.map(prayerRound);
    }

    /** Makes the next phase to surface a rotation's Jad phase. */
    private queueJad() {
        const { fight } = this;
        this.set = true;
        fight.rotation = ROTATIONS[(fight.forced ?? ORDER[this.visit++ % ORDER.length]) - 1];
        fight.phaseIndex = fight.rotation.phases.findIndex((phase) => phase.jad) - 1;
    }
}
