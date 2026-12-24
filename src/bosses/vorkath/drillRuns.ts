import { DrillRun, Round, refill } from "../../core/drills.js";
import { STANDARD_BEFORE_SPECIAL, Special, VorkathFight } from "./fight.js";

/** Wakes him, keeps him at full hitpoints and makes [special] his every attack. */
function onlySpecial(fight: VorkathFight, special: Special) {
    if (fight.phase === "asleep") fight.poke();
    if (fight.phase !== "fighting") return;
    refill(fight.vorkath);
    fight.nextSpecial = special;
    fight.standardsDone = STANDARD_BEFORE_SPECIAL;
}

/** Acid phase after acid phase. */
export class AcidWalk implements DrillRun {
    private acid: VorkathFight["acid"] = null;

    constructor(private readonly fight: VorkathFight) {}

    tick(): Round[] {
        onlySpecial(this.fight, "acid");
        const over = this.acid;
        this.acid = this.fight.acid;
        if (!over || this.acid) return [];
        const hits = `${over.hits} hit${over.hits === 1 ? "" : "s"} on him`;
        return [{ ok: !over.hurt, note: over.hurt ? `You were hurt, ${hits}` : `Clean, ${hits}`, points: over.hits }];
    }
}

/** Spawn after spawn. */
export class SpawnKill implements DrillRun {
    private out = false;
    private exploded = 0;

    constructor(private readonly fight: VorkathFight) {}

    tick(): Round[] {
        onlySpecial(this.fight, "spawn");
        const { spawnPhase, current } = this.fight;
        const was = this.out;
        this.out = spawnPhase !== null;
        if (!was || this.out) return [];
        const ok = current.spawnExplosions === this.exploded;
        this.exploded = current.spawnExplosions;
        const ticks = current.spawnTicks[current.spawnTicks.length - 1];
        return [{ ok, note: ok ? `Killed after ${(ticks * 0.6).toFixed(1)}s` : "It exploded on you" }];
    }
}
