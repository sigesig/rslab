import { DrillRun, DrillTick, PrayerDrill, Round, refill } from "../../core/drills.js";
import { HunllefFight } from "./hunllef.js";

/** Its attack cycle alone: no tornadoes, no burning floor. */
export function hunllefPrayers(fight: HunllefFight): DrillRun {
    fight.floorOn = false;
    fight.tornadoesOn = false;
    return new PrayerDrill(() => refill(fight.boss));
}

/** Under a third of its hitpoints it sends its most tornadoes. */
const LAST_STAGE = 0.3;

/** Wave after wave of tornadoes, as many as its last stage sends. */
export class TornadoRun implements DrillRun {
    private hits = 0;
    private state: "coming" | "out" | "ending" = "coming";

    constructor(private readonly fight: HunllefFight) {
        fight.floorOn = false;
        fight.tornadoesSoon();
    }

    tick(seen: DrillTick): Round[] {
        const { fight } = this;
        fight.boss.hp = Math.floor(fight.boss.maxHp * LAST_STAGE);
        this.hits += seen.hits.filter((hit) => hit.source === "Tornadoes").length;
        switch (this.state) {
            case "coming":
                if (fight.tornadoes.length > 0) this.state = "out";
                return [];
            case "out":
                // The last hit lands the tick after the tornado fades.
                if (fight.tornadoes.length === 0) this.state = "ending";
                return [];
            case "ending": {
                const hits = this.hits;
                this.hits = 0;
                this.state = "coming";
                fight.tornadoesSoon();
                return [{ ok: hits === 0, note: hits === 0 ? "Untouched" : `Hit ${hits} time${hits === 1 ? "" : "s"}` }];
            }
        }
    }
}
